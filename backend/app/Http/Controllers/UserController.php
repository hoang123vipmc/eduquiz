<?php

namespace App\Http\Controllers;

use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\DB;
use App\Models\Result;
use App\Models\QuizAttempt;

class UserController extends Controller
{
    public function stats(Request $request)
    {
        $userId = $request->user()->id;

        $stats = DB::table('results')
            ->join('quiz_attempts', 'results.attempt_id', '=', 'quiz_attempts.id')
            ->where('quiz_attempts.user_id', $userId)
            ->selectRaw('COUNT(*) as total_quizzes, AVG(accuracy) as avg_accuracy, SUM(time_taken_seconds) as total_time_seconds')
            ->first();

        $totalQuizzes = (int) ($stats->total_quizzes ?? 0);
        $avgAccuracy = (float) ($stats->avg_accuracy ?? 0);
        $totalTimeSeconds = (int) ($stats->total_time_seconds ?? 0);

        // Tính chuỗi ngày học liên tiếp (Streak) & hoạt động theo giờ Việt Nam (+07:00)
        $vnTz = 'Asia/Ho_Chi_Minh';
        $nowVn = Carbon::now($vnTz);
        $sevenDaysAgoKey = $nowVn->copy()->subDays(6)->format('Y-m-d');
        $weekStartKey = $nowVn->copy()->startOfWeek(Carbon::MONDAY)->format('Y-m-d');

        $rows = DB::table('results')
            ->join('quiz_attempts', 'results.attempt_id', '=', 'quiz_attempts.id')
            ->where('quiz_attempts.user_id', $userId)
            ->select('results.created_at', 'results.accuracy', 'results.time_taken_seconds')
            ->orderBy('results.created_at', 'desc')
            ->get();

        $dateSet = [];
        $trendGroups = [];

        foreach ($rows as $row) {
            $dateKey = Carbon::parse($row->created_at)->timezone($vnTz)->format('Y-m-d');
            $dateSet[$dateKey] = true;

            if ($dateKey >= $sevenDaysAgoKey) {
                if (!isset($trendGroups[$dateKey])) {
                    $trendGroups[$dateKey] = [
                        'sum_accuracy' => 0.0,
                        'sum_time' => 0,
                        'count' => 0,
                    ];
                }
                $trendGroups[$dateKey]['sum_accuracy'] += (float) $row->accuracy;
                $trendGroups[$dateKey]['sum_time'] += (int) $row->time_taken_seconds;
                $trendGroups[$dateKey]['count']++;
            }
        }

        // Đếm streak liên tiếp tính tới hôm nay (hoặc hôm qua nếu hôm nay chưa làm bài)
        $streak = 0;
        $cursor = $nowVn->copy()->startOfDay();
        if (!isset($dateSet[$cursor->format('Y-m-d')])) {
            $yesterday = $cursor->copy()->subDay();
            if (isset($dateSet[$yesterday->format('Y-m-d')])) {
                $cursor = $yesterday;
            }
        }
        while (isset($dateSet[$cursor->format('Y-m-d')])) {
            $streak++;
            $cursor->subDay();
        }

        $activeDates = array_values(array_filter(array_keys($dateSet), fn ($d) => $d >= $weekStartKey));

        ksort($trendGroups);
        $trend = [];
        foreach ($trendGroups as $dateKey => $agg) {
            $trend[] = [
                'date' => Carbon::createFromFormat('Y-m-d', $dateKey, $vnTz)->format('d/m'),
                'accuracy' => round($agg['sum_accuracy'] / max(1, $agg['count']), 1),
                'time_minutes' => round($agg['sum_time'] / 60, 1),
                'quizzes' => $agg['count'],
            ];
        }

        return response()->json([
            'success' => true,
            'data' => [
                'total_quizzes' => $totalQuizzes,
                'accuracy' => round($avgAccuracy, 1),
                'total_time_seconds' => $totalTimeSeconds,
                'streak_days' => $streak,
                'active_dates' => $activeDates,
                'trend' => $trend
            ]
        ]);
    }

    public function history(Request $request)
    {
        $userId = $request->user()->id;
        $search = trim($request->query('search', ''));
        $status = $request->query('status', ''); // 'passed', 'failed', 'all'
        $perPage = (int) $request->query('per_page', 15);

        $query = Result::with('attempt.quiz:id,title,category_id,total_questions,duration_minutes,slug,passing_score', 'attempt.quiz.category:id,name,icon')
            ->whereHas('attempt', function ($query) use ($userId, $search) {
                $query->where('user_id', $userId);
                if ($search !== '') {
                    $query->whereHas('quiz', function ($quizQuery) use ($search) {
                        $quizQuery->where('title', 'like', "%{$search}%");
                    });
                }
            });

        if ($status === 'passed') {
            $query->where('score', '>=', 50);
        } elseif ($status === 'failed') {
            $query->where('score', '<', 50);
        }

        $paginator = $query->orderBy('created_at', 'desc')->paginate($perPage);

        $history = collect($paginator->items())->map(function ($result) {
            // Đưa quiz ra cấp độ root của history item để Frontend dễ sử dụng
            $item = $result->toArray();
            $item['quiz'] = $result->attempt->quiz ?? null;
            $quizTotal = $result->attempt?->quiz?->total_questions;
            $calculatedTotal = $result->correct_answers + $result->wrong_answers + ($result->skipped_answers ?? 0);
            $item['total_questions'] = $quizTotal ?: ($calculatedTotal > 0 ? $calculatedTotal : null);
            return $item;
        });

        return response()->json([
            'success' => true,
            'data' => $history,
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'last_page'    => $paginator->lastPage(),
                'per_page'     => $paginator->perPage(),
                'total'        => $paginator->total(),
            ]
        ]);
    }

    public function updateProfile(Request $request)
    {
        $request->validate([
            'name'   => 'required|string|max:255',
            'student_id' => 'nullable|string|max:20',
            'avatar' => ['nullable', 'string', 'max:2048', function ($attr, $value, $fail) {
                // Chỉ cho phép URL http/https, ảnh hệ thống hoặc data URI ảnh - ngăn JavaScript URI (XSS)
                if ($value && !preg_match('#^(https?://|/images/|/uploads/|data:image/(jpeg|png|webp|gif);base64,)#i', $value)) {
                    $fail('Avatar phải là URL ảnh hợp lệ (http/https) hoặc ảnh tải lên hệ thống.');
                }
            }],
        ]);

        $user = $request->user();
        $user->name = $request->name;
        if ($request->has('avatar')) {
            $user->avatar = $request->avatar;
        }
        if ($request->has('student_id')) {
            $user->student_id = $request->student_id ?: null;
        }
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật thông tin thành công.',
            'data' => $user
        ]);
    }

    public function changePassword(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string',
            'new_password' => 'required|string|min:8|confirmed',
        ], [
            'new_password.min' => 'Mật khẩu mới phải có ít nhất 8 ký tự.',
            'new_password.confirmed' => 'Xác nhận mật khẩu mới không khớp.',
        ]);

        $user = $request->user();

        // Kiểm tra xem người dùng có đăng nhập bằng provider ngoài (Google) không
        if ($user->provider_id && !$user->password) {
            return response()->json([
                'success' => false,
                'message' => 'Tài khoản đăng nhập qua dịch vụ ngoài không thể đổi mật khẩu.'
            ], 400);
        }

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'success' => false,
                'message' => 'Mật khẩu hiện tại không chính xác.'
            ], 400);
        }

        $user->password = Hash::make($request->new_password);
        $user->save();

        // ── Security: Thu hồi các session/token ở các thiết bị khác khi đổi mật khẩu ──
        $currentTokenId = $request->user()->currentAccessToken()?->id;
        if ($currentTokenId) {
            $user->tokens()->where('id', '!=', $currentTokenId)->delete();
        }

        return response()->json([
            'success' => true,
            'message' => 'Đổi mật khẩu thành công.'
        ]);
    }
}
