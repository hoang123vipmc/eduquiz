<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Symfony\Component\HttpFoundation\Response;

class TrackTrafficMiddleware
{
    public const SESSIONS_KEY = 'live_monitor_sessions_v1';
    public const REQUESTS_KEY = 'live_monitor_requests_v1';
    public const TRAFFIC_KEY = 'live_monitor_traffic_v1';
    public const ONLINE_WINDOW_SECONDS = 300;
    private const CACHE_TTL_SECONDS = 3600;
    private const MAX_SESSIONS = 200;
    private const MAX_REQUESTS = 80;
    private const MAX_TRAFFIC_MINUTES = 60;

    public function handle(Request $request, Closure $next): Response
    {
        $start = microtime(true);
        $response = $next($request);

        if ($request->isMethod('OPTIONS')) {
            return $response;
        }

        $path = '/' . ltrim($request->path(), '/');
        if (
            $path === '/api/health'
            || $path === '/api/v1/health'
            || $path === '/api/v1/admin/live-monitor'
        ) {
            return $response;
        }

        try {
            $durationMs = (int) round((microtime(true) - $start) * 1000);
            $nowTs = time();
            $vnNow = now('Asia/Ho_Chi_Minh');

            $ip = $request->ip() ?: 'unknown';
            $device = self::parseDevice((string) $request->userAgent());
            $status = $response->getStatusCode();
            $content = $response->getContent();
            $bytes = is_string($content) ? strlen($content) : 0;

            $originHeader = (string) ($request->headers->get('origin') ?: $request->headers->get('referer') ?: '');
            $origin = $originHeader !== '' ? substr($originHeader, 0, 120) : '';

            $user = $request->user() ?? $request->user('sanctum');

            // Use local file store so telemetry never adds remote DB latency per API request.
            $store = Cache::store('file');

            // 1. Update rolling online sessions (5-minute active window)
            $sessions = $store->get(self::SESSIONS_KEY, []);
            if (!is_array($sessions)) {
                $sessions = [];
            }

            $cutoff = $nowTs - self::ONLINE_WINDOW_SECONDS;
            foreach ($sessions as $key => $entry) {
                if (!is_array($entry) || (($entry['last_seen_at'] ?? 0) < $cutoff)) {
                    unset($sessions[$key]);
                }
            }

            $sessionKey = $user
                ? 'u_' . $user->id
                : 'g_' . substr(md5($ip . '|' . $device), 0, 12);

            $prevCount = (int) ($sessions[$sessionKey]['requests_count'] ?? 0);
            $sessions[$sessionKey] = [
                'type' => $user ? 'user' : 'guest',
                'user_id' => $user?->id,
                'name' => $user?->name ?? 'Khách vãng lai',
                'email' => $user?->email,
                'role' => $user?->role ?? 'guest',
                'ip' => $ip,
                'device' => $device,
                'last_path' => $path,
                'last_seen_at' => $nowTs,
                'requests_count' => $prevCount + 1,
            ];

            if (count($sessions) > self::MAX_SESSIONS) {
                uasort($sessions, static fn (array $a, array $b): int => ($b['last_seen_at'] ?? 0) <=> ($a['last_seen_at'] ?? 0));
                $sessions = array_slice($sessions, 0, self::MAX_SESSIONS, true);
            }
            $store->put(self::SESSIONS_KEY, $sessions, self::CACHE_TTL_SECONDS);

            // 2. Update newest-first request log ring buffer (no tokens/bodies/query secrets)
            $requests = $store->get(self::REQUESTS_KEY, []);
            if (!is_array($requests)) {
                $requests = [];
            }

            array_unshift($requests, [
                'time' => $vnNow->format('H:i:s'),
                'ts' => $nowTs,
                'method' => $request->method(),
                'path' => $path,
                'status' => $status,
                'duration_ms' => $durationMs,
                'bytes' => $bytes,
                'ip' => $ip,
                'user_name' => $user?->name,
                'user_email' => $user?->email,
                'device' => $device,
                'origin' => $origin,
            ]);

            if (count($requests) > self::MAX_REQUESTS) {
                $requests = array_slice($requests, 0, self::MAX_REQUESTS);
            }
            $store->put(self::REQUESTS_KEY, $requests, self::CACHE_TTL_SECONDS);

            // 3. Update per-minute traffic counters (last 60 minutes)
            $traffic = $store->get(self::TRAFFIC_KEY, []);
            if (!is_array($traffic)) {
                $traffic = [];
            }

            $minuteKey = $vnNow->format('Y-m-d H:i');
            if (!isset($traffic[$minuteKey]) || !is_array($traffic[$minuteKey])) {
                $traffic[$minuteKey] = ['requests' => 0, 'errors' => 0, 'bytes' => 0];
            }
            $traffic[$minuteKey]['requests']++;
            if ($status >= 400) {
                $traffic[$minuteKey]['errors']++;
            }
            $traffic[$minuteKey]['bytes'] += $bytes;

            $oldestMinuteKey = $vnNow->copy()->subMinutes(self::MAX_TRAFFIC_MINUTES - 1)->format('Y-m-d H:i');
            foreach (array_keys($traffic) as $k) {
                if ((string) $k < $oldestMinuteKey) {
                    unset($traffic[$k]);
                }
            }
            $store->put(self::TRAFFIC_KEY, $traffic, self::CACHE_TTL_SECONDS);
        } catch (\Throwable) {
            // Never fail or block normal API responses due to telemetry errors.
        }

        return $response;
    }

    private static function parseDevice(string $ua): string
    {
        if ($ua === '') {
            return 'Không rõ thiết bị';
        }

        $lower = strtolower($ua);
        if (str_contains($lower, 'bot') || str_contains($lower, 'crawler') || str_contains($lower, 'spider')) {
            return 'Bot / Crawler';
        }
        if (str_contains($lower, 'curl') || str_contains($lower, 'powershell') || str_contains($lower, 'python-requests')) {
            return 'CLI / Script';
        }

        $browser = 'Trình duyệt khác';
        if (str_contains($lower, 'edg/')) {
            $browser = 'Edge';
        } elseif (str_contains($lower, 'opr/') || str_contains($lower, 'opera')) {
            $browser = 'Opera';
        } elseif (str_contains($lower, 'chrome') || str_contains($lower, 'crios')) {
            $browser = 'Chrome';
        } elseif (str_contains($lower, 'firefox') || str_contains($lower, 'fxios')) {
            $browser = 'Firefox';
        } elseif (str_contains($lower, 'safari')) {
            $browser = 'Safari';
        }

        $os = 'OS khác';
        if (str_contains($lower, 'iphone') || str_contains($lower, 'ipad')) {
            $os = 'iOS';
        } elseif (str_contains($lower, 'android')) {
            $os = 'Android';
        } elseif (str_contains($lower, 'windows')) {
            $os = 'Windows';
        } elseif (str_contains($lower, 'mac os') || str_contains($lower, 'macintosh')) {
            $os = 'macOS';
        } elseif (str_contains($lower, 'linux')) {
            $os = 'Linux';
        }

        return "{$browser} / {$os}";
    }
}
