<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Models\Result;
use App\Models\QuizAttempt;
use App\Http\Middleware\TrackTrafficMiddleware;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;

class AdminController extends Controller
{
    // ───────────────────────────────────────────────────────────────
    //  OVERVIEW STATS
    // ───────────────────────────────────────────────────────────────

    public function overview()
    {
        $totalUsers     = User::count();
        $newUsersWeek   = User::where('created_at', '>=', now()->subDays(7))->count();
        $totalAttempts  = QuizAttempt::count();
        $bannedUsers    = User::where('is_banned', true)->count();
        $adminUsers     = User::where('role', 'admin')->count();

        // Users registered per day for last 14 days
        $userTrend = User::where('created_at', '>=', now()->subDays(13)->startOfDay())
            ->selectRaw('DATE(created_at) as date, COUNT(*) as count')
            ->groupBy('date')
            ->orderBy('date')
            ->get()
            ->map(fn($r) => [
                'date'  => \Carbon\Carbon::parse($r->date)->format('d/m'),
                'count' => $r->count,
            ]);

        return response()->json([
            'success' => true,
            'data' => [
                'total_users'    => $totalUsers,
                'new_users_week' => $newUsersWeek,
                'total_attempts' => $totalAttempts,
                'banned_users'   => $bannedUsers,
                'admin_users'    => $adminUsers,
                'user_trend'     => $userTrend,
            ]
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  LIVE MONITOR (Real-time sessions, active attempts, IPs, traffic)
    // ───────────────────────────────────────────────────────────────

    public function liveMonitor()
    {
        $nowTs = time();
        $vnNow = now('Asia/Ho_Chi_Minh');
        $store = Cache::store('file');

        // 1. Online sessions (active within last 5 minutes)
        $rawSessions = $store->get(TrackTrafficMiddleware::SESSIONS_KEY, []);
        if (!is_array($rawSessions)) {
            $rawSessions = [];
        }

        $cutoff = $nowTs - TrackTrafficMiddleware::ONLINE_WINDOW_SECONDS;
        $onlineSessions = [];
        $onlineUsers = 0;
        $onlineGuests = 0;

        foreach ($rawSessions as $entry) {
            if (!is_array($entry) || (($entry['last_seen_at'] ?? 0) < $cutoff)) {
                continue;
            }
            $isUser = ($entry['type'] ?? 'guest') === 'user';
            if ($isUser) {
                $onlineUsers++;
            } else {
                $onlineGuests++;
            }
            $entry['seconds_ago'] = max(0, $nowTs - (int) ($entry['last_seen_at'] ?? $nowTs));
            $onlineSessions[] = $entry;
        }

        usort($onlineSessions, static fn (array $a, array $b): int => ($b['last_seen_at'] ?? 0) <=> ($a['last_seen_at'] ?? 0));

        // 2. Active quiz attempts currently in progress
        $activeAttempts = QuizAttempt::with(['user:id,name,email', 'quiz:id,title,total_questions'])
            ->withCount('answers')
            ->where('status', 'doing')
            ->where('started_at', '>=', now()->subHours(4))
            ->orderByDesc('started_at')
            ->limit(50)
            ->get()
            ->map(static function (QuizAttempt $attempt): array {
                $totalQuestions = (!empty($attempt->question_ids) && is_array($attempt->question_ids))
                    ? count($attempt->question_ids)
                    : (int) ($attempt->quiz?->total_questions ?? 0);

                return [
                    'id'              => $attempt->id,
                    'user_name'       => $attempt->user?->name ?? 'Người dùng #' . $attempt->user_id,
                    'user_email'      => $attempt->user?->email ?? '',
                    'quiz_id'         => $attempt->quiz_id,
                    'quiz_title'      => $attempt->quiz?->title ?? 'Đề thi #' . $attempt->quiz_id,
                    'mode'            => $attempt->mode,
                    'answered_count'  => (int) $attempt->answers_count,
                    'total_questions' => $totalQuestions,
                    'started_at'      => $attempt->started_at->timezone('Asia/Ho_Chi_Minh')->format('H:i:s d/m'),
                    'elapsed_minutes' => (int) floor(max(0, $attempt->started_at->diffInSeconds(now())) / 60),
                ];
            })
            ->values();

        // 3. Recent HTTP requests & top IPs
        $rawRequests = $store->get(TrackTrafficMiddleware::REQUESTS_KEY, []);
        if (!is_array($rawRequests)) {
            $rawRequests = [];
        }

        $ipStats = [];
        foreach ($rawRequests as $req) {
            if (!is_array($req)) {
                continue;
            }
            $ip = (string) ($req['ip'] ?? 'unknown');
            if (!isset($ipStats[$ip])) {
                $ipStats[$ip] = [
                    'ip'           => $ip,
                    'requests'     => 0,
                    'errors'       => 0,
                    'bytes'        => 0,
                    'last_seen_at' => (string) ($req['time'] ?? ''),
                    'last_ts'      => (int) ($req['ts'] ?? 0),
                    'user_name'    => $req['user_name'] ?? null,
                    'device'       => (string) ($req['device'] ?? ''),
                ];
            }
            $ipStats[$ip]['requests']++;
            if ((int) ($req['status'] ?? 200) >= 400) {
                $ipStats[$ip]['errors']++;
            }
            $ipStats[$ip]['bytes'] += (int) ($req['bytes'] ?? 0);
            if (!$ipStats[$ip]['user_name'] && !empty($req['user_name'])) {
                $ipStats[$ip]['user_name'] = $req['user_name'];
            }
        }

        $topIps = array_values($ipStats);
        usort($topIps, static fn (array $a, array $b): int => $b['requests'] <=> $a['requests']);
        $topIps = array_slice($topIps, 0, 12);
        $recentRequests = array_slice($rawRequests, 0, 50);

        // 4. Per-minute traffic & bandwidth
        $rawTraffic = $store->get(TrackTrafficMiddleware::TRAFFIC_KEY, []);
        if (!is_array($rawTraffic)) {
            $rawTraffic = [];
        }

        $cutoff15mKey = $vnNow->copy()->subMinutes(14)->format('Y-m-d H:i');
        $cutoff60mKey = $vnNow->copy()->subMinutes(59)->format('Y-m-d H:i');

        $requests15m = 0;
        $errors15m = 0;
        $bytes60m = 0;

        foreach ($rawTraffic as $minuteKey => $bucket) {
            if (!is_array($bucket)) {
                continue;
            }
            $k = (string) $minuteKey;
            if ($k >= $cutoff60mKey) {
                $bytes60m += (int) ($bucket['bytes'] ?? 0);
            }
            if ($k >= $cutoff15mKey) {
                $requests15m += (int) ($bucket['requests'] ?? 0);
                $errors15m += (int) ($bucket['errors'] ?? 0);
            }
        }

        $trafficPerMinute = [];
        for ($i = 14; $i >= 0; $i--) {
            $t = $vnNow->copy()->subMinutes($i);
            $k = $t->format('Y-m-d H:i');
            $bucket = $rawTraffic[$k] ?? ['requests' => 0, 'errors' => 0, 'bytes' => 0];
            $trafficPerMinute[] = [
                'minute'   => $t->format('H:i'),
                'requests' => (int) ($bucket['requests'] ?? 0),
                'errors'   => (int) ($bucket['errors'] ?? 0),
                'bytes_kb' => round(((int) ($bucket['bytes'] ?? 0)) / 1024, 1),
            ];
        }

        return response()->json([
            'success' => true,
            'data'    => [
                'summary' => [
                    'online_total'           => count($onlineSessions),
                    'online_users'           => $onlineUsers,
                    'online_guests'          => $onlineGuests,
                    'active_attempts_count'  => $activeAttempts->count(),
                    'requests_last_15m'      => $requests15m,
                    'errors_last_15m'        => $errors15m,
                    'bandwidth_last_60m_kb'  => round($bytes60m / 1024, 1),
                    'cache_driver'           => config('cache.default'),
                    'server_time'            => $vnNow->format('H:i:s d/m/Y'),
                ],
                'online_sessions'    => $onlineSessions,
                'active_attempts'    => $activeAttempts,
                'top_ips'            => $topIps,
                'recent_requests'    => $recentRequests,
                'traffic_per_minute' => $trafficPerMinute,
            ]
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  USER LIST
    // ───────────────────────────────────────────────────────────────

    public function users(Request $request)
    {
        $query = User::withCount(['attempts']);

        // Search by name or email
        if ($search = $request->query('search')) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                  ->orWhere('email', 'like', "%{$search}%");
            });
        }

        // Filter by role
        if ($role = $request->query('role')) {
            $query->where('role', $role);
        }

        // Filter by status
        if ($request->query('status') === 'banned') {
            $query->where('is_banned', true);
        } elseif ($request->query('status') === 'active') {
            $query->where('is_banned', false);
        }

        $users = $query->orderBy('created_at', 'desc')
            ->paginate(20);

        return response()->json([
            'success' => true,
            'data'    => $users,
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  USER DETAIL
    // ───────────────────────────────────────────────────────────────

    public function userDetail(int $id)
    {
        $user = User::withCount(['attempts'])->findOrFail($id);

        // Last 10 attempts
        $history = Result::with('attempt.quiz:id,title,slug')
            ->whereHas('attempt', fn($q) => $q->where('user_id', $id))
            ->orderBy('created_at', 'desc')
            ->take(10)
            ->get()
            ->map(fn($r) => [
                'quiz_title'        => $r->attempt?->quiz?->title,
                'score'             => $r->score,
                'accuracy'          => $r->accuracy,
                'time_taken_seconds'=> $r->time_taken_seconds,
                'created_at'        => $r->created_at,
            ]);

        return response()->json([
            'success' => true,
            'data' => [
                'user'    => $user,
                'history' => $history,
            ]
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  BAN / UNBAN
    // ───────────────────────────────────────────────────────────────

    public function toggleBan(int $id, Request $request)
    {
        $admin = $request->user();
        $user  = User::findOrFail($id);

        if ($user->id === $admin->id) {
            return response()->json([
                'success' => false,
                'message' => 'Bạn không thể tự khóa tài khoản của mình.',
            ], 400);
        }

        // ── Security: Bảo vệ Super Admin / Owner ──
        if ($this->isOwnerOrSuperAdmin($user)) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể khóa tài khoản Quản trị viên tối cao/Chủ sở hữu hệ thống.',
            ], 403);
        }

        // ── Security: Ngăn admin khóa tài khoản của admin khác (privilege confusion) ──
        if ($user->role === 'admin' && !$this->isOwnerOrSuperAdmin($admin)) {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ Quản trị viên tối cao mới có thể khóa tài khoản Quản trị viên khác.',
            ], 403);
        }

        $user->is_banned = !$user->is_banned;
        $user->save();

        // Revoke all tokens nếu khóa
        if ($user->is_banned) {
            $user->tokens()->delete();
        }

        return response()->json([
            'success' => true,
            'message' => $user->is_banned ? 'Đã khóa tài khoản.' : 'Đã mở khóa tài khoản.',
            'data'    => ['is_banned' => $user->is_banned],
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  CHANGE ROLE
    // ───────────────────────────────────────────────────────────────

    public function changeRole(int $id, Request $request)
    {
        $request->validate([
            'role' => 'required|in:admin,teacher,student',
        ]);

        $admin = $request->user();
        $user  = User::findOrFail($id);

        if ($user->id === $admin->id) {
            return response()->json([
                'success' => false,
                'message' => 'Bạn không thể tự thay đổi quyền của mình.',
            ], 400);
        }

        // ── Security: Bảo vệ Super Admin / Owner không bị hạ quyền ──
        if ($this->isOwnerOrSuperAdmin($user)) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể thay đổi quyền hạn của Quản trị viên tối cao/Chủ sở hữu hệ thống.',
            ], 403);
        }

        // ── Security: Chỉ Super Admin mới có quyền đổi role của Quản trị viên khác ──
        if ($user->role === 'admin' && !$this->isOwnerOrSuperAdmin($admin)) {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ Quản trị viên tối cao mới có thể thay đổi quyền hạn của Quản trị viên khác.',
            ], 403);
        }

        // ── Security: Ngăn admin nâng quyền admin cho người khác nếu không phải super admin ──
        if ($request->role === 'admin' && $user->role === 'admin') {
            return response()->json([
                'success' => false,
                'message' => 'Người dùng này đã là Quản trị viên.',
            ], 400);
        }

        $user->role = $request->role;
        $user->save();

        return response()->json([
            'success' => true,
            'message' => 'Cập nhật quyền hạn thành công.',
            'data'    => ['role' => $user->role],
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  RESET PASSWORD
    // ───────────────────────────────────────────────────────────────

    public function resetPassword(int $id, Request $request)
    {
        $request->validate([
            // Tối thiểu 8 ký tự, nhất quán với trang đăng ký
            'new_password' => 'required|string|min:8',
        ], [
            'new_password.min' => 'Mật khẩu mới phải có ít nhất 8 ký tự.',
        ]);

        $admin = $request->user();
        $user  = User::findOrFail($id);

        // ── Security: Admin không thể reset password của chính mình qua route này ──
        if ($user->id === $admin->id) {
            return response()->json([
                'success' => false,
                'message' => 'Hãy dùng tính năng đổi mật khẩu trong cài đặt tài khoản.',
            ], 400);
        }

        // ── Security: Bảo vệ Super Admin ──
        if ($this->isOwnerOrSuperAdmin($user)) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể đặt lại mật khẩu của Quản trị viên tối cao qua trang quản trị.',
            ], 403);
        }

        // ── Security: Admin không thể reset password của admin khác ──
        if ($user->role === 'admin') {
            return response()->json([
                'success' => false,
                'message' => 'Không thể đặt lại mật khẩu cho tài khoản Quản trị viên khác.',
            ], 403);
        }

        if ($user->provider_id && !$user->password) {
            return response()->json([
                'success' => false,
                'message' => 'Tài khoản này đăng nhập qua Google, không thể đặt lại mật khẩu.',
            ], 400);
        }

        $user->password = Hash::make($request->new_password);
        $user->save();

        // Revoke all tokens to force re-login
        $user->tokens()->delete();

        return response()->json([
            'success' => true,
            'message' => 'Đã đặt lại mật khẩu. Người dùng sẽ cần đăng nhập lại.',
        ]);
    }

    // ───────────────────────────────────────────────────────────────
    //  DELETE USER
    // ───────────────────────────────────────────────────────────────

    public function deleteUser(int $id, Request $request)
    {
        $admin = $request->user();
        $user  = User::findOrFail($id);

        if ($user->id === $admin->id) {
            return response()->json([
                'success' => false,
                'message' => 'Bạn không thể xóa tài khoản của chính mình.',
            ], 400);
        }

        // ── Security: Bảo vệ Super Admin không bị xóa ──
        if ($this->isOwnerOrSuperAdmin($user)) {
            return response()->json([
                'success' => false,
                'message' => 'Không thể xóa tài khoản Quản trị viên tối cao/Chủ sở hữu hệ thống.',
            ], 403);
        }

        // ── Security: Ngăn admin thường xóa tài khoản của Admin khác ──
        if ($user->role === 'admin' && !$this->isOwnerOrSuperAdmin($admin)) {
            return response()->json([
                'success' => false,
                'message' => 'Chỉ Quản trị viên tối cao mới có thể xóa tài khoản Quản trị viên khác.',
            ], 403);
        }

        $user->tokens()->delete();
        $user->delete();

        return response()->json([
            'success' => true,
            'message' => 'Đã xóa tài khoản thành công.',
        ]);
    }

    /**
     * Kiểm tra xem user có phải là Quản trị viên tối cao / Chủ sở hữu hay không
     */
    private function isOwnerOrSuperAdmin(User $user): bool
    {
        return $user->isOwnerOrSuperAdmin();
    }
}
