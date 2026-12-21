"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import api from "@/lib/axios";
import { useRouter } from "next/navigation";
import {
  History,
  CheckCircle2,
  XCircle,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  Search,
  RotateCcw,
  Trophy,
  Target,
  Clock,
  Award,
  BookOpen,
} from "lucide-react";
import { formatQuizDuration } from "@/lib/utils/time";
import { cn } from "@/lib/utils";

interface HistoryItem {
  id: number;
  attempt_id?: number;
  score: number;
  correct_answers: number;
  wrong_answers?: number;
  skipped_answers?: number;
  total_questions?: number;
  time_taken_seconds?: number;
  created_at: string;
  quiz?: {
    id?: number;
    title?: string;
    category?: {
      name?: string;
    } | null;
  } | null;
  attempt?: {
    quiz_id?: number;
    mode?: string;
  } | null;
}

export default function HistoryPage() {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "passed" | "failed">("all");
  const [sortBy, setSortBy] = useState<"newest" | "highest" | "lowest">("newest");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const router = useRouter();

  // 1. Khôi phục tức thì từ bộ nhớ đệm (0ms Perceived Load)
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("openquiz_cached_history");
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed.history) && parsed.history.length > 0) {
          setHistory(parsed.history);
          setTotalPages(parsed.totalPages || 1);
          setTotalCount(parsed.totalCount || parsed.history.length);
          setLoading(false);
        }
      }
    } catch {}
  }, []);

  const fetchHistory = useCallback(async () => {
    const isDefault = page === 1 && !search && statusFilter === "all";
    const hasCached =
      typeof window !== "undefined" && !!sessionStorage.getItem("openquiz_cached_history");
    if (!hasCached || !isDefault) {
      setLoading(true);
    }
    try {
      const params = new URLSearchParams({
        page: String(page),
        search: search,
        status: statusFilter,
        per_page: "12",
      });
      const { data } = await api.get(`/user/history?${params.toString()}`);
      if (data.success) {
        const historyItems = (data.data || []) as HistoryItem[];
        setHistory(historyItems);
        const lastPage = data.pagination?.last_page || 1;
        const total = data.pagination?.total || historyItems.length;
        setTotalPages(lastPage);
        setTotalCount(total);
        if (isDefault) {
          try {
            sessionStorage.setItem(
              "openquiz_cached_history",
              JSON.stringify({
                history: historyItems,
                totalPages: lastPage,
                totalCount: total,
              })
            );
          } catch {}
        }
      }
    } catch (error) {
      console.error("Lỗi tải lịch sử", error);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchHistory();
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, statusFilter]);

  useEffect(() => {
    fetchHistory();
  }, [page, fetchHistory]);

  const formatDate = (dateString: string) => {
    const d = new Date(dateString);
    return new Intl.DateTimeFormat("vi-VN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    }).format(d);
  };

  const getScoreColor = (score: number) => {
    if (score >= 90)
      return "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25";
    if (score >= 70) return "text-primary bg-primary/10 border-primary/25";
    if (score >= 50)
      return "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25";
    return "text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25";
  };

  // Client-side sort on current view
  const sortedHistory = useMemo(() => {
    const list = [...history];
    if (sortBy === "highest") {
      return list.sort((a, b) => (b.score || 0) - (a.score || 0));
    }
    if (sortBy === "lowest") {
      return list.sort((a, b) => (a.score || 0) - (b.score || 0));
    }
    return list;
  }, [history, sortBy]);

  const maxScore = useMemo(() => {
    if (history.length === 0) return 0;
    return Math.max(...history.map((h) => h.score || 0));
  }, [history]);

  const passCount = useMemo(() => {
    return history.filter((h) => (h.score || 0) >= 50).length;
  }, [history]);

  const passRate = useMemo(() => {
    if (history.length === 0) return 0;
    return Math.round((passCount / history.length) * 100);
  }, [history, passCount]);

  return (
    <div className="space-y-6 pb-12">
      {/* Header Area */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3.5 min-w-0">
          <span
            className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <History className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                Lịch sử làm bài
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-secondary text-muted-foreground border border-border tabular-nums whitespace-nowrap">
                {totalCount} lượt thi
              </span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Theo dõi chi tiết các lượt thi, điểm số và xem lại từng bài làm đã nộp.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => router.push("/dashboard/quizzes")}
          className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-4 py-2 rounded-xl font-semibold text-xs sm:text-sm transition-colors duration-200 shrink-0 self-start md:self-auto cursor-pointer whitespace-nowrap"
        >
          <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Làm đề thi mới</span>
        </button>
      </header>

      {/* Summary KPI Cards */}
      <section aria-label="Tổng quan lịch sử">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 rounded-2xl bg-card border border-border flex items-center gap-3.5 transition-colors duration-200 hover:border-primary/30 min-w-0">
            <span
              className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Award className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate">
                Tổng số lượt làm bài
              </p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-foreground mt-0.5">
                {totalCount} bài
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border flex items-center gap-3.5 transition-colors duration-200 hover:border-primary/30 min-w-0">
            <span
              className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Trophy className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate">Điểm cao nhất</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5">
                {maxScore > 0 ? `${maxScore}đ` : "—"}
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-card border border-border flex items-center gap-3.5 transition-colors duration-200 hover:border-primary/30 min-w-0">
            <span
              className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Target className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-muted-foreground truncate">Tỷ lệ đạt</p>
              <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-foreground mt-0.5">
                {history.length > 0 ? `${passRate}%` : "—"}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-sm">
          <Search
            className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Tìm theo tên đề thi"
            placeholder="Tìm theo tên đề thi..."
            className="w-full bg-card border border-border rounded-xl pl-10 pr-4 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap justify-between sm:justify-start">
          {/* Status Tabs */}
          <div
            role="group"
            aria-label="Lọc theo kết quả đạt hoặc chưa đạt"
            className="flex items-center gap-1 bg-secondary p-1 rounded-xl border border-border text-xs font-semibold overflow-x-auto max-w-full"
          >
            <button
              type="button"
              aria-pressed={statusFilter === "all"}
              onClick={() => setStatusFilter("all")}
              className={cn(
                "px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer",
                statusFilter === "all"
                  ? "bg-card text-foreground shadow-2xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              )}
            >
              Tất cả
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === "passed"}
              onClick={() => setStatusFilter("passed")}
              className={cn(
                "px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer",
                statusFilter === "passed"
                  ? "bg-card text-emerald-700 dark:text-emerald-300 shadow-2xs border border-emerald-500/30"
                  : "text-muted-foreground hover:text-emerald-700 dark:hover:text-emerald-300 border border-transparent"
              )}
            >
              Đạt (≥ 50)
            </button>
            <button
              type="button"
              aria-pressed={statusFilter === "failed"}
              onClick={() => setStatusFilter("failed")}
              className={cn(
                "px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer",
                statusFilter === "failed"
                  ? "bg-card text-rose-700 dark:text-rose-300 shadow-2xs border border-rose-500/30"
                  : "text-muted-foreground hover:text-rose-700 dark:hover:text-rose-300 border border-transparent"
              )}
            >
              Chưa đạt
            </button>
          </div>

          {/* Sort Selector */}
          <div className="relative">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "highest" | "lowest")}
              aria-label="Sắp xếp lịch sử làm bài"
              className="bg-card border border-border rounded-xl pl-3 pr-8 py-2 text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary cursor-pointer appearance-none"
            >
              <option value="newest">Mới nhất</option>
              <option value="highest">Điểm cao</option>
              <option value="lowest">Điểm thấp</option>
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-muted-foreground absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <section aria-label="Danh sách lượt làm bài" aria-busy={loading}>
        {loading ? (
          <div className="space-y-3">
            <div className="h-12 bg-muted/60 rounded-2xl animate-pulse border border-border" />
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-20 bg-card rounded-2xl animate-pulse border border-border"
              />
            ))}
          </div>
        ) : sortedHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center bg-card rounded-2xl border border-dashed border-border">
            <span
              className="w-14 h-14 bg-secondary border border-border rounded-2xl flex items-center justify-center mb-4"
              aria-hidden="true"
            >
              <History className="w-7 h-7 text-muted-foreground" />
            </span>
            <h2 className="text-lg font-bold text-foreground mb-2">
              Không tìm thấy lượt làm bài nào
            </h2>
            <p className="text-muted-foreground max-w-sm mb-6 text-sm leading-relaxed">
              {search || statusFilter !== "all"
                ? "Không có bài thi nào khớp với bộ lọc hiện tại. Hãy thử chọn điều kiện lọc khác."
                : "Bạn chưa hoàn thành bài thi nào. Hãy bắt đầu làm bài để ghi nhận lịch sử học tập!"}
            </p>
            <button
              type="button"
              onClick={() => router.push("/dashboard/quizzes")}
              className="inline-flex items-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors duration-200 cursor-pointer"
            >
              Khám phá đề thi ngay
            </button>
          </div>
        ) : (
          <div className="bg-card rounded-2xl border border-border overflow-hidden">
            {/* MOBILE CARDS VIEW (< md) */}
            <div className="md:hidden divide-y divide-border">
              {sortedHistory.map((h) => {
                const scoreColor = getScoreColor(h.score);
                const isPass = (h.score || 0) >= 50;
                const quizId = h.quiz?.id || h.attempt?.quiz_id;
                const totalQ =
                  h.total_questions ||
                  h.correct_answers + (h.wrong_answers || 0) + (h.skipped_answers || 0);
                const targetId = h.id || h.attempt_id;

                return (
                  <article key={h.id} className="p-4 space-y-3">
                    <button
                      type="button"
                      onClick={() => router.push(`/result/${targetId}`)}
                      className="w-full text-left space-y-3 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex-1 min-w-0">
                          <h2 className="font-semibold text-sm text-foreground line-clamp-2 leading-snug">
                            {h.quiz?.title || "Đề thi đã bị xóa"}
                          </h2>
                          {h.quiz?.category?.name && (
                            <span className="inline-block text-[11px] font-medium text-muted-foreground mt-0.5">
                              {h.quiz.category.name}
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            "px-2.5 py-1 rounded-lg border font-mono tabular-nums font-bold text-xs shrink-0 whitespace-nowrap",
                            scoreColor
                          )}
                        >
                          {h.score} điểm
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-0.5">
                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums font-medium text-foreground">
                            {isPass ? (
                              <CheckCircle2
                                className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <XCircle
                                className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              {h.correct_answers}/{totalQ}
                            </span>
                          </span>

                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>
                              {formatQuizDuration((h.time_taken_seconds || 0) * 1000, "text")}
                            </span>
                          </span>
                        </div>

                        <time className="text-[11px] font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                          {formatDate(h.created_at)}
                        </time>
                      </div>
                    </button>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/60">
                      {quizId && (
                        <button
                          type="button"
                          onClick={() => {
                            const mode = h.attempt?.mode || "practice";
                            const query = new URLSearchParams({
                              mode: mode,
                              unlimited: mode === "practice" ? "1" : "0",
                              fresh: "1",
                            }).toString();
                            router.push(`/play/${quizId}?${query}`);
                          }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-primary hover:bg-primary/10 inline-flex items-center gap-1 transition-colors duration-200 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Làm lại</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => router.push(`/result/${targetId}`)}
                        className="px-3 py-1.5 rounded-lg bg-secondary text-foreground text-xs font-semibold hover:bg-secondary/80 inline-flex items-center gap-1 transition-colors duration-200 cursor-pointer"
                      >
                        <span>Xem kết quả</span>
                        <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* DESKTOP TABLE VIEW (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead className="bg-secondary/45 text-muted-foreground font-semibold text-xs uppercase tracking-wider border-b border-border">
                  <tr>
                    <th className="px-5 py-3.5">Tên đề thi</th>
                    <th className="px-5 py-3.5">Thời gian nộp</th>
                    <th className="px-5 py-3.5">Điểm số</th>
                    <th className="px-5 py-3.5">Số câu đúng</th>
                    <th className="px-5 py-3.5">Thời lượng</th>
                    <th className="px-5 py-3.5 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {sortedHistory.map((h) => {
                    const scoreColor = getScoreColor(h.score);
                    const isPass = (h.score || 0) >= 50;
                    const quizId = h.quiz?.id || h.attempt?.quiz_id;
                    const totalQ =
                      h.total_questions ||
                      h.correct_answers + (h.wrong_answers || 0) + (h.skipped_answers || 0);
                    const targetId = h.id || h.attempt_id;

                    return (
                      <tr
                        key={h.id}
                        onClick={() => router.push(`/result/${targetId}`)}
                        className="hover:bg-secondary/35 transition-colors duration-150 group cursor-pointer"
                      >
                        <td className="px-5 py-4">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              router.push(`/result/${targetId}`);
                            }}
                            className="text-left max-w-[280px] block cursor-pointer"
                            title={h.quiz?.title}
                          >
                            <span className="block font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                              {h.quiz?.title || "Đề thi đã bị xóa"}
                            </span>
                            {h.quiz?.category?.name && (
                              <span className="text-xs text-muted-foreground mt-0.5 block truncate">
                                {h.quiz.category.name}
                              </span>
                            )}
                          </button>
                        </td>
                        <td className="px-5 py-4 text-muted-foreground font-mono tabular-nums text-xs whitespace-nowrap">
                          {formatDate(h.created_at)}
                        </td>
                        <td className="px-5 py-4">
                          <span
                            className={cn(
                              "px-2.5 py-1 rounded-lg border font-mono tabular-nums font-bold text-xs whitespace-nowrap",
                              scoreColor
                            )}
                          >
                            {h.score} điểm
                          </span>
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2 font-mono tabular-nums">
                            {isPass ? (
                              <CheckCircle2
                                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <XCircle
                                className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            <span className="text-foreground font-medium text-xs whitespace-nowrap">
                              {h.correct_answers}{" "}
                              <span className="text-muted-foreground">/ {totalQ}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-5 py-4 text-muted-foreground font-mono tabular-nums text-xs whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {formatQuizDuration((h.time_taken_seconds || 0) * 1000, "text")}
                            </span>
                          </span>
                        </td>
                        <td
                          className="px-5 py-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            {quizId && (
                              <button
                                type="button"
                                onClick={() => {
                                  const mode = h.attempt?.mode || "practice";
                                  const query = new URLSearchParams({
                                    mode: mode,
                                    unlimited: mode === "practice" ? "1" : "0",
                                    fresh: "1",
                                  }).toString();
                                  router.push(`/play/${quizId}?${query}`);
                                }}
                                title={
                                  h.attempt?.mode === "practice"
                                    ? "Ôn tập lại đề thi này"
                                    : "Thi lại đề thi này"
                                }
                                aria-label={
                                  h.attempt?.mode === "practice"
                                    ? "Ôn tập lại đề thi này"
                                    : "Thi lại đề thi này"
                                }
                                className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors duration-200 cursor-pointer"
                              >
                                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => router.push(`/result/${targetId}`)}
                              title="Xem chi tiết kết quả"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/80 text-foreground font-semibold text-xs transition-colors duration-200 cursor-pointer whitespace-nowrap"
                            >
                              <span>Xem</span>
                              <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-border flex flex-wrap items-center justify-between gap-2 bg-secondary/25">
                <p className="text-xs font-mono tabular-nums text-muted-foreground">
                  Trang <span className="font-semibold text-foreground">{page}</span> / {totalPages}{" "}
                  ({totalCount} lượt thi)
                </p>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1 || loading}
                    className="px-3 py-1.5 inline-flex items-center gap-1 rounded-xl border border-border bg-card text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 text-xs font-semibold cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages || loading}
                    className="px-3 py-1.5 inline-flex items-center gap-1 rounded-xl border border-border bg-card text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 text-xs font-semibold cursor-pointer"
                  >
                    <span>Sau</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
