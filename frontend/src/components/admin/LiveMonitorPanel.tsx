"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import api from "@/lib/axios";
import { cn } from "@/lib/utils";
import {
  Activity,
  Users,
  BookOpen,
  Globe,
  AlertTriangle,
  RefreshCcw,
  Loader2,
  Search,
  Clock,
  Server,
  Pause,
  Play,
  ArrowDownToLine,
} from "lucide-react";

interface LiveSummary {
  online_total: number;
  online_users: number;
  online_guests: number;
  active_attempts_count: number;
  requests_last_15m: number;
  errors_last_15m: number;
  bandwidth_last_60m_kb: number;
  cache_driver: string;
  server_time: string;
}

interface OnlineSession {
  type: "user" | "guest";
  user_id?: number | null;
  name: string;
  email?: string | null;
  role: string;
  ip: string;
  device: string;
  last_path: string;
  last_seen_at: number;
  seconds_ago: number;
  requests_count: number;
}

interface ActiveAttempt {
  id: number;
  user_name: string;
  user_email: string;
  quiz_id: number;
  quiz_title: string;
  mode: "practice" | "exam";
  answered_count: number;
  total_questions: number;
  started_at: string;
  elapsed_minutes: number;
}

interface TopIp {
  ip: string;
  requests: number;
  errors: number;
  bytes: number;
  last_seen_at: string;
  user_name?: string | null;
  device: string;
}

interface RecentRequest {
  time: string;
  ts: number;
  method: string;
  path: string;
  status: number;
  duration_ms: number;
  bytes: number;
  ip: string;
  user_name?: string | null;
  user_email?: string | null;
  device: string;
  origin: string;
}

interface TrafficMinute {
  minute: string;
  requests: number;
  errors: number;
  bytes_kb: number;
}

interface LiveMonitorData {
  summary: LiveSummary;
  online_sessions: OnlineSession[];
  active_attempts: ActiveAttempt[];
  top_ips: TopIp[];
  recent_requests: RecentRequest[];
  traffic_per_minute: TrafficMinute[];
}

function formatBytesKb(kb: number): string {
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(2)} MB`;
  }
  return `${kb.toFixed(1)} KB`;
}

function formatSecondsAgo(sec: number): string {
  if (sec < 5) return "Vừa xong";
  if (sec < 60) return `${sec}s trước`;
  return `${Math.floor(sec / 60)}p trước`;
}

export function LiveMonitorPanel() {
  const [data, setData] = useState<LiveMonitorData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [logFilter, setLogFilter] = useState("");

  const fetchLive = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await api.get("/admin/live-monitor");
      if (res.data?.success && res.data.data) {
        setData(res.data.data);
      } else {
        setError(res.data?.message || "Không thể tải dữ liệu giám sát.");
      }
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Lỗi kết nối máy chủ giám sát.";
      setError(message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchLive(false);
  }, [fetchLive]);

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        fetchLive(true);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchLive]);

  const filteredRequests = useMemo(() => {
    if (!data?.recent_requests) return [];
    const q = logFilter.trim().toLowerCase();
    if (!q) return data.recent_requests;
    return data.recent_requests.filter((r) => {
      return (
        r.ip.toLowerCase().includes(q) ||
        r.path.toLowerCase().includes(q) ||
        String(r.status).includes(q) ||
        (r.user_name || "").toLowerCase().includes(q) ||
        (r.user_email || "").toLowerCase().includes(q) ||
        r.device.toLowerCase().includes(q) ||
        (r.origin || "").toLowerCase().includes(q)
      );
    });
  }, [data?.recent_requests, logFilter]);

  const maxTrafficReq = useMemo(() => {
    if (!data?.traffic_per_minute?.length) return 1;
    return Math.max(1, ...data.traffic_per_minute.map((m) => m.requests));
  }, [data?.traffic_per_minute]);

  if (loading && !data) {
    return (
      <div
        className="flex flex-col items-center justify-center py-20 gap-3 text-muted-foreground"
        aria-busy="true"
        role="status"
      >
        <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
        <p className="text-sm">Đang tải dữ liệu giám sát trực tiếp...</p>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-8 rounded-2xl bg-card border border-destructive/30 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-destructive mx-auto" aria-hidden="true" />
        <p className="text-sm font-semibold text-foreground">{error}</p>
        <button
          type="button"
          onClick={() => fetchLive(false)}
          className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { summary, online_sessions, active_attempts, top_ips, traffic_per_minute } = data;
  const isFileCache = summary.cache_driver === "file";

  return (
    <div className="space-y-5" aria-busy={refreshing}>
      {/* Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-card border border-border">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 font-semibold whitespace-nowrap">
            <span
              className={cn(
                "w-2 h-2 rounded-full bg-emerald-500 shrink-0",
                autoRefresh && "animate-pulse motion-reduce:animate-none"
              )}
              aria-hidden="true"
            />
            <span>{autoRefresh ? "Tự động cập nhật 10s" : "Đã tạm dừng"}</span>
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-secondary text-muted-foreground border border-border font-mono tabular-nums whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{summary.server_time}</span>
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-mono font-medium whitespace-nowrap",
              isFileCache
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
            )}
            title={
              isFileCache
                ? "Cache đang chạy trên đĩa cục bộ Render (<2ms)"
                : "Khuyến nghị đặt CACHE_STORE=file trên Render để tải đề nhanh hơn"
            }
          >
            <Server className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Cache: {summary.cache_driver}</span>
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            aria-pressed={!autoRefresh}
            onClick={() => setAutoRefresh((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-background hover:bg-secondary text-xs font-medium text-foreground transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            {autoRefresh ? (
              <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{autoRefresh ? "Tạm dừng" : "Tiếp tục"}</span>
          </button>

          <button
            type="button"
            onClick={() => fetchLive(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors duration-200 cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCcw
              className={cn("w-3.5 h-3.5 shrink-0", refreshing && "animate-spin")}
              aria-hidden="true"
            />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 4 Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border space-y-2 transition-colors duration-200 hover:border-primary/30 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
            <span className="truncate">Đang online (5 phút)</span>
            <span
              className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-foreground leading-none">
            {summary.online_total}
          </p>
          <p className="text-[11px] text-muted-foreground tabular-nums truncate">
            {summary.online_users} thành viên · {summary.online_guests} khách ngoài
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border space-y-2 transition-colors duration-200 hover:border-primary/30 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
            <span className="truncate">Đang làm bài</span>
            <span
              className="w-8 h-8 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <BookOpen className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-primary leading-none">
            {summary.active_attempts_count}
          </p>
          <p className="text-[11px] text-muted-foreground truncate">
            Phiên thi trong 4 giờ gần nhất
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border space-y-2 transition-colors duration-200 hover:border-primary/30 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
            <span className="truncate">Lưu lượng (15p / 60p)</span>
            <span
              className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <ArrowDownToLine className="w-4 h-4" />
            </span>
          </div>
          <p className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-foreground leading-none">
            {summary.requests_last_15m}{" "}
            <span className="text-xs font-normal text-muted-foreground">req</span>
          </p>
          <p className="text-[11px] text-muted-foreground font-mono tabular-nums truncate">
            Băng thông 60p: {formatBytesKb(summary.bandwidth_last_60m_kb)}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border space-y-2 transition-colors duration-200 hover:border-primary/30 min-w-0">
          <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
            <span className="truncate">Lỗi HTTP (15 phút)</span>
            <span
              className={cn(
                "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
                summary.errors_last_15m > 0
                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                  : "bg-secondary text-muted-foreground border-border"
              )}
              aria-hidden="true"
            >
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <p
            className={cn(
              "text-2xl sm:text-3xl font-bold font-mono tabular-nums leading-none",
              summary.errors_last_15m > 0
                ? "text-rose-700 dark:text-rose-300"
                : "text-foreground"
            )}
          >
            {summary.errors_last_15m}
          </p>
          <p className="text-[11px] text-muted-foreground truncate">
            Mã 4xx / 5xx từ API backend
          </p>
        </div>
      </div>

      {/* Mini 15-min Traffic Bar Chart */}
      <section className="p-4 sm:p-5 rounded-2xl bg-card border border-border space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-7 h-7 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Activity className="w-3.5 h-3.5" />
            </span>
            <h2 className="text-sm font-bold text-foreground truncate">
              Lưu lượng request 15 phút gần nhất
            </h2>
          </div>
          <span className="text-[11px] text-muted-foreground font-mono tabular-nums whitespace-nowrap">
            Múi giờ VN (+07:00)
          </span>
        </div>
        <div
          className="grid [grid-template-columns:repeat(15,minmax(0,1fr))] gap-1.5 items-end h-24 pt-2"
          role="list"
          aria-label="Biểu đồ lưu lượng request theo từng phút"
        >
          {traffic_per_minute.map((m) => {
            const pct = Math.max(8, Math.round((m.requests / maxTrafficReq) * 100));
            return (
              <div
                key={m.minute}
                role="listitem"
                aria-label={`${m.minute}: ${m.requests} request, ${m.errors} lỗi`}
                className="flex flex-col items-center gap-1 h-full justify-end group"
              >
                <div
                  title={`${m.minute}: ${m.requests} req · ${m.errors} lỗi · ${m.bytes_kb} KB`}
                  style={{ height: `${m.requests === 0 ? 6 : pct}%` }}
                  className={cn(
                    "w-full rounded-t-md transition-colors duration-200",
                    m.errors > 0
                      ? "bg-rose-500/85 group-hover:bg-rose-500"
                      : m.requests > 0
                      ? "bg-primary/80 group-hover:bg-primary"
                      : "bg-muted"
                  )}
                />
                <span className="text-[9px] font-mono tabular-nums text-muted-foreground hidden sm:inline">
                  {m.minute.slice(3)}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Quiz Attempts */}
      <section className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-secondary/40 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-foreground truncate">
              Đang làm bài thi trực tiếp
            </h2>
          </div>
          <span className="text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
            {active_attempts.length} phiên
          </span>
        </div>
        {active_attempts.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Hiện chưa có ai đang mở bài làm dở.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-border bg-secondary/25 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <th className="px-4 py-2.5">Học viên</th>
                  <th className="px-4 py-2.5">Đề thi</th>
                  <th className="px-4 py-2.5">Chế độ</th>
                  <th className="px-4 py-2.5">Tiến độ</th>
                  <th className="px-4 py-2.5">Bắt đầu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {active_attempts.map((a) => (
                  <tr
                    key={a.id}
                    className="hover:bg-secondary/35 transition-colors duration-150"
                  >
                    <td className="px-4 py-2.5 min-w-0">
                      <p className="font-semibold text-foreground">{a.user_name}</p>
                      <p className="text-[11px] text-muted-foreground">{a.user_email}</p>
                    </td>
                    <td
                      className="px-4 py-2.5 font-medium text-foreground max-w-[260px] truncate"
                      title={a.quiz_title}
                    >
                      {a.quiz_title}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          "px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap",
                          a.mode === "practice"
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                            : "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25"
                        )}
                      >
                        {a.mode === "practice" ? "Ôn tập" : "Thi thử"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-foreground whitespace-nowrap">
                      {a.answered_count} / {a.total_questions} câu
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground font-mono tabular-nums text-xs whitespace-nowrap">
                      {a.started_at} ({a.elapsed_minutes}p)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 2-Column: Online Sessions + Top IPs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Online Sessions */}
        <section className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-border bg-secondary/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Users
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-sm font-bold text-foreground truncate">
                Người đang online (5 phút)
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
              {online_sessions.length}
            </span>
          </div>
          {online_sessions.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Chưa ghi nhận phiên truy cập mới trong 5 phút qua.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/25 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    <th className="px-3.5 py-2">Tài khoản</th>
                    <th className="px-3.5 py-2">IP &amp; Thiết bị</th>
                    <th className="px-3.5 py-2">Trang cuối</th>
                    <th className="px-3.5 py-2 text-right">Hoạt động</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {online_sessions.map((s, idx) => (
                    <tr
                      key={`${s.ip}-${s.user_id || idx}`}
                      className="hover:bg-secondary/35 transition-colors duration-150"
                    >
                      <td className="px-3.5 py-2.5">
                        <p className="font-semibold text-foreground">
                          {s.type === "user" ? s.name : "Khách ngoài"}
                        </p>
                        {s.email && (
                          <p className="text-[11px] text-muted-foreground truncate max-w-[160px]">
                            {s.email}
                          </p>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <p className="font-mono tabular-nums text-foreground">{s.ip}</p>
                        <p className="text-[11px] text-muted-foreground">{s.device}</p>
                      </td>
                      <td
                        className="px-3.5 py-2.5 font-mono text-[11px] text-muted-foreground max-w-[160px] truncate"
                        title={s.last_path}
                      >
                        {s.last_path}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                        {formatSecondsAgo(s.seconds_ago)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Top IPs */}
        <section className="bg-card border border-border rounded-2xl overflow-hidden flex flex-col min-w-0">
          <div className="px-4 py-3 border-b border-border bg-secondary/40 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Globe
                className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0"
                aria-hidden="true"
              />
              <h2 className="text-sm font-bold text-foreground truncate">
                Top địa chỉ IP truy cập
              </h2>
            </div>
            <span className="text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap shrink-0">
              80 req gần nhất
            </span>
          </div>
          {top_ips.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Chưa có dữ liệu IP truy cập.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border bg-secondary/25 text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    <th className="px-3.5 py-2">Địa chỉ IP</th>
                    <th className="px-3.5 py-2">Người dùng / Thiết bị</th>
                    <th className="px-3.5 py-2 text-right">Requests</th>
                    <th className="px-3.5 py-2 text-right">Lỗi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {top_ips.map((item) => (
                    <tr
                      key={item.ip}
                      className="hover:bg-secondary/35 transition-colors duration-150"
                    >
                      <td className="px-3.5 py-2.5 font-mono tabular-nums font-semibold text-foreground">
                        {item.ip}
                        <p className="text-[10px] font-normal text-muted-foreground">
                          {item.last_seen_at}
                        </p>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <p className="font-medium text-foreground">
                          {item.user_name || "Khách ngoài"}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{item.device}</p>
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-semibold text-foreground">
                        {item.requests}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">
                        <span
                          className={cn(
                            "px-1.5 py-0.5 rounded-md font-semibold",
                            item.errors > 0
                              ? "bg-rose-500/10 text-rose-700 dark:text-rose-300"
                              : "text-muted-foreground"
                          )}
                        >
                          {item.errors}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Recent Incoming Requests */}
      <section className="bg-card border border-border rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-border bg-secondary/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Activity className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-bold text-foreground truncate">
              Nhật ký request bên ngoài vào gần đây
            </h2>
          </div>
          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={logFilter}
              onChange={(e) => setLogFilter(e.target.value)}
              aria-label="Lọc nhật ký request theo IP, đường dẫn, tên hoặc mã trạng thái"
              placeholder="Lọc IP, đường dẫn, tên, 404..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-background border border-border text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
            />
          </div>
        </div>

        {filteredRequests.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            Không có log request phù hợp.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-card border-b border-border z-10">
                <tr className="text-left text-[11px] font-semibold text-muted-foreground uppercase tracking-wider bg-secondary/40">
                  <th className="px-3.5 py-2">Giờ</th>
                  <th className="px-3.5 py-2">Method &amp; Path</th>
                  <th className="px-3.5 py-2">Status</th>
                  <th className="px-3.5 py-2">IP</th>
                  <th className="px-3.5 py-2">Tài khoản</th>
                  <th className="px-3.5 py-2">Thiết bị / Nguồn</th>
                  <th className="px-3.5 py-2 text-right">Độ trễ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRequests.map((r, idx) => (
                  <tr
                    key={`${r.ts}-${r.ip}-${idx}`}
                    className="hover:bg-secondary/35 transition-colors duration-150"
                  >
                    <td className="px-3.5 py-2 font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                      {r.time}
                    </td>
                    <td className="px-3.5 py-2 font-mono">
                      <span className="font-semibold text-primary mr-1.5">{r.method}</span>
                      <span className="text-foreground break-all">{r.path}</span>
                    </td>
                    <td className="px-3.5 py-2 font-mono tabular-nums">
                      <span
                        className={cn(
                          "px-1.5 py-0.5 rounded-md font-semibold text-[11px] whitespace-nowrap",
                          r.status >= 500
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : r.status >= 400
                            ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                            : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        )}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 font-mono tabular-nums text-foreground whitespace-nowrap">
                      {r.ip}
                    </td>
                    <td className="px-3.5 py-2">
                      {r.user_name ? (
                        <div>
                          <p className="font-medium text-foreground">{r.user_name}</p>
                          <p className="text-[10px] text-muted-foreground">{r.user_email}</p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">Khách</span>
                      )}
                    </td>
                    <td
                      className="px-3.5 py-2 text-muted-foreground max-w-[200px] truncate"
                      title={r.origin || r.device}
                    >
                      <span>{r.device}</span>
                      {r.origin && (
                        <p className="text-[10px] font-mono truncate opacity-75">{r.origin}</p>
                      )}
                    </td>
                    <td className="px-3.5 py-2 text-right font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                      {r.duration_ms}ms
                      <span className="block text-[10px] opacity-75">
                        {(r.bytes / 1024).toFixed(1)}KB
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
