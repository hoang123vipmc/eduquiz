"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import api from "@/lib/axios";
import { useRouter } from "next/navigation";
import {
  Play,
  BookOpen,
  Target,
  Clock,
  Flame,
  ChevronRight,
  Sparkles,
  FileQuestion,
  CheckCircle2,
  Check,
  Calendar,
  ArrowRight,
  MapPin,
  GraduationCap,
  Award,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatQuizUploadDate } from "@/lib/utils/time";
import { QuizSettingsModal, QuizConfig } from "@/components/quiz/QuizSettingsModal";
import {
  rankQuizzesBySchedule,
  RecommendedQuiz,
  ScheduleItem,
} from "@/lib/quizRecommendations";

interface DashboardStats {
  total_quizzes: number;
  accuracy: number;
  total_time_seconds: number;
  streak_days: number;
  active_dates: string[];
}

interface HistoryAttempt {
  id: number;
  attempt_id?: number;
  score: number;
  correct_answers: number;
  wrong_answers?: number;
  skipped_answers?: number;
  total_questions?: number;
  created_at: string;
  quiz?: {
    id?: number;
    title?: string;
    total_questions?: number;
  } | null;
}

interface NextExamInfo extends ScheduleItem {
  testScore?: number | null;
  studentName?: string;
  source?: string;
  total: number;
}

interface ApiScheduleItem extends ScheduleItem {
  testScore?: number | null;
}

const DEFAULT_STATS: DashboardStats = {
  total_quizzes: 0,
  accuracy: 0,
  total_time_seconds: 0,
  streak_days: 0,
  active_dates: [],
};

const WEEK_DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

function getQuizThumbnail(
  title: string,
  categoryName?: string,
  coverImage?: string | null
): string {
  if (coverImage) return coverImage;
  const text = `${title} ${categoryName || ""}`.toLowerCase();
  if (
    text.includes("java") ||
    text.includes("code") ||
    text.includes("mã nguồn") ||
    text.includes("lập trình") ||
    text.includes("python") ||
    text.includes("web")
  ) {
    return "/images/cover-code.jpg";
  }
  if (
    text.includes("mạng") ||
    text.includes("qtm") ||
    text.includes("đtdm") ||
    text.includes("cloud") ||
    text.includes("hệ thống")
  ) {
    return "/images/cover-network.jpg";
  }
  return "/images/cover-exam.jpg";
}

function getGreeting(name?: string | null): string {
  const hour = new Date().getHours();
  const prefix =
    hour < 12 ? "Chào buổi sáng" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  if (!name) return `${prefix}, Học viên`;
  const raw = name.includes("@") ? name.split("@")[0] : name;
  const formatted = raw.replace(/^\w/, (c) => c.toUpperCase());
  return `${prefix}, ${formatted}`;
}

function getTodayLabel(): string {
  try {
    return new Date().toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "2-digit",
      month: "2-digit",
    });
  } catch {
    return "Hôm nay";
  }
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, Number(seconds) || 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

function getAccuracyCaption(accuracy: number, totalQuizzes: number): string {
  if (totalQuizzes === 0 && accuracy === 0) return "Chưa có dữ liệu";
  if (accuracy >= 85) return "Xuất sắc";
  if (accuracy >= 65) return "Ổn định";
  if (accuracy > 0) return "Cần cải thiện";
  return "Chưa có dữ liệu";
}

function getScoreBadgeClass(score: number): string {
  if (score >= 90) {
    return "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25";
  }
  if (score >= 70) {
    return "text-blue-700 dark:text-blue-300 bg-blue-500/10 border-blue-500/25";
  }
  if (score >= 50) {
    return "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/25";
  }
  return "text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/25";
}

function getScoreBarClass(score: number): string {
  if (score >= 90) return "bg-emerald-500";
  if (score >= 70) return "bg-primary";
  if (score >= 50) return "bg-amber-500";
  return "bg-rose-500";
}

// Computes UTC timestamp from Vietnamese DD/MM/YYYY and HHhMM (+07:00).
function parseExamTimestamp(dateStr?: string, timeStr?: string): number {
  if (!dateStr) return Infinity;
  const parts = dateStr.split("/");
  if (parts.length !== 3) return Infinity;
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1;
  const year = parseInt(parts[2], 10);
  let hours = 8;
  let minutes = 0;
  if (timeStr) {
    const timeParts = timeStr.toLowerCase().replace("h", ":").split(":");
    hours = parseInt(timeParts[0], 10) || 8;
    minutes = parseInt(timeParts[1], 10) || 0;
  }
  return Date.UTC(year, month, day, hours, minutes) - 7 * 3600 * 1000;
}

function formatDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

export default function DashboardPage() {
  const { user } = useAuthStore();
  const router = useRouter();

  const [stats, setStats] = useState<DashboardStats>(DEFAULT_STATS);
  const [history, setHistory] = useState<HistoryAttempt[]>([]);
  const [quizzes, setQuizzes] = useState<RecommendedQuiz[]>([]);
  const [selectedQuiz, setSelectedQuiz] = useState<RecommendedQuiz | null>(null);
  const [nextExam, setNextExam] = useState<NextExamInfo | null>(null);
  const [userMsv, setUserMsv] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [quizFilter, setQuizFilter] = useState<"all" | "recommended">("all");
  const [headerMeta, setHeaderMeta] = useState<{ greeting: string; dateLabel: string }>({
    greeting: "Chào mừng trở lại",
    dateLabel: "Tổng quan học tập",
  });

  // Hydrate client-local greeting/date and cached snapshot to avoid SSR mismatch and flash.
  useEffect(() => {
    setHeaderMeta({
      greeting: getGreeting(user?.name),
      dateLabel: getTodayLabel(),
    });
  }, [user?.name]);

  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("openquiz_dashboard_data");
      if (cached) {
        const parsed = JSON.parse(cached) as {
          stats?: DashboardStats;
          history?: HistoryAttempt[];
          quizzes?: RecommendedQuiz[];
          nextExam?: NextExamInfo | null;
        };
        if (parsed.stats) setStats(parsed.stats);
        if (parsed.history) setHistory(parsed.history);
        if (parsed.quizzes) setQuizzes(parsed.quizzes);
        if (parsed.nextExam !== undefined) setNextExam(parsed.nextExam);
        setLoading(false);
      }
    } catch {
      // Ignore corrupt cache snapshot.
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchData = async () => {
      const hasCached =
        typeof window !== "undefined" && !!sessionStorage.getItem("openquiz_dashboard_data");
      if (!hasCached) {
        setLoading(true);
      }

      try {
        const targetMsv =
          user?.student_id ||
          (typeof window !== "undefined" ? localStorage.getItem("openquiz_saved_msv") || "" : "");
        if (isMounted) setUserMsv(targetMsv);

        const schedPromise = targetMsv
          ? fetch(`/api/schedule?msv=${encodeURIComponent(targetMsv)}`)
              .then((res) => res.json())
              .catch((err) => {
                console.warn("Lỗi tải lịch thi HUBT", err);
                return null;
              })
          : Promise.resolve(null);

        const corePromise = Promise.allSettled([
          api.get("/user/stats"),
          api.get("/user/history"),
          api.get("/quizzes"),
        ]);

        const [coreResults, schedJson] = await Promise.all([corePromise, schedPromise]);
        if (!isMounted) return;

        let schedulesList: ApiScheduleItem[] = [];
        let nextExamData: NextExamInfo | null = null;

        if (schedJson?.success && schedJson.data?.schedules?.length > 0) {
          schedulesList = schedJson.data.schedules as ApiScheduleItem[];

          const todayExams = schedulesList
            .filter((s) => s.status === "today")
            .sort((a, b) => parseExamTimestamp(a.date, a.time) - parseExamTimestamp(b.date, b.time));

          const upcomingExams = schedulesList
            .filter((s) => s.status === "upcoming")
            .sort((a, b) => parseExamTimestamp(a.date, a.time) - parseExamTimestamp(b.date, b.time));

          const topExam = todayExams[0] || upcomingExams[0] || schedulesList[0];

          nextExamData = {
            ...topExam,
            studentName: schedJson.data.student?.fullName || "",
            source: schedJson.data.source || "HUBT ITC",
            total: schedulesList.length,
          };
          setNextExam(nextExamData);
        } else {
          setNextExam(null);
        }

        const [statsRes, historyRes, quizzesRes] = coreResults;
        let nextStats: DashboardStats | null = null;
        let nextHistory: HistoryAttempt[] | null = null;
        let nextQuizzes: RecommendedQuiz[] | null = null;

        if (statsRes.status === "fulfilled" && statsRes.value.data?.success) {
          nextStats = statsRes.value.data.data as DashboardStats;
          setStats(nextStats);
        }
        if (historyRes.status === "fulfilled" && historyRes.value.data?.success) {
          const list = Array.isArray(historyRes.value.data.data)
            ? (historyRes.value.data.data as HistoryAttempt[])
            : [];
          nextHistory = list.slice(0, 5);
          setHistory(nextHistory);
        }
        if (quizzesRes.status === "fulfilled" && quizzesRes.value.data?.success) {
          const rawData = quizzesRes.value.data.data;
          const rawList = Array.isArray(rawData) ? rawData : rawData?.data || [];
          const ranked = rankQuizzesBySchedule(rawList, schedulesList);
          nextQuizzes = ranked.slice(0, 6);
          setQuizzes(nextQuizzes);
        }

        try {
          const prev = JSON.parse(sessionStorage.getItem("openquiz_dashboard_data") || "{}");
          sessionStorage.setItem(
            "openquiz_dashboard_data",
            JSON.stringify({
              stats: nextStats ?? prev.stats ?? DEFAULT_STATS,
              history: nextHistory ?? prev.history ?? [],
              quizzes: nextQuizzes ?? prev.quizzes ?? [],
              nextExam: nextExamData,
            })
          );
        } catch {
          // Ignore storage quota errors.
        }
      } catch (error) {
        console.error("Lỗi tải dữ liệu dashboard", error);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchData();
    return () => {
      isMounted = false;
    };
  }, [user?.student_id]);

  const weekCells = useMemo(() => {
    const now = new Date();
    const todayIdx = (now.getDay() + 6) % 7;
    const activeSet = new Set(stats.active_dates || []);
    return WEEK_DAYS.map((day, idx) => {
      const dayDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - todayIdx + idx
      );
      const dayKey = formatDayKey(dayDate);
      return {
        day,
        dayKey,
        isToday: idx === todayIdx,
        hasActivity: activeSet.has(dayKey),
      };
    });
  }, [stats.active_dates]);

  const activeThisWeek = useMemo(
    () => weekCells.filter((cell) => cell.hasActivity).length,
    [weekCells]
  );

  const recommendedCount = useMemo(
    () => quizzes.filter((q) => q.isRecommended).length,
    [quizzes]
  );

  const visibleQuizzes = useMemo(() => {
    const source =
      quizFilter === "recommended" && recommendedCount > 0
        ? quizzes.filter((q) => q.isRecommended)
        : quizzes;
    return source.slice(0, 4);
  }, [quizzes, quizFilter, recommendedCount]);

  // Chronological order (oldest -> newest) for the mini trend bar strip.
  const trendAttempts = useMemo(() => [...history].reverse(), [history]);

  const clampedAccuracy = Math.min(100, Math.max(0, Number(stats.accuracy) || 0));

  const handleConfirmQuiz = (config: QuizConfig) => {
    if (!selectedQuiz) return;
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
    router.push(`/play/${selectedQuiz.id}?${query}`);
    setSelectedQuiz(null);
  };

  return (
    <div className="space-y-5 pb-10">
      {/* 1. Command Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary">
              Tổng quan học tập
            </span>
            <span className="text-border" aria-hidden="true">
              •
            </span>
            <span className="text-xs text-muted-foreground capitalize">
              {headerMeta.dateLabel}
            </span>
            {userMsv && (
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground border border-border whitespace-nowrap">
                MSV: {userMsv}
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground truncate">
            {headerMeta.greeting}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Theo dõi nhịp độ ôn tập, lịch thi học kỳ và tiếp tục các bộ đề trọng tâm.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => router.push("/dashboard/quizzes")}
            className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
            <span>Bắt đầu luyện thi</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/dashboard/bank")}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-card hover:bg-secondary text-foreground text-xs sm:text-sm font-medium border border-border transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <span>Ngân hàng câu hỏi</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/dashboard/schedule")}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-card hover:bg-secondary text-foreground text-xs sm:text-sm font-medium border border-border transition-colors cursor-pointer whitespace-nowrap"
          >
            <Calendar className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
            <span>Lịch thi</span>
          </button>
        </div>
      </header>

      {/* 2. Top Asymmetric Bento Row (7 + 5) */}
      <section
        aria-label="Môn thi tiếp theo và nhịp độ tuần này"
        className="grid grid-cols-1 xl:grid-cols-12 gap-4"
      >
        {/* Left Spotlight: Next Exam OR MSV Sync */}
        <div className="xl:col-span-7 min-w-0" aria-busy={loading}>
          {loading ? (
            <div className="h-full min-h-[196px] rounded-2xl bg-card border border-border p-5 flex flex-col justify-between animate-pulse">
              <div className="flex items-center justify-between gap-2">
                <div className="h-5 w-44 bg-muted rounded-md" />
                <div className="h-4 w-20 bg-muted rounded" />
              </div>
              <div className="flex items-center gap-4 my-4">
                <div className="w-16 h-16 rounded-xl bg-muted shrink-0" />
                <div className="flex-1 space-y-2.5 min-w-0">
                  <div className="h-6 w-3/4 bg-muted rounded-md" />
                  <div className="h-4 w-1/2 bg-muted rounded" />
                </div>
              </div>
              <div className="flex gap-2">
                <div className="h-9 w-40 bg-muted rounded-xl" />
                <div className="h-9 w-32 bg-muted rounded-xl" />
              </div>
            </div>
          ) : nextExam ? (
            <div
              className={cn(
                "h-full min-h-[196px] rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors",
                nextExam.status === "today"
                  ? "bg-rose-500/[0.03] border-rose-500/35"
                  : "bg-card border-border"
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {nextExam.status === "today" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 whitespace-nowrap">
                      Hôm nay thi
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 whitespace-nowrap">
                      {nextExam.countdownText || "Sắp thi"}
                    </span>
                  )}
                  <span className="text-[11px] font-mono text-muted-foreground whitespace-nowrap">
                    {nextExam.source?.includes("Khoa CNTT") ? "Khoa CNTT - HUBT" : "HUBT ITC"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/schedule")}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Tất cả ({nextExam.total})</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>

              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <div
                  className={cn(
                    "w-16 h-16 rounded-xl border flex flex-col items-center justify-center shrink-0 text-center",
                    nextExam.status === "today"
                      ? "bg-rose-500/10 border-rose-500/30"
                      : "bg-secondary/70 border-border"
                  )}
                >
                  <span
                    className={cn(
                      "text-[10px] font-mono font-bold uppercase tracking-wider",
                      nextExam.status === "today"
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-primary"
                    )}
                  >
                    {nextExam.date ? `Thg ${nextExam.date.split("/")[1] || "--"}` : "THI"}
                  </span>
                  <span className="text-2xl font-bold font-mono tabular-nums text-foreground leading-none mt-0.5">
                    {nextExam.date ? nextExam.date.split("/")[0] : "--"}
                  </span>
                  <span className="text-[10px] font-mono tabular-nums text-muted-foreground mt-0.5">
                    {nextExam.time || "--:--"}
                  </span>
                </div>

                <div className="min-w-0 flex-1">
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-foreground line-clamp-2">
                    {nextExam.subject}
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5 mt-2">
                    {nextExam.room && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-secondary text-xs font-medium text-foreground border border-border/70 whitespace-nowrap">
                        <MapPin className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
                        <span>Phòng {nextExam.room}</span>
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-secondary text-xs font-medium text-foreground border border-border/70 whitespace-nowrap font-mono tabular-nums">
                      <Clock className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <span>
                        {nextExam.time} ({nextExam.date})
                      </span>
                    </span>
                    {nextExam.testScore !== null && nextExam.testScore !== undefined && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-500/25 whitespace-nowrap tabular-nums">
                        <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Điểm KT: {nextExam.testScore}/10</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/dashboard/quizzes?search=${encodeURIComponent(
                        nextExam.searchKeyword || nextExam.subject
                      )}`
                    )
                  }
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                  <span>Ôn thi môn này ngay</span>
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/scores")}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-card hover:bg-secondary text-foreground text-xs font-medium border border-border transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  <span>Xem điểm học phần</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="h-full min-h-[196px] rounded-2xl bg-card border border-border p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-primary">
                      Cá nhân hóa lịch thi
                    </span>
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-md bg-secondary text-muted-foreground border border-border whitespace-nowrap">
                      {userMsv ? "Chưa có lịch sắp tới" : "Chưa gắn MSV"}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold tracking-tight text-foreground">
                    Tự động ưu tiên đề theo lịch thi học kỳ
                  </h2>
                  <p className="text-xs sm:text-sm text-muted-foreground mt-1 leading-relaxed max-w-xl">
                    Cập nhật Mã sinh viên trong Cài đặt để OpenQuiz đồng bộ lịch thi HUBT và tự động đưa đúng môn sắp thi lên đầu danh sách.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/settings")}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{userMsv ? "Kiểm tra MSV" : "Cài đặt MSV"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/schedule")}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-card hover:bg-secondary text-foreground text-xs font-medium border border-border transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Tra cứu nhanh</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Tile: Weekly Momentum */}
        <div className="xl:col-span-5 min-w-0 rounded-2xl bg-card border border-border p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-foreground truncate">
                  Nhịp độ tuần này
                </h2>
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {activeThisWeek}/7 ngày hoạt động
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 text-[11px] font-mono font-bold tabular-nums whitespace-nowrap shrink-0">
              <Flame className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" aria-hidden="true" />
              <span>{stats.streak_days || 0} ngày</span>
            </span>
          </div>

          {/* 7-Day Matrix */}
          <div className="grid grid-cols-7 gap-1.5" role="list" aria-label="Hoạt động 7 ngày trong tuần">
            {weekCells.map((cell) => (
              <div
                key={cell.day}
                role="listitem"
                title={
                  cell.isToday
                    ? `Hôm nay (${cell.dayKey})${cell.hasActivity ? " - Đã luyện tập" : " - Chưa luyện tập"}`
                    : `${cell.day} (${cell.dayKey})${cell.hasActivity ? " - Đã luyện tập" : " - Chưa luyện tập"}`
                }
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className={cn(
                    "text-[11px] font-medium",
                    cell.isToday ? "text-primary font-bold" : "text-muted-foreground"
                  )}
                >
                  {cell.day}
                </span>
                <div
                  className={cn(
                    "w-full h-9 rounded-lg flex items-center justify-center text-xs font-bold transition-colors select-none",
                    cell.isToday
                      ? cell.hasActivity
                        ? "bg-emerald-600 text-white ring-2 ring-emerald-500/30"
                        : "bg-primary text-primary-foreground ring-2 ring-primary/30"
                      : cell.hasActivity
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                      : "bg-secondary text-muted-foreground/60 border border-border/60"
                  )}
                  aria-label={cell.hasActivity ? `${cell.day}: đã học` : `${cell.day}: chưa học`}
                >
                  {cell.isToday ? (
                    <Flame className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  ) : cell.hasActivity ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <span aria-hidden="true">-</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Accuracy Progress Footer */}
          <div className="pt-3 border-t border-border/70 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">Độ chính xác trung bình</span>
              <span className="font-mono font-bold tabular-nums text-foreground">
                {clampedAccuracy}%
              </span>
            </div>
            <div
              className="progress-bar h-2"
              role="progressbar"
              aria-label="Độ chính xác trung bình"
              aria-valuenow={clampedAccuracy}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="progress-bar-fill"
                style={{ transform: `scaleX(${clampedAccuracy / 100})` }}
              />
            </div>
            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => router.push("/dashboard/statistics")}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
              >
                <span>Thống kê chi tiết</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Precision KPI Strip */}
      <section aria-label="Chỉ số học tập" aria-busy={loading}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {loading
            ? [1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="rounded-2xl bg-card border border-border p-4 animate-pulse h-[108px] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between">
                    <div className="h-3.5 w-20 bg-muted rounded" />
                    <div className="w-8 h-8 rounded-lg bg-muted" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="h-7 w-16 bg-muted rounded-md" />
                    <div className="h-3 w-24 bg-muted rounded" />
                  </div>
                </div>
              ))
            : [
                {
                  label: "Đề đã làm",
                  value: `${stats.total_quizzes}`,
                  suffix: "bộ đề",
                  caption: "Tổng lượt hoàn thành",
                  icon: BookOpen,
                  iconClass: "bg-primary/10 text-primary border-primary/20",
                },
                {
                  label: "Độ chính xác",
                  value: `${clampedAccuracy}%`,
                  suffix: "",
                  caption: getAccuracyCaption(clampedAccuracy, stats.total_quizzes),
                  icon: Target,
                  iconClass:
                    "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
                },
                {
                  label: "Thời gian ôn",
                  value: formatTime(stats.total_time_seconds),
                  suffix: "",
                  caption: "Tích lũy luyện tập",
                  icon: Clock,
                  iconClass: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
                },
                {
                  label: "Chuỗi học tập",
                  value: `${stats.streak_days}`,
                  suffix: "ngày",
                  caption: `${activeThisWeek}/7 ngày tuần này`,
                  icon: Flame,
                  iconClass:
                    "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
                },
              ].map(({ label, value, suffix, caption, icon: Icon, iconClass }) => (
                <div
                  key={label}
                  className="rounded-2xl bg-card border border-border p-4 flex flex-col justify-between gap-2.5 hover:border-primary/30 transition-colors"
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
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-2xl sm:text-[26px] font-bold tracking-tight font-mono tabular-nums text-foreground leading-none">
                        {value}
                      </span>
                      {suffix && (
                        <span className="text-xs font-medium text-muted-foreground">
                          {suffix}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1.5 truncate">
                      {caption}
                    </p>
                  </div>
                </div>
              ))}
        </div>
      </section>

      {/* 4. Main Bento Grid (7 + 5) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: Recent Activity + Score Trend */}
        <div
          className="lg:col-span-7 min-w-0 rounded-2xl bg-card border border-border p-5 flex flex-col"
          aria-busy={loading}
        >
          <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-border/70">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Clock className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-foreground truncate">
                Hoạt động gần đây
              </h2>
            </div>
            <button
              type="button"
              onClick={() => router.push("/dashboard/history")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Xem tất cả</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {!loading && trendAttempts.length >= 2 && (
            <div className="mb-4 p-3.5 rounded-xl bg-secondary/45 border border-border/70">
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Xu hướng {trendAttempts.length} bài gần nhất</span>
                </span>
                <span className="text-[11px] font-mono tabular-nums text-muted-foreground">
                  Thang 0–100
                </span>
              </div>
              <div
                className="grid gap-2 items-end h-16"
                style={{ gridTemplateColumns: `repeat(${trendAttempts.length}, minmax(0, 1fr))` }}
                role="list"
                aria-label="Biểu đồ cột điểm các bài làm gần đây"
              >
                {trendAttempts.map((attempt, idx) => {
                  const pct = Math.min(100, Math.max(8, Number(attempt.score) || 0));
                  const label = attempt.quiz?.title || "Đề thi";
                  return (
                    <div
                      key={attempt.id || idx}
                      role="listitem"
                      title={`${label}: ${attempt.score} điểm`}
                      className="flex flex-col items-center justify-end h-full gap-1 min-w-0"
                    >
                      <span className="text-[10px] font-mono font-bold tabular-nums text-foreground leading-none">
                        {attempt.score}
                      </span>
                      <div className="w-full h-11 rounded-md bg-muted/80 flex items-end overflow-hidden">
                        <div
                          className={cn(
                            "w-full rounded-md transition-all duration-300",
                            getScoreBarClass(attempt.score)
                          )}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex-1">
            {loading ? (
              <div className="space-y-2.5">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="animate-pulse flex items-center justify-between p-3 rounded-xl border border-border/70"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-muted shrink-0" />
                      <div className="space-y-2 flex-1 min-w-0 pr-3">
                        <div className="h-4 bg-muted rounded w-3/5" />
                        <div className="h-3 bg-muted rounded w-2/5" />
                      </div>
                    </div>
                    <div className="w-14 h-6 bg-muted rounded-md shrink-0" />
                  </div>
                ))}
              </div>
            ) : history.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 py-10">
                <span
                  className="w-11 h-11 rounded-2xl bg-secondary border border-border flex items-center justify-center text-muted-foreground mb-3"
                  aria-hidden="true"
                >
                  <Clock className="w-5 h-5" />
                </span>
                <p className="text-sm font-semibold text-foreground">Chưa có bài thi nào</p>
                <p className="text-xs text-muted-foreground mt-1 mb-4 max-w-xs">
                  Hoàn thành một bộ đề bất kỳ để hệ thống lưu lại kết quả và vẽ xu hướng điểm số.
                </p>
                <button
                  type="button"
                  onClick={() => router.push("/dashboard/quizzes")}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                  <span>Khám phá kho đề thi</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {history.map((h) => {
                  const dateObj = new Date(h.created_at);
                  const timeStr = dateObj.toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  const dateStr = dateObj.toLocaleDateString("vi-VN", {
                    day: "2-digit",
                    month: "2-digit",
                  });
                  const totalQ =
                    h.total_questions ||
                    h.quiz?.total_questions ||
                    h.correct_answers + (h.wrong_answers || 0) + (h.skipped_answers || 0);
                  const attemptTarget = h.id || h.attempt_id;

                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => router.push(`/result/${attemptTarget}`)}
                      className="w-full text-left group flex items-center justify-between gap-3 p-3 rounded-xl border border-border/75 bg-card hover:border-primary/40 hover:bg-secondary/45 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 font-mono text-xs font-bold tabular-nums",
                            getScoreBadgeClass(h.score)
                          )}
                          aria-hidden="true"
                        >
                          {h.score}
                        </div>
                        <div className="min-w-0">
                          <h3
                            className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors"
                            title={h.quiz?.title}
                          >
                            {h.quiz?.title || "Đề thi đã bị xóa"}
                          </h3>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mt-0.5 tabular-nums">
                            <span>
                              {dateStr} lúc {timeStr}
                            </span>
                            <span aria-hidden="true">•</span>
                            <span>
                              Đúng {h.correct_answers}/{totalQ} câu
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={cn(
                            "text-[11px] font-mono font-bold px-2 py-0.5 rounded-md border tabular-nums whitespace-nowrap",
                            getScoreBadgeClass(h.score)
                          )}
                        >
                          {h.score} điểm
                        </span>
                        <ChevronRight
                          className="w-4 h-4 text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right: Recommended Quizzes with Filter Toggle */}
        <div
          className="lg:col-span-5 min-w-0 rounded-2xl bg-card border border-border p-5 flex flex-col"
          aria-busy={loading}
        >
          <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-border/70">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Sparkles className="w-4 h-4" />
              </span>
              <h2 className="text-base font-bold text-foreground truncate">Gợi ý ôn tập</h2>
            </div>
            <button
              type="button"
              onClick={() => router.push("/dashboard/quizzes")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Kho đề</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>

          {!loading && recommendedCount > 0 && (
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-secondary border border-border/70 mb-3 self-start"
              role="group"
              aria-label="Lọc đề thi gợi ý"
            >
              <button
                type="button"
                aria-pressed={quizFilter === "all"}
                onClick={() => setQuizFilter("all")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  quizFilter === "all"
                    ? "bg-card text-foreground shadow-2xs border border-border/70"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Tất cả ({quizzes.length})
              </button>
              <button
                type="button"
                aria-pressed={quizFilter === "recommended"}
                onClick={() => setQuizFilter("recommended")}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                  quizFilter === "recommended"
                    ? "bg-card text-amber-700 dark:text-amber-300 shadow-2xs border border-amber-500/30"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Sắp thi ({recommendedCount})
              </button>
            </div>
          )}

          <div className="flex-1 flex flex-col gap-2.5">
            {loading ? (
              [1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="animate-pulse flex items-center gap-3 p-2.5 rounded-xl border border-border/70"
                >
                  <div className="w-14 h-14 aspect-square rounded-xl bg-muted shrink-0" />
                  <div className="flex-1 space-y-2 min-w-0">
                    <div className="h-3.5 w-16 bg-muted rounded" />
                    <div className="h-4 w-4/5 bg-muted rounded" />
                    <div className="h-3 w-24 bg-muted rounded" />
                  </div>
                </div>
              ))
            ) : visibleQuizzes.length === 0 ? (
              <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-muted-foreground py-10 text-center">
                <BookOpen className="w-8 h-8 mb-2 opacity-40" aria-hidden="true" />
                <p className="text-sm font-medium text-foreground">Chưa có đề thi phù hợp</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Thử chuyển sang mục Tất cả hoặc mở kho đề thi.
                </p>
              </div>
            ) : (
              visibleQuizzes.map((q) => {
                const coverImg = getQuizThumbnail(q.title, q.category?.name, q.cover_image);
                const uploadDate = formatQuizUploadDate(q.created_at);

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setSelectedQuiz(q)}
                    className={cn(
                      "w-full text-left group flex items-center gap-3 p-2.5 rounded-xl border transition-colors cursor-pointer overflow-hidden",
                      q.isRecommended
                        ? "border-amber-500/35 bg-amber-500/[0.04] hover:border-amber-500/70"
                        : "border-border/75 bg-card hover:border-primary/40 hover:bg-secondary/45"
                    )}
                  >
                    <div className="w-14 h-14 aspect-square rounded-xl overflow-hidden shrink-0 border border-border/60 relative bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverImg}
                        alt=""
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      {q.isRecommended && (
                        <span
                          className="absolute top-1 left-1 bg-amber-500 text-white p-0.5 rounded-md shadow-2xs"
                          aria-hidden="true"
                        >
                          <Sparkles className="w-2.5 h-2.5 fill-current" />
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        {q.isRecommended && q.matchedSubject ? (
                          <>
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap max-w-full min-w-0">
                              <Sparkles
                                className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">Thi: {q.matchedSubject.subject}</span>
                            </span>
                            {q.matchedSubject.countdownText && (
                              <span className="text-[10px] font-mono text-amber-700/80 dark:text-amber-300/80 whitespace-nowrap hidden sm:inline">
                                {q.matchedSubject.countdownText}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded bg-secondary text-secondary-foreground border border-border/60 uppercase whitespace-nowrap max-w-full truncate">
                            {q.category?.name || "Tự do"}
                          </span>
                        )}
                      </div>
                      <h3
                        className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors"
                        title={q.title}
                      >
                        {q.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground mt-1 tabular-nums">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <FileQuestion
                            className="w-3.5 h-3.5 text-primary shrink-0"
                            aria-hidden="true"
                          />
                          <span>{q.total_questions || 0} câu</span>
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock
                            className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{q.duration_minutes || 60}p</span>
                        </span>
                        {uploadDate && (
                          <time
                            dateTime={q.created_at || undefined}
                            title={`Tải lên lúc ${uploadDate.full}`}
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Calendar
                              className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                              aria-hidden="true"
                            />
                            <span>{uploadDate.short}</span>
                          </time>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </section>

      <QuizSettingsModal
        isOpen={!!selectedQuiz}
        onClose={() => setSelectedQuiz(null)}
        quizId={selectedQuiz?.id}
        quizTitle={selectedQuiz?.title}
        totalQuestions={selectedQuiz?.total_questions || selectedQuiz?.questions_count}
        createdAt={selectedQuiz?.created_at}
        updatedAt={selectedQuiz?.updated_at}
        onConfirm={handleConfirmQuiz}
      />
    </div>
  );
}
