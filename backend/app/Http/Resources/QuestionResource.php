<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class QuestionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        try {
            $authUser = $request->user() ?? $request->user('sanctum');
            $ownerId = $request->attributes->get('quiz_owner_id')
                ?? ($this->relationLoaded('quiz') ? $this->quiz->user_id : null);

            $canSeeAnswer = $request->routeIs('*.edit')
                || $request->attributes->get('is_practice_mode') === true
                || ($authUser !== null && (
                    $authUser->role === 'admin'
                    || $authUser->isOwnerOrSuperAdmin()
                    || ($ownerId !== null && (int) $authUser->id === (int) $ownerId)
                ));

            return [
                'id' => $this->id,
                'quiz_id' => $this->quiz_id,
                'question_text' => $this->question_text,
                'question_image' => $this->question_image,
                'explanation' => $this->when($canSeeAnswer, $this->explanation),
                'type' => $this->type,
                'difficulty' => $this->difficulty,
                'points' => $this->points,
                'order' => $this->order,
                'options' => OptionResource::collection($this->whenLoaded('options')),
            ];
        } catch (\Throwable $e) {
            \Log::error("QuestionResource error: " . $e->getMessage() . " | Class of this: " . get_class($this) . " | Class of resource: " . (is_object($this->resource) ? get_class($this->resource) : gettype($this->resource)));
            throw $e;
        }
    }
}
