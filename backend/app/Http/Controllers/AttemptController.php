<?php

namespace App\Http\Controllers;

use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\Question;
use App\Models\UserAnswer;
use App\Models\Result;
use App\Services\QuizQuestionCache;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class AttemptController extends Controller
{
    public function start(Request $request)
    {
        $request->validate([
            'quiz_id' => 'required|integer|min:1',
            'mode' => 'required|in:practice,exam',
            'unlimited' => 'nullable|boolean',
            'fresh' => 'nullable|boolean'
        ]);

        $quiz = Quiz::with('category:id,name')->findOrFail($request->quiz_id);
        $authUser = $request->user();

        // ── Security: Private quiz only accessible by owner or admin ──────────
        if ($quiz->visibility === 'private') {
            if ((int) $authUser->id !== (int) $quiz->user_id && $authUser->role !== 'admin' && !$authUser->isOwnerOrSuperAdmin()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Bạn không có quyền làm đề thi riêng tư này.',
                ], 403);
            }
        }

        $isFresh = $request->boolean('fresh') || $request->mode === 'practice';
        $isUnlimited = $request->input('unlimited', false) || $request->mode === 'practice';
        $remainingTime = $isUnlimited ? null : $quiz->duration_minutes * 60;

        // Fetch/cache questions outside any DB transaction to avoid holding locks during cache/DB reads.
        $allQuestions = QuizQuestionCache::getAll((int) $quiz->id);
        $limit = (int) $request->input('question_limit', 0);
        $totalInQuiz = count($allQuestions);

        if ($limit > 0 && $limit < $totalInQuiz) {
            $shuffled = $allQuestions;
            shuffle($shuffled);
            $selectedQuestions = array_slice($shuffled, 0, $limit);
            $questionIds = array_column($selectedQuestions, 'id');
        } else {
            $selectedQuestions = $allQuestions;
            $questionIds = null;
        }

        if ($isFresh) {
            // Practice / fresh start skips transaction overhead (saves BEGIN/COMMIT round-trips).
            QuizAttempt::where('user_id', $authUser->id)
                ->where('quiz_id', $quiz->id)
                ->where('mode', $request->mode)
                ->where('status', 'doing')
                ->update([
                    'status' => 'submitted',
                    'ended_at' => now()
                ]);

            $attempt = QuizAttempt::create([
                'user_id' => $authUser->id,
                'quiz_id' => $quiz->id,
                'question_ids' => $questionIds,
                'mode' => $request->mode,
                'started_at' => now(),
                'remaining_time' => $remainingTime,
                'status' => 'doing'
            ]);
        } else {
            $attemptOrResponse = DB::transaction(function () use ($request, $quiz, $authUser, $questionIds, $remainingTime) {
                $existingAttempt = QuizAttempt::where('user_id', $authUser->id)
                    ->where('quiz_id', $quiz->id)
                    ->where('mode', $request->mode)
                    ->where('status', 'doing')
                    ->lockForUpdate()
                    ->first();

                if ($existingAttempt) {
                    return $this->resume($request, $existingAttempt->id);
                }

                return QuizAttempt::create([
                    'user_id' => $authUser->id,
                    'quiz_id' => $quiz->id,
                    'question_ids' => $questionIds,
                    'mode' => $request->mode,
                    'started_at' => now(),
                    'remaining_time' => $remainingTime,
                    'status' => 'doing'
                ]);
            });

            if (!$attemptOrResponse instanceof QuizAttempt) {
                return $attemptOrResponse;
            }
            $attempt = $attemptOrResponse;
        }

        $canSeeAnswer = $attempt->mode === 'practice'
            || $authUser->role === 'admin'
            || $authUser->isOwnerOrSuperAdmin()
            || (int) $authUser->id === (int) $quiz->user_id;

        // Trả về trạng thái bắt đầu, metadata đề thi và danh sách câu hỏi
        return response()->json([
            'success' => true,
            'message' => 'Bắt đầu làm bài.',
            'data' => [
                'attempt_id' => $attempt->id,
                'mode' => $attempt->mode,
                'remaining_time' => $attempt->remaining_time,
                'elapsed_time' => 0,
                'quiz' => [
                    'id' => $quiz->id,
                    'title' => $quiz->title,
                    'category' => $quiz->category?->name,
                    'updated_at' => $quiz->updated_at?->toIso8601String(),
                ],
                'total_questions' => count($selectedQuestions),
                'questions' => QuizQuestionCache::formatForClient($selectedQuestions, $canSeeAnswer),
            ]
        ]);
    }

    public function resume(Request $request, $id)
    {
        $authUser = $request->user();
        $attempt = QuizAttempt::with(['answers', 'quiz.category:id,name'])->where('user_id', $authUser->id)->findOrFail($id);

        if ($attempt->status !== 'doing') {
            return response()->json([
                'success' => false,
                'message' => 'Bài thi đã kết thúc.',
                'data' => ['status' => $attempt->status]
            ], 400);
        }

        if ($attempt->remaining_time !== null) {
            // Tính toán lại thời gian (Carbon 3: start->diffInSeconds(now()) trả về số dương)
            $elapsed = (int) max(0, $attempt->started_at->diffInSeconds(now()));
            $totalSeconds = $attempt->quiz->duration_minutes * 60;
            $remaining = max(0, $totalSeconds - $elapsed);
            
            $attempt->update(['remaining_time' => $remaining]);

            if ($remaining <= 0) {
                return $this->submit($request, $id);
            }
        }

        // Lấy câu hỏi từ cache theo bộ câu hỏi của phiên làm bài
        $quiz = $attempt->quiz;
        $resumeQuestions = QuizQuestionCache::getAll((int) $quiz->id);
        if (!empty($attempt->question_ids)) {
            $allowedMap = array_flip($attempt->question_ids);
            $resumeQuestions = array_values(array_filter(
                $resumeQuestions,
                static fn (array $q): bool => isset($allowedMap[$q['id']])
            ));
        }

        $canSeeAnswer = $attempt->mode === 'practice'
            || $authUser->role === 'admin'
            || $authUser->isOwnerOrSuperAdmin()
            || (int) $authUser->id === (int) $quiz->user_id;

        return response()->json([
            'success' => true,
            'message' => 'Khôi phục trạng thái làm bài.',
            'data' => [
                'attempt_id' => $attempt->id,
                'mode' => $attempt->mode,
                'remaining_time' => $attempt->remaining_time,
                'elapsed_time' => (int) max(0, $attempt->started_at->diffInSeconds(now())),
                'quiz' => [
                    'id' => $quiz->id,
                    'title' => $quiz->title,
                    'category' => $quiz->category?->name,
                    'updated_at' => $quiz->updated_at?->toIso8601String(),
                ],
                'answers' => $attempt->answers()->pluck('option_id', 'question_id'),
                'total_questions' => count($resumeQuestions),
                'questions' => QuizQuestionCache::formatForClient($resumeQuestions, $canSeeAnswer),
            ]
        ]);
    }

    public function saveAnswer(Request $request, $id)
    {
        $request->validate([
            'question_id' => 'required|exists:questions,id',
            'option_id'   => 'required|exists:options,id'
        ]);

        $attempt = QuizAttempt::where('user_id', $request->user()->id)->findOrFail($id);

        if ($attempt->status !== 'doing') {
            return response()->json(['success' => false, 'message' => 'Bài thi đã kết thúc.'], 400);
        }

        // ── Security: Validate question belongs to THIS attempt's quiz ──────
        $question = \App\Models\Question::where('id', $request->question_id)
            ->where('quiz_id', $attempt->quiz_id)
            ->firstOrFail();

        // ── Security: Validate option belongs to THIS question ─────────────
        $option = \App\Models\Option::where('id', $request->option_id)
            ->where('question_id', $question->id)
            ->firstOrFail();

        if ($attempt->remaining_time !== null) {
            $elapsed   = (int) max(0, $attempt->started_at->diffInSeconds(now()));
            $remaining = max(0, ($attempt->quiz->duration_minutes * 60) - $elapsed);

            if ($remaining <= 0) {
                return $this->submit($request, $id);
            }

            $attempt->update(['remaining_time' => $remaining]);
        }

        UserAnswer::updateOrCreate(
            ['attempt_id' => $attempt->id, 'question_id' => $question->id],
            [
                'option_id'   => $option->id,
                'is_correct'  => $option->is_correct,
                'answered_at' => now()
            ]
        );

        return response()->json(['success' => true, 'message' => 'Đã lưu đáp án.']);
    }

    public function submit(Request $request, $id)
    {
        return DB::transaction(function () use ($request, $id) {
            // Pessimistic lock row để ngăn chặn race condition khi nộp bài đồng thời (double-click hoặc 2 request cùng lúc)
            $attempt = QuizAttempt::where('user_id', $request->user()->id)
                ->where('id', $id)
                ->lockForUpdate()
                ->firstOrFail();

            // Nếu bài thi đã nộp trước đó (ví dụ do click đúp hoặc đã tự động nộp do hết giờ)
            // Trả về kết quả đã tạo thay vì báo lỗi 400/500 -> Đảm bảo Idempotency (tính lũy thừa)
            if ($attempt->status !== 'doing') {
                $existingResult = Result::where('attempt_id', $attempt->id)->first();
                if ($existingResult) {
                    return response()->json([
                        'success' => true,
                        'message' => 'Bài thi đã được nộp thành công.',
                        'data' => $existingResult
                    ]);
                }
                return response()->json(['success' => false, 'message' => 'Bài thi đã được nộp trước đó.'], 400);
            }

            $attempt->update([
                'status' => 'submitted',
                'ended_at' => now()
            ]);

            // Nếu là bài ôn tập (practice), đảm bảo đóng tất cả các attempt doing dở dang khác của đề này
            if ($attempt->mode === 'practice') {
                QuizAttempt::where('user_id', $request->user()->id)
                    ->where('quiz_id', $attempt->quiz_id)
                    ->where('mode', 'practice')
                    ->where('status', 'doing')
                    ->where('id', '!=', $attempt->id)
                    ->update([
                        'status' => 'submitted',
                        'ended_at' => now()
                    ]);
            }

            $answers = UserAnswer::where('attempt_id', $attempt->id)->get();
            $targetQuestions = $attempt->quiz->questions;
            if (!empty($attempt->question_ids)) {
                $allowedIds = collect($attempt->question_ids)->flip();
                $targetQuestions = $targetQuestions->filter(fn($q) => $allowedIds->has($q->id))->values();
            }
            $questionsMap = $targetQuestions->keyBy('id');

            $totalPoints = $targetQuestions->sum('points');
            $correctPoints = 0;
            $correctCount = 0;
            $wrongCount = 0;

            foreach ($answers as $answer) {
                if ($answer->is_correct) {
                    $correctCount++;
                    $q = $questionsMap->get($answer->question_id);
                    if ($q) {
                        $correctPoints += $q->points;
                    }
                } else {
                    $wrongCount++;
                }
            }

            $skippedCount = max(0, $targetQuestions->count() - $answers->count());
            $score = $totalPoints > 0 ? ($correctPoints / $totalPoints) * 100 : 0;
            $accuracy = $targetQuestions->count() > 0 ? ($correctCount / $targetQuestions->count()) * 100 : 0;
            $timeTaken = (int) max(0, $attempt->started_at->diffInSeconds(now()));

            $result = Result::updateOrCreate(
                ['attempt_id' => $attempt->id],
                [
                    'score' => round($score, 2),
                    'correct_answers' => $correctCount,
                    'wrong_answers' => $wrongCount,
                    'skipped_answers' => $skippedCount,
                    'accuracy' => round($accuracy, 2),
                    'time_taken_seconds' => $timeTaken
                ]
            );

            // Cập nhật lượt làm bài của đề thi một cách Atomic (chống lost update khi 100 người nộp cùng lúc)
            $attempt->quiz()->increment('total_attempts');

            return response()->json([
                'success' => true,
                'message' => 'Nộp bài thành công.',
                'data' => $result
            ]);
        });
    }

    public function result(Request $request, $id)
    {
        $result = Result::with([
            'attempt.quiz.category',
            'attempt.quiz.questions.options',
            'attempt.answers'
        ])->where(function ($query) use ($id) {
            $query->where('id', $id)->orWhere('attempt_id', $id);
        })->whereHas('attempt', function ($query) use ($request) {
            $query->where('user_id', $request->user()->id);
        })->latest('id')->firstOrFail();

        $quiz = $result->attempt->quiz;
        $userAnswers = $result->attempt->answers->keyBy('question_id');

        $targetQuestions = $quiz ? $quiz->questions : collect();
        if ($result->attempt && !empty($result->attempt->question_ids)) {
            $allowedIds = collect($result->attempt->question_ids)->flip();
            $targetQuestions = $targetQuestions->filter(fn($q) => $allowedIds->has($q->id))->values();
        }

        $questionsDetail = [];
        if ($quiz && $quiz->relationLoaded('questions')) {
            foreach ($targetQuestions as $question) {
                $ans = $userAnswers->get($question->id);
                $questionsDetail[] = [
                    'id' => $question->id,
                    'question_text' => $question->question_text,
                    'explanation' => $question->explanation,
                    'points' => $question->points,
                    'selected_option_id' => $ans ? $ans->option_id : null,
                    'is_correct' => $ans ? (bool) $ans->is_correct : false,
                    'is_answered' => $ans !== null,
                    'options' => $question->options->map(function ($opt) {
                        return [
                            'id' => $opt->id,
                            'option_text' => $opt->option_text,
                            'is_correct' => (bool) $opt->is_correct,
                        ];
                    })
                ];
            }
        }

        $data = $result->toArray();
        $data['questions_detail'] = $questionsDetail;

        return response()->json([
            'success' => true,
            'data' => $data
        ]);
    }

    public function retryWrong(Request $request, $id)
    {
        // Cho phép tìm theo cả attempt_id hoặc result_id để tránh 404
        $oldAttempt = QuizAttempt::with('answers')
            ->where('user_id', $request->user()->id)
            ->where(function ($q) use ($id) {
                $q->where('id', $id)
                  ->orWhereHas('result', function ($rq) use ($id) {
                      $rq->where('id', $id);
                  });
            })
            ->first();

        if (!$oldAttempt) {
            $oldAttempt = QuizAttempt::with('answers')->where('user_id', $request->user()->id)->find($id);
        }

        if (!$oldAttempt) {
            return response()->json(['success' => false, 'message' => 'Không tìm thấy lượt làm bài thi trước đó.'], 404);
        }

        if ($oldAttempt->status !== 'submitted') {
            return response()->json(['success' => false, 'message' => 'Bài thi trước đó chưa hoàn thành.'], 400);
        }

        DB::beginTransaction();
        try {
            // Đóng bất kỳ attempt nào đang làm dở của đề này
            QuizAttempt::where('user_id', $request->user()->id)
                ->where('quiz_id', $oldAttempt->quiz_id)
                ->where('status', 'doing')
                ->update(['status' => 'submitted', 'ended_at' => now()]);

            $newAttempt = QuizAttempt::create([
                'user_id' => $request->user()->id,
                'quiz_id' => $oldAttempt->quiz_id,
                'question_ids' => $oldAttempt->question_ids,
                'mode' => 'practice',
                'started_at' => now(),
                'remaining_time' => null, // Mặc định không giới hạn thời gian cho việc làm lại
                'status' => 'doing'
            ]);

            // Copy lại các đáp án đúng từ attempt cũ (Bulk insert tối ưu DB query)
            $answersToInsert = [];
            $correctQuestionIds = [];
            foreach ($oldAttempt->answers as $ans) {
                if ($ans->is_correct) {
                    $correctQuestionIds[] = $ans->question_id;
                    $answersToInsert[] = [
                        'attempt_id' => $newAttempt->id,
                        'question_id' => $ans->question_id,
                        'option_id' => $ans->option_id,
                        'is_correct' => true,
                        'answered_at' => now(),
                        'created_at' => now(),
                        'updated_at' => now()
                    ];
                }
            }

            if (!empty($answersToInsert)) {
                UserAnswer::insert($answersToInsert);
            }

            DB::commit();

            $quiz = $newAttempt->quiz()->with('category:id,name')->first();
            $cachedQuestions = QuizQuestionCache::getAll((int) $quiz->id);

            $allQuestionIds = !empty($oldAttempt->question_ids)
                ? $oldAttempt->question_ids
                : array_column($cachedQuestions, 'id');
            $wrongQuestionIds = array_values(array_diff($allQuestionIds, $correctQuestionIds));

            $answersMap = (object) $newAttempt->answers()->pluck('option_id', 'question_id')->toArray();

            $targetQuestions = $cachedQuestions;
            if (!empty($newAttempt->question_ids)) {
                $allowedMap = array_flip($newAttempt->question_ids);
                $targetQuestions = array_values(array_filter(
                    $cachedQuestions,
                    static fn (array $q): bool => isset($allowedMap[$q['id']])
                ));
            }

            return response()->json([
                'success' => true,
                'message' => 'Bắt đầu làm lại các câu sai.',
                'data' => [
                    'attempt_id' => $newAttempt->id,
                    'quiz_id' => $quiz->id,
                    'quiz' => [
                        'id' => $quiz->id,
                        'title' => $quiz->title,
                        'category' => $quiz->category?->name,
                        'updated_at' => $quiz->updated_at?->toIso8601String(),
                    ],
                    'mode' => $newAttempt->mode,
                    'remaining_time' => null,
                    'answers' => $answersMap,
                    'wrong_question_ids' => $wrongQuestionIds,
                    'questions' => QuizQuestionCache::formatForClient($targetQuestions, true),
                ]
            ]);
        } catch (\Exception $e) {
            DB::rollBack();
            \Log::error('retryWrong error: ' . $e->getMessage() . "\n" . $e->getTraceAsString());
            return response()->json(['success' => false, 'message' => 'Lỗi máy chủ khi tạo bài thi mới. Vui lòng thử lại sau.'], 500);
        }
    }

    public function clearWrong(Request $request, $id)
    {
        $attempt = QuizAttempt::where('user_id', $request->user()->id)->findOrFail($id);

        if ($attempt->status !== 'doing') {
            return response()->json(['success' => false, 'message' => 'Chỉ có thể xóa đáp án sai khi bài thi đang diễn ra.'], 400);
        }

        // Xóa tất cả các câu trả lời sai của attempt này (Dùng boolean false tương thích chuẩn PostgreSQL)
        UserAnswer::where('attempt_id', $attempt->id)
            ->where('is_correct', false)
            ->delete();

        // Load lại answers bằng fresh query để đảm bảo đồng bộ
        $answers = (object) UserAnswer::where('attempt_id', $attempt->id)
            ->pluck('option_id', 'question_id')
            ->toArray();

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa các câu trả lời sai.',
            'data' => [
                'answers' => $answers
            ]
        ]);
    }
}
