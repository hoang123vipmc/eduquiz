<?php

namespace Tests\Feature;

use Tests\TestCase;

class ApiSecurityTest extends TestCase
{
    public function test_health_endpoint_returns_ok(): void
    {
        $response = $this->get('/up');

        $response->assertStatus(200);
    }

    public function test_authenticated_user_endpoint_requires_bearer_token(): void
    {
        $response = $this->getJson('/api/v1/user');

        $response->assertStatus(401);
    }

    public function test_oauth_exchange_rejects_invalid_code_format(): void
    {
        $response = $this->postJson('/api/v1/auth/exchange-code', [
            'code' => 'short',
        ]);

        $response->assertStatus(422);
    }
}
