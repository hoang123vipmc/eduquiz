<?php

namespace App\Services;

use App\Models\Question;
use Illuminate\Support\Facades\Cache;

class QuizQuestionCache
{
    private const TTL_SECONDS = 86400;

    public static function cacheKey(int $quizId): string
    {
        return "quiz_questions_v2_{$quizId}";
    }

    /**
     * Load and cache all questions (with options) for a quiz in canonical order.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function getAll(int $quizId): array
    {
        return Cache::remember(self::cacheKey($quizId), self::TTL_SECONDS, function () use ($quizId) {
            return Question::select(['id', 'quiz_id', 'question_text', 'question_image', 'explanation', 'type', 'order'])
                ->where('quiz_id', $quizId)
                ->with(['options' => static function ($q): void {
                    $q->select(['id', 'question_id', 'option_text', 'is_correct', 'order'])
                        ->orderBy('order')
                        ->orderBy('id');
                }])
                ->orderBy('order')
                ->orderBy('id')
                ->get()
                ->map(static function (Question $q): array {
                    return [
                        'id' => $q->id,
                        'question_text' => $q->question_text,
                        'question_image' => $q->question_image,
                        'explanation' => $q->explanation,
                        'type' => $q->type,
                        'order' => $q->order,
                        'options' => $q->options->map(static fn ($opt): array => [
                            'id' => $opt->id,
                            'option_text' => $opt->option_text,
                            'is_correct' => (bool) $opt->is_correct,
                            'order' => $opt->order,
                        ])->values()->all(),
                    ];
                })
                ->values()
                ->all();
        });
    }

    /**
     * Filter cached question arrays before returning to clients.
     * Strictly strips explanation and option is_correct when $canSeeAnswer is false.
     *
     * @param array<int, array<string, mixed>> $questions
     * @return array<int, array<string, mixed>>
     */
    public static function formatForClient(array $questions, bool $canSeeAnswer): array
    {
        if ($canSeeAnswer) {
            return array_values($questions);
        }

        $result = [];
        foreach ($questions as $q) {
            $filtered = $q;
            unset($filtered['explanation']);
            $filtered['options'] = array_map(static function (array $opt): array {
                unset($opt['is_correct']);
                return $opt;
            }, $filtered['options'] ?? []);
            $result[] = $filtered;
        }

        return $result;
    }

    public static function forget(int $quizId): void
    {
        Cache::forget(self::cacheKey($quizId));
    }
}
