<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OptionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $authUser = $request->user() ?? $request->user('sanctum');
        $ownerId = $request->attributes->get('quiz_owner_id')
            ?? ($this->relationLoaded('question') && $this->question->relationLoaded('quiz')
                ? $this->question->quiz->user_id
                : null);

        $canSeeAnswer = $request->routeIs('*.edit')
            || $request->attributes->get('is_practice_mode') === true
            || ($authUser !== null && (
                $authUser->role === 'admin'
                || $authUser->isOwnerOrSuperAdmin()
                || ($ownerId !== null && (int) $authUser->id === (int) $ownerId)
            ));

        return [
            'id' => $this->id,
            'option_text' => $this->option_text,
            // Only expose 'is_correct' if the request requires it (e.g. for owner, admin, or practice mode)
            'is_correct' => $this->when($canSeeAnswer, (bool) $this->is_correct),
            'order' => $this->order,
        ];
    }
}
