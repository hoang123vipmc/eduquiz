<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Laravel\Socialite\Facades\Socialite;

class SocialiteController extends Controller
{
    public function redirect(Request $request, $provider)
    {
        $frontendUrl = rtrim((string) (config('app.frontend_url') ?: 'https://openquiz-free.vercel.app'), '/');

        if ($provider !== 'google') {
            if ($request->wantsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Phương thức đăng nhập không được hỗ trợ.'
                ], 400);
            }
            return redirect()->away($frontendUrl . '/login?error=unsupported_provider');
        }

        $targetUrl = Socialite::driver($provider)->stateless()->redirect()->getTargetUrl();

        if ($request->wantsJson()) {
            return response()->json([
                'success' => true,
                'url' => $targetUrl
            ]);
        }

        return redirect()->away($targetUrl);
    }

    public function callback(Request $request, $provider)
    {
        $frontendUrl = rtrim((string) (config('app.frontend_url') ?: 'https://openquiz-free.vercel.app'), '/');

        if ($provider !== 'google') {
            return redirect()->away($frontendUrl . '/login?error=unsupported_provider');
        }

        try {
            $socialUser = Socialite::driver($provider)->stateless()->user();
            $socialEmail = strtolower(trim((string) $socialUser->getEmail()));

            $user = User::where('email', $socialEmail)->first();

            if (!$user) {
                $adminEmail = strtolower(trim((string) config('app.admin_email', '')));
                $isOwner = $adminEmail !== '' && $socialEmail !== '' && hash_equals($adminEmail, $socialEmail);
                $role = $isOwner ? 'admin' : 'student';

                $userName = $socialUser->getName() ?: $socialUser->getNickname();
                if (!$userName) {
                    $parts = explode('@', $socialEmail ?: 'user');
                    $userName = $parts[0] ?: 'User';
                }

                $user = User::create([
                    'name'        => $userName,
                    'email'       => $socialEmail,
                    'password'    => Hash::make(Str::random(32)),
                    'avatar'      => $socialUser->getAvatar(),
                    'role'        => $role,
                    'provider_id' => (string) $socialUser->getId(),
                ]);
            } else {
                if ($socialUser->getAvatar() && !$user->avatar) {
                    $user->avatar = $socialUser->getAvatar();
                }
                if ($socialUser->getId() && !$user->provider_id) {
                    $user->provider_id = (string) $socialUser->getId();
                }
                $user->last_login_at = now();
                $user->save();
            }

            // ── Security: Reject banned users ──────────────────────────────────
            if ($user->is_banned) {
                return redirect()->away($frontendUrl . '/login?error=banned');
            }

            // ── Sync ADMIN_EMAIL on login ────────────────────────────────────
            if ($user->isOwnerOrSuperAdmin() && $user->role !== 'admin') {
                $user->role = 'admin';
                $user->save();
            }

            // Issue a single-use short-lived exchange code instead of placing the bearer token in the URL.
            $code = Str::random(64);
            Cache::store('file')->put('oauth_code_' . $code, (int) $user->id, 60);

            return redirect()->away($frontendUrl . '/auth/callback?code=' . $code);
        } catch (\Throwable $e) {
            \Log::error('OAuth login failed: ' . $e->getMessage() . "\n" . $e->getTraceAsString());

            if ($request->wantsJson()) {
                return response()->json([
                    'success' => false,
                    'message' => 'Đăng nhập dịch vụ ngoài thất bại. Vui lòng thử lại.'
                ], 400);
            }

            return redirect()->away($frontendUrl . '/login?error=oauth_failed');
        }
    }

    public function exchangeCode(Request $request)
    {
        $validated = $request->validate([
            'code' => 'required|string|size:64',
        ]);

        $userId = Cache::store('file')->pull('oauth_code_' . $validated['code']);
        if (!$userId) {
            return response()->json([
                'success' => false,
                'message' => 'Mã xác thực Google không hợp lệ hoặc đã hết hạn.',
            ], 401);
        }

        $user = User::find($userId);
        if (!$user) {
            return response()->json([
                'success' => false,
                'message' => 'Tài khoản không tồn tại.',
            ], 401);
        }

        if ($user->is_banned) {
            return response()->json([
                'success' => false,
                'message' => 'Tài khoản của bạn đã bị khóa.',
            ], 403);
        }

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'success' => true,
            'data' => [
                'token' => $token,
                'user' => $user,
            ],
        ]);
    }
}
