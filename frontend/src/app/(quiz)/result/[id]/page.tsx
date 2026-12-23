"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import api from "@/lib/axios";
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Home,
  RefreshCcw,
  Eye,
  Printer,
  Share2,
  Check,
  Settings,
  Bookmark,
  Trophy,
  Award,
  Sparkles,
  X,
  Maximize2,
  TrendingUp,
  ArrowLeft,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FormattedText, cleanOptionPrefix } from "@/components/quiz/FormattedText";
import { QuizSettingsModal, QuizConfig } from "@/components/quiz/QuizSettingsModal";
import { useAuthStore } from "@/store/authStore";

interface ResultOption {
  id: number;
  option_text: string;
  is_correct?: boolean | number;
}

interface ResultQuestion {
  id: number;
  question_text: string;
  question_image?: string | null;
  image?: string | null;
  options?: ResultOption[];
  selected_option_id?: number | null;
  is_correct?: boolean;
  is_answered?: boolean;
  points?: number;
  explanation?: string | null;
}

interface QuizResultData {
  id?: number;
  attempt_id?: number;
  quiz_id?: number;
  score: number;
  accuracy: number;
  correct_answers: number;
  wrong_answers: number;
  skipped_answers: number;
  total_questions?: number;
  time_taken_seconds: number;
  created_at: string;
  questions_detail?: ResultQuestion[];
  attempt?: {
    id?: number;
    quiz_id?: number;
    mode?: string;
    quiz?: {
      id?: number;
      title?: string;
      passing_score?: number;
      total_questions?: number;
      questions_count?: number;
      category?: {
        name?: string;
      } | null;
    } | null;
  } | null;
}

function getScoreTone(score: number): {
  text: string;
  badge: string;
  bar: string;
  ring: string;
} {
  if (score >= 80) {
    return {
      text: "text-emerald-700 dark:text-emerald-300",
      badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
      bar: "bg-emerald-500",
      ring: "border-emerald-500/60 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    };
  }
  if (score >= 50) {
    return {
      text: "text-blue-700 dark:text-blue-300",
      badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25",
      bar: "bg-primary",
      ring: "border-primary/60 bg-primary/10 text-primary",
    };
  }
  return {
    text: "text-rose-700 dark:text-rose-300",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
    bar: "bg-rose-500",
    ring: "border-rose-500/60 bg-rose-500/10 text-rose-700 dark:text-rose-300",
  };
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}p ${String(s).padStart(2, "0")}s`;
}

function formatTimeLong(seconds: number): string {
  const safe = Math.max(0, Number(seconds) || 0);
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m} phút ${s} giây`;
}

export default function QuizResultPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuthStore();
  const [result, setResult] = useState<QuizResultData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"all" | "wrong" | "correct">("all");
  const [copied, setCopied] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showScorecardModal, setShowScorecardModal] = useState(false);
  const [bookmarkedIds, setBookmarkedIds] = useState<number[]>([]);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  useEffect(() => {
    const fetchBookmarkIds = async () => {
      try {
        const res = await api.get("/bookmarks/ids");
        if (res.data?.success) {
          setBookmarkedIds(res.data.bookmarked_ids || []);
        }
      } catch {
        // ignore
      }
    };
    fetchBookmarkIds();
  }, []);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomedImage) setZoomedImage(null);
        else if (showScorecardModal) setShowScorecardModal(false);
      }
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [zoomedImage, showScorecardModal]);

  const handleToggleBookmark = async (questionId: number) => {
    try {
      const res = await api.post("/bookmarks/toggle", { question_id: questionId });
      if (res.data?.success) {
        if (res.data.is_bookmarked) {
          setBookmarkedIds((prev) => [...prev, questionId]);
        } else {
          setBookmarkedIds((prev) => prev.filter((qId) => qId !== questionId));
        }
      }
    } catch (err) {
      console.error("Lỗi lưu bookmark", err);
    }
  };

  const handleStartWithConfig = (config: QuizConfig) => {
    const quizId = result?.attempt?.quiz_id || result?.quiz_id;
    if (!quizId) return;
    const query = new URLSearchParams({
      mode: config.examMode,
      shuffleQ: config.shuffleQuestions ? "1" : "0",
      shuffleO: config.shuffleOptions ? "1" : "0",
      delay: config.autoNextDelay,
      unlimited: config.unlimitedTime ? "1" : "0",
      fresh: "1",
      limit: config.questionLimit ? String(config.questionLimit) : "0",
      theme: config.theme || "modern",
    }).toString();
    setShowSettingsModal(false);
    router.push(`/play/${quizId}?${query}`);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleCopyLink = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      alert("Liên kết: " + url);
    }
  };

  const handleShare = () => {
    setShowScorecardModal(true);
  };

  useEffect(() => {
    const fetchResult = async () => {
      try {
        const { data } = await api.get(`/results/${id}`);
        if (data.success) {
          setResult(data.data as QuizResultData);
        } else {
          setError(data.message || "Không thể tải kết quả bài thi.");
        }
      } catch (err: unknown) {
        console.error("Lỗi lấy kết quả", err);
        const message =
          typeof err === "object" &&
          err !== null &&
          "response" in err &&
          typeof (err as { response?: { data?: { message?: string } } }).response?.data?.message ===
            "string"
            ? (err as { response?: { data?: { message?: string } } }).response!.data!.message!
            : "Không tìm thấy kết quả hoặc bài thi chưa kết thúc.";
        setError(message);
      } finally {
        setLoading(false);
      }
    };
    fetchResult();
  }, [id]);

  const questionsDetail = useMemo<ResultQuestion[]>(
    () => result?.questions_detail || [],
    [result?.questions_detail]
  );

  const wrongCount = useMemo(
    () => questionsDetail.filter((q) => !q.is_correct).length,
    [questionsDetail]
  );
  const correctCount = useMemo(
    () => questionsDetail.filter((q) => q.is_correct).length,
    [questionsDetail]
  );

  const filteredQuestions = useMemo(
    () =>
      questionsDetail.filter((q) => {
        if (filterMode === "wrong") return !q.is_correct;
        if (filterMode === "correct") return q.is_correct;
        return true;
      }),
    [questionsDetail, filterMode]
  );

  if (loading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center bg-background px-4"
        aria-busy="true"
        role="status"
      >
        <div className="w-10 h-10 border-[3px] border-border border-t-primary rounded-full animate-spin mb-3" />
        <p className="text-muted-foreground font-medium text-sm">Đang tải kết quả bài thi...</p>
      </div>
    );
  }

  if (error || !result) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-center">
        <div className="w-full max-w-md rounded-2xl bg-card border border-border p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 flex items-center justify-center mx-auto">
            <AlertCircle className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Không thể tải kết quả</h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {error || "Không tìm thấy dữ liệu kết quả thi cho lượt làm này."}
          </p>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="inline-flex items-center justify-center gap-2 h-10 px-5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Về trang tổng quan</span>
          </button>
        </div>
      </div>
    );
  }

  const passingScore = result.attempt?.quiz?.passing_score || 50;
  const isPass = result.score >= passingScore;
  const quizTitle = result.attempt?.quiz?.title || "Đề thi";
  const categoryName = result.attempt?.quiz?.category?.name;
  const clampedAccuracy = Math.min(100, Math.max(0, Number(result.accuracy) || 0));
  const tone = getScoreTone(result.score);

  const completedDate = new Date(result.created_at);
  const completedTimeStr = completedDate.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const completedDateStr = completedDate.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

  const scorecardTotal =
    result.total_questions ||
    result.correct_answers + result.wrong_answers + result.skipped_answers ||
    1;
  const scorecardAccuracy = Math.round((result.correct_answers / scorecardTotal) * 100);

  return (
    <div className="min-h-screen bg-background py-6 sm:py-10 px-4 text-foreground">
      <div className="max-w-4xl mx-auto space-y-5 sm:space-y-6">
        {/* Printable Official Header (only visible when printing) */}
        <div className="hidden print:block text-center border-b border-border pb-4 mb-6">
          <p className="text-2xl font-bold uppercase tracking-wider text-foreground">
            OpenQuiz — Báo Cáo Kết Quả Bài Thi
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            Hệ thống khảo sát & Đánh giá năng lực học tập trực tuyến (Phi thương mại)
          </p>
        </div>

        {/* 1. Command Header */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => router.push("/dashboard")}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer print:hidden whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Tổng quan</span>
              </button>
              <span className="text-border print:hidden" aria-hidden="true">
                •
              </span>
              {categoryName && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
                  {categoryName}
                </span>
              )}
              <span className="text-xs text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                {completedTimeStr} • {completedDateStr}
              </span>
            </div>
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground break-words">
              {quizTitle}
            </h1>
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border self-start whitespace-nowrap shrink-0",
              isPass
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25"
            )}
          >
            {isPass ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{isPass ? "Đạt yêu cầu" : "Chưa đạt"}</span>
          </span>
        </header>

        {/* 2. Asymmetric Bento Summary Row (7 + 5) */}
        <section aria-label="Tổng quan kết quả" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Score Card */}
          <div className="lg:col-span-7 rounded-2xl bg-card border border-border p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="flex items-start gap-4 min-w-0">
              <div
                className={cn(
                  "w-12 h-12 rounded-xl border flex items-center justify-center shrink-0",
                  isPass
                    ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
                )}
                aria-hidden="true"
              >
                {isPass ? (
                  <Trophy className="w-6 h-6" />
                ) : (
                  <AlertCircle className="w-6 h-6" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                  {isPass
                    ? "Chúc mừng bạn đã hoàn thành tốt!"
                    : "Rất tiếc, bạn chưa đạt điểm qua môn"}
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed">
                  {isPass
                    ? "Bạn đã nắm vững kiến thức đề thi. Hãy tiếp tục duy trì phong độ ổn định!"
                    : "Đừng nản lòng! Hãy xem lại các câu sai bên dưới để củng cố kiến thức nhé."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-4 pt-3 border-t border-border/70">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1">
                  Điểm số tổng kết
                </p>
                <div className="flex items-baseline gap-1.5">
                  <span
                    className={cn(
                      "text-5xl sm:text-[54px] font-bold font-mono tabular-nums tracking-tight leading-none",
                      isPass
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-700 dark:text-rose-300"
                    )}
                  >
                    {result.score}
                  </span>
                  <span className="text-xl font-mono font-semibold text-muted-foreground tabular-nums">
                    /100
                  </span>
                </div>
              </div>

              <div className="w-full sm:w-56 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Độ chính xác</span>
                  <span className="font-mono font-bold tabular-nums text-foreground">
                    {clampedAccuracy}%
                  </span>
                </div>
                <div
                  className="progress-bar h-2"
                  role="progressbar"
                  aria-label="Độ chính xác"
                  aria-valuenow={clampedAccuracy}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className={cn(
                      "h-full rounded-full origin-left transition-transform duration-300",
                      tone.bar
                    )}
                    style={{ transform: `scaleX(${clampedAccuracy / 100})` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  Mức đạt: {passingScore}/100 điểm
                </p>
              </div>
            </div>
          </div>

          {/* 2x2 KPI Grid */}
          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            {[
              {
                label: "Câu đúng",
                value: String(result.correct_answers),
                caption: "Trả lời chính xác",
                icon: CheckCircle2,
                iconClass:
                  "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                valueClass: "text-emerald-700 dark:text-emerald-300",
              },
              {
                label: "Câu sai",
                value: String(result.wrong_answers),
                caption: "Cần ôn lại",
                icon: XCircle,
                iconClass: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
                valueClass: "text-rose-700 dark:text-rose-300",
              },
              {
                label: "Bỏ qua",
                value: String(result.skipped_answers),
                caption: "Chưa chọn đáp án",
                icon: AlertCircle,
                iconClass: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
                valueClass: "text-amber-700 dark:text-amber-300",
              },
              {
                label: "Thời gian",
                value: formatTime(result.time_taken_seconds),
                caption: formatTimeLong(result.time_taken_seconds),
                icon: Clock,
                iconClass: "bg-primary/10 text-primary border-primary/20",
                valueClass: "text-foreground",
              },
            ].map(({ label, value, caption, icon: Icon, iconClass, valueClass }) => (
              <div
                key={label}
                className="rounded-2xl bg-card border border-border p-4 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground truncate">
                    {label}
                  </span>
                  <span
                    className={cn(
                      "w-8 h-8 rounded-lg border flex items-center justify-center shrink-0",
                      iconClass
                    )}
                    aria-hidden="true"
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                </div>
                <div className="min-w-0">
                  <p
                    className={cn(
                      "text-xl sm:text-2xl font-bold font-mono tabular-nums leading-none truncate",
                      valueClass
                    )}
                  >
                    {value}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1.5 truncate">{caption}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Action Bar */}
        <section
          aria-label="Hành động sau bài thi"
          className="flex flex-wrap items-center justify-center gap-2 print:hidden"
        >
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-4 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-muted-foreground shrink-0" aria-hidden="true" />
            <span>Về trang chủ</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const quizId = result?.attempt?.quiz_id || result?.quiz_id || id;
              const mode = result?.attempt?.mode || "practice";
              const query = new URLSearchParams({
                mode: mode,
                unlimited: mode === "practice" ? "1" : "0",
                fresh: "1",
              }).toString();
              router.push(`/play/${quizId}?${query}`);
            }}
            className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-4 sm:px-5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            <RefreshCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
            <span>
              {result?.attempt?.mode === "practice" ? "Ôn tập lại từ đầu" : "Thi lại từ đầu"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowSettingsModal(true)}
            title="Đổi chế độ làm bài (Ôn thi / Thi thử, xáo trộn câu hỏi...)"
            className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-4 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" aria-hidden="true" />
            <span>Chế độ khác</span>
          </button>

          {result.wrong_answers > 0 && (
            <button
              type="button"
              onClick={() => {
                const quizId =
                  result.attempt?.quiz_id ||
                  result.quiz_id ||
                  (result.attempt && result.attempt.quiz ? result.attempt.quiz.id : null);
                const attemptId = result.attempt_id || result.attempt?.id || id;
                if (quizId) {
                  router.push(`/play/${quizId}?retry_attempt=${attemptId}`);
                } else {
                  router.push(`/play/${id}?retry_attempt=${attemptId}`);
                }
              }}
              className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-4 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer whitespace-nowrap font-mono tabular-nums"
            >
              <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
              <span className="font-sans">Làm lại {result.wrong_answers} câu sai</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrint}
            title="In hoặc lưu kết quả bài thi dưới dạng tệp PDF"
            className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-4 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" aria-hidden="true" />
            <span>In / PDF</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            title="Chia sẻ kết quả bài thi"
            className="inline-flex items-center gap-1.5 h-9 sm:h-10 px-4 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                <span className="text-emerald-700 dark:text-emerald-300">Đã copy link!</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary shrink-0" aria-hidden="true" />
                <span>Chia sẻ</span>
              </>
            )}
          </button>
        </section>

        {/* 4. Review Breakdown Section */}
        {questionsDetail.length > 0 && (
          <section aria-label="Chi tiết câu hỏi và lời giải" className="space-y-4 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-card border border-border">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0"
                  aria-hidden="true"
                >
                  <Eye className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-foreground truncate">
                    Chi tiết câu hỏi & Lời giải
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Xem lại từng câu hỏi, lựa chọn của bạn và đáp án chính xác
                  </p>
                </div>
              </div>

              {/* Filter Group */}
              <div
                className="inline-flex items-center gap-1 bg-secondary border border-border/70 p-1 rounded-xl self-start sm:self-auto text-xs font-semibold print:hidden max-w-full overflow-x-auto"
                role="group"
                aria-label="Lọc danh sách câu hỏi"
              >
                <button
                  type="button"
                  aria-pressed={filterMode === "all"}
                  onClick={() => setFilterMode("all")}
                  className={cn(
                    "px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer tabular-nums",
                    filterMode === "all"
                      ? "bg-card text-foreground border border-border/70 shadow-2xs"
                      : "text-muted-foreground hover:text-foreground border border-transparent"
                  )}
                >
                  Tất cả ({questionsDetail.length})
                </button>
                <button
                  type="button"
                  aria-pressed={filterMode === "wrong"}
                  onClick={() => setFilterMode("wrong")}
                  className={cn(
                    "px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer tabular-nums",
                    filterMode === "wrong"
                      ? "bg-card text-rose-700 dark:text-rose-300 border border-rose-500/30 shadow-2xs"
                      : "text-muted-foreground hover:text-rose-700 dark:hover:text-rose-300 border border-transparent"
                  )}
                >
                  Câu sai ({wrongCount})
                </button>
                <button
                  type="button"
                  aria-pressed={filterMode === "correct"}
                  onClick={() => setFilterMode("correct")}
                  className={cn(
                    "px-2.5 sm:px-3 py-1.5 rounded-lg transition-colors duration-200 whitespace-nowrap cursor-pointer tabular-nums",
                    filterMode === "correct"
                      ? "bg-card text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 shadow-2xs"
                      : "text-muted-foreground hover:text-emerald-700 dark:hover:text-emerald-300 border border-transparent"
                  )}
                >
                  Câu đúng ({correctCount})
                </button>
              </div>
            </div>

            {filteredQuestions.length === 0 ? (
              <div className="p-8 text-center bg-card border border-border rounded-2xl">
                <p className="text-sm font-medium text-muted-foreground">
                  {filterMode === "wrong"
                    ? "Tuyệt vời! Bạn không làm sai câu nào trong bài thi này."
                    : filterMode === "correct"
                    ? "Chưa có câu trả lời chính xác nào."
                    : "Không có câu hỏi nào để hiển thị."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredQuestions.map((q, idx) => {
                  const letters = ["A", "B", "C", "D", "E", "F"];
                  const imgSrc = q.question_image || q.image || null;
                  const isBookmarked = bookmarkedIds.includes(q.id);

                  return (
                    <article
                      key={q.id || idx}
                      className={cn(
                        "p-5 sm:p-6 rounded-2xl bg-card border transition-colors duration-200",
                        q.is_correct
                          ? "border-emerald-500/25"
                          : !q.is_answered
                          ? "border-amber-500/25"
                          : "border-rose-500/25"
                      )}
                    >
                      {/* Question Header */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-4">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <h3 className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground tabular-nums">
                            Câu {idx + 1}
                          </h3>
                          {q.is_correct ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Đúng</span>
                            </span>
                          ) : !q.is_answered ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Bỏ qua</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/25 whitespace-nowrap">
                              <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Sai</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            aria-pressed={isBookmarked}
                            onClick={() => handleToggleBookmark(q.id)}
                            className={cn(
                              "inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors duration-200 cursor-pointer whitespace-nowrap print:hidden",
                              isBookmarked
                                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/35"
                                : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                            )}
                            title={
                              isBookmarked
                                ? "Đã lưu vào Sổ tay câu khó"
                                : "Lưu vào Sổ tay câu khó"
                            }
                          >
                            <Bookmark
                              className={cn(
                                "w-3.5 h-3.5 shrink-0",
                                isBookmarked && "fill-amber-500 text-amber-500"
                              )}
                              aria-hidden="true"
                            />
                            <span>{isBookmarked ? "Đã lưu" : "Lưu câu khó"}</span>
                          </button>
                          <span className="text-xs font-mono tabular-nums text-muted-foreground bg-secondary px-2 py-1 rounded-md border border-border/70 whitespace-nowrap">
                            {q.points || 1} Điểm
                          </span>
                        </div>
                      </div>

                      {/* Question text */}
                      <div className="text-[15px] sm:text-base font-semibold text-foreground mb-4 leading-relaxed break-words">
                        <FormattedText text={q.question_text} />
                      </div>

                      {/* Question image */}
                      {Boolean(imgSrc) && (
                        <div className="mb-4 flex justify-center">
                          <button
                            type="button"
                            onClick={() => setZoomedImage(imgSrc)}
                            aria-label={`Phóng to hình ảnh minh họa câu ${idx + 1}`}
                            className="group max-w-full sm:max-w-md rounded-xl overflow-hidden border border-border bg-secondary/30 p-2 transition-colors duration-200 hover:border-primary/50 cursor-zoom-in text-center"
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={imgSrc!}
                              alt={`Hình ảnh minh họa câu ${idx + 1}`}
                              className="max-h-64 sm:max-h-72 min-h-[120px] w-auto rounded-lg object-contain mx-auto"
                            />
                            <span className="text-xs text-muted-foreground mt-2 flex items-center justify-center gap-1.5 group-hover:text-primary transition-colors duration-200">
                              <Maximize2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                              <span>Bấm vào hình để phóng to chi tiết</span>
                            </span>
                          </button>
                        </div>
                      )}

                      {/* Options */}
                      <div className="space-y-2.5">
                        {q.options?.map((opt, optIdx) => {
                          const isSelected = q.selected_option_id === opt.id;
                          const isOptCorrect = Boolean(opt.is_correct);

                          let optClass = "border-border bg-secondary/35 text-muted-foreground";
                          let badgeClass = "bg-secondary text-muted-foreground border border-border";

                          if (isOptCorrect) {
                            optClass =
                              "border-emerald-500/45 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200 font-medium";
                            badgeClass = "bg-emerald-600 text-white border border-emerald-600 font-semibold";
                          } else if (isSelected && !isOptCorrect) {
                            optClass =
                              "border-rose-500/45 bg-rose-500/10 text-rose-900 dark:text-rose-200 font-medium";
                            badgeClass = "bg-rose-600 text-white border border-rose-600 font-semibold";
                          }

                          return (
                            <div
                              key={opt.id || optIdx}
                              className={cn(
                                "flex flex-col sm:flex-row sm:items-center justify-between p-3.5 rounded-xl border text-sm transition-colors duration-200 gap-2 sm:gap-3",
                                optClass
                              )}
                            >
                              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                <span
                                  className={cn(
                                    "w-7 h-7 rounded-lg flex items-center justify-center font-mono text-xs shrink-0",
                                    badgeClass
                                  )}
                                >
                                  {letters[optIdx] || optIdx + 1}
                                </span>
                                <span className="break-words min-w-0 flex-1 leading-relaxed">
                                  <FormattedText text={cleanOptionPrefix(opt.option_text)} />
                                </span>
                              </div>
                              {(isOptCorrect || (isSelected && !isOptCorrect)) && (
                                <div className="shrink-0 pl-10 sm:pl-2">
                                  {isOptCorrect && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>Đáp án đúng</span>
                                    </span>
                                  )}
                                  {isSelected && !isOptCorrect && (
                                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                                      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                      <span>Bạn đã chọn</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Explanation */}
                      {q.explanation && (
                        <div className="mt-4 p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs sm:text-sm text-foreground leading-relaxed">
                          <span className="font-semibold text-primary block mb-1">Giải thích:</span>
                          <FormattedText text={q.explanation} />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {showSettingsModal && (
        <QuizSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          onConfirm={handleStartWithConfig}
          quizId={result?.attempt?.quiz?.id || result?.quiz_id}
          quizTitle={result?.attempt?.quiz?.title}
          totalQuestions={
            result?.attempt?.quiz?.total_questions || result?.attempt?.quiz?.questions_count
          }
        />
      )}

      {/* Shareable Scorecard Modal */}
      {showScorecardModal && result && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="scorecard-modal-title"
        >
          <div className="fixed inset-0" onClick={() => setShowScorecardModal(false)} />
          <div className="relative w-full max-w-lg bg-card border border-border rounded-2xl p-6 sm:p-7 shadow-xl z-10 space-y-5 animate-scale-in motion-reduce:animate-none">
            <button
              type="button"
              onClick={() => setShowScorecardModal(false)}
              aria-label="Đóng chứng nhận kết quả"
              className="absolute top-4 right-4 p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>

            <div className="p-5 sm:p-6 rounded-2xl bg-background border border-border text-center space-y-4">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-[11px] font-mono font-semibold uppercase tracking-wider text-primary whitespace-nowrap">
                <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Chứng nhận kết quả ôn thi</span>
              </div>

              <div>
                <p className="text-[11px] text-muted-foreground font-mono uppercase tracking-wider">
                  Học viên
                </p>
                <h2 id="scorecard-modal-title" className="text-xl font-bold text-foreground mt-0.5">
                  {user?.name || "Học viên OpenQuiz"}
                </h2>
              </div>

              <div>
                <span className="text-xs text-muted-foreground block mb-1.5">Môn thi / Bộ đề</span>
                <p className="text-sm font-semibold text-primary px-3 py-1.5 rounded-xl bg-primary/5 border border-primary/15 inline-block max-w-full truncate">
                  {result.attempt?.quiz?.title || "Bài thi trắc nghiệm"}
                </p>
              </div>

              <div className="flex flex-col items-center justify-center py-2">
                <div
                  className={cn(
                    "w-28 h-28 rounded-full border-4 flex flex-col items-center justify-center",
                    tone.ring
                  )}
                >
                  <span className="text-3xl font-bold font-mono tabular-nums tracking-tight leading-none">
                    {result.score}
                  </span>
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-wider mt-1 opacity-85">
                    Điểm số
                  </span>
                </div>

                <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  {result.score >= 90 ? (
                    <>
                      <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <span>Xuất sắc - Sẵn sàng cho kỳ thi chính thức</span>
                    </>
                  ) : result.score >= 70 ? (
                    <>
                      <Award className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span>Khá giỏi - Nắm vững kiến thức trọng tâm</span>
                    </>
                  ) : result.score >= 50 ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                      <span>Đạt yêu cầu - Rèn luyện thêm để bứt phá</span>
                    </>
                  ) : (
                    <>
                      <TrendingUp className="w-4 h-4 text-rose-700 dark:text-rose-300 shrink-0" aria-hidden="true" />
                      <span>Cần cố gắng - Hãy xem lại các câu sai</span>
                    </>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border/70 text-xs">
                <div className="p-2.5 rounded-xl bg-card border border-border/70">
                  <span className="text-muted-foreground block text-[10px] font-mono uppercase">
                    Chính xác
                  </span>
                  <strong className="text-foreground text-sm font-mono font-bold tabular-nums">
                    {scorecardAccuracy}%
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-card border border-border/70">
                  <span className="text-muted-foreground block text-[10px] font-mono uppercase">
                    Số câu đúng
                  </span>
                  <strong className="text-emerald-700 dark:text-emerald-300 text-sm font-mono font-bold tabular-nums">
                    {result.correct_answers}/{scorecardTotal}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-card border border-border/70">
                  <span className="text-muted-foreground block text-[10px] font-mono uppercase">
                    Thời gian
                  </span>
                  <strong className="text-foreground text-sm font-mono font-bold tabular-nums">
                    {formatTime(result.time_taken_seconds)}
                  </strong>
                </div>
              </div>

              <p className="text-[10px] font-mono text-muted-foreground tracking-wider uppercase pt-1">
                Xác thực bởi OpenQuiz Platform • {new Date().toLocaleDateString("vi-VN")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyLink}
                className="flex-1 min-w-[160px] h-10 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Đã sao chép liên kết!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Sao chép link chia sẻ</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="h-10 px-4 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>In thẻ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox Modal */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Phóng to hình ảnh minh họa câu hỏi"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="relative max-w-5xl max-h-[90vh] bg-card rounded-2xl border border-border overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-secondary/50">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Maximize2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>Hình ảnh minh họa câu hỏi</span>
              </span>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                aria-label="Đóng hình ảnh phóng to"
                className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer"
                title="Đóng (Esc)"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-3 sm:p-4 overflow-auto flex items-center justify-center bg-black/30 max-h-[82vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomedImage}
                alt="Phóng to hình ảnh câu hỏi"
                className="max-w-full max-h-[78vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
