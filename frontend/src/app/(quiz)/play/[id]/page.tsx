"use client";

import React, { useEffect, useState, useMemo, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuizStore } from "@/store/quizStore";
import { useAuthStore } from "@/store/authStore";
import api from "@/lib/axios";
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Check,
  X,
  Loader2,
  AlertCircle,
  Flag,
  Bookmark,
  Monitor,
  Sparkles,
  LayoutGrid,
  Maximize2,
  User,
  Volume2,
  VolumeX,
  ShieldAlert,
  Lightbulb,
  Zap,
  Share2,
  SkipForward,
  Home,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatQuizDuration } from "@/lib/utils/time";
import { FormattedText, cleanOptionPrefix } from "@/components/quiz/FormattedText";
import { soundManager } from "@/lib/soundEffects";
import dynamic from "next/dynamic";

const AskAIModal = dynamic(
  () => import("@/components/quiz/AskAIModal").then((mod) => mod.AskAIModal),
  { ssr: false }
);

interface AttemptPayload {
  questions?: Array<{ id: number }>;
  answers?: Record<number, number>;
  quiz?: {
    title?: string;
    category?: string | null;
  } | null;
}

interface QuestionGridButtonProps {
  idx: number;
  isCurrent: boolean;
  isAnswered: boolean;
  isCorrect: boolean;
  isWrong: boolean;
  isFlagged: boolean;
  onSelect: (idx: number) => void;
}

function isOptionCorrect(val?: boolean | number | string): boolean {
  return val === 1 || val === true || String(val) === "1" || String(val) === "true";
}

function getQuestionImage(q: { question_image?: string | null; image?: string | null }): string | null {
  return q.question_image || q.image || null;
}

const QuizTimer = () => {
  const remainingTime = useQuizStore((s) => s.remainingTime);
  const elapsedTime = useQuizStore((s) => s.elapsedTime);

  const timeToDisplay = remainingTime !== null ? remainingTime : elapsedTime;
  const isPulse = remainingTime !== null && remainingTime > 0 && remainingTime <= 60;
  const isWarning = remainingTime !== null && remainingTime > 60 && remainingTime < 300;

  return (
    <div
      aria-live="off"
      aria-label={remainingTime !== null ? "Thời gian còn lại" : "Thời gian đã làm"}
      className={cn(
        "flex items-center gap-1.5 font-mono text-xs sm:text-sm font-semibold px-2.5 sm:px-3 h-9 rounded-xl border tabular-nums transition-colors duration-200 whitespace-nowrap shrink-0",
        isPulse
          ? "text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/35 animate-pulse motion-reduce:animate-none"
          : isWarning
          ? "text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/35"
          : "text-foreground bg-secondary border-border"
      )}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{formatQuizDuration(timeToDisplay * 1000, "colon")}</span>
    </div>
  );
};

const QuestionGridButton = React.memo(function QuestionGridButton({
  idx,
  isCurrent,
  isAnswered,
  isCorrect,
  isWrong,
  isFlagged,
  onSelect,
}: QuestionGridButtonProps) {
  let gridClass =
    "bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground border-border/70";

  if (isAnswered) {
    gridClass = "bg-primary/10 text-primary border-primary/30";
  }
  if (isCorrect) {
    gridClass = "bg-emerald-600 text-white border-emerald-600 font-semibold";
  } else if (isWrong) {
    gridClass = "bg-rose-600 text-white border-rose-600 font-semibold";
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(idx)}
      aria-label={`Câu hỏi ${idx + 1}${isFlagged ? " (Đã đánh dấu)" : ""}${isCurrent ? " (Đang xem)" : ""}`}
      aria-current={isCurrent ? "step" : undefined}
      className={cn(
        "relative min-h-[40px] rounded-xl font-mono font-semibold text-xs tabular-nums flex items-center justify-center transition-colors duration-200 border focus-visible:ring-2 focus-visible:ring-primary cursor-pointer",
        isCurrent
          ? "border-primary bg-card text-foreground ring-2 ring-primary/30"
          : gridClass
      )}
    >
      {idx + 1}
      {isFlagged && (
        <span
          title="Câu hỏi đã đánh dấu xem lại"
          aria-hidden="true"
          className="absolute -top-1 -right-1 w-4 h-4 bg-amber-500 text-white rounded-full flex items-center justify-center border border-card"
        >
          <Flag className="w-2.5 h-2.5 fill-current" />
        </span>
      )}
    </button>
  );
});

export default function QuizPlayerPage() {
  const { id } = useParams();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);

  const startQuiz = useQuizStore((s) => s.startQuiz);
  const selectAnswer = useQuizStore((s) => s.selectAnswer);
  const submitQuiz = useQuizStore((s) => s.submitQuiz);
  const clearQuiz = useQuizStore((s) => s.clearQuiz);
  const retryWrong = useQuizStore((s) => s.retryWrong);
  const clearWrongAnswers = useQuizStore((s) => s.clearWrongAnswers);
  const status = useQuizStore((s) => s.status);
  const questions = useQuizStore((s) => s.questions);
  const answers = useQuizStore((s) => s.answers);
  const isPractice = useQuizStore((s) => s.isPractice);
  const remainingTime = useQuizStore((s) => s.remainingTime);
  const elapsedTime = useQuizStore((s) => s.elapsedTime);
  const tick = useQuizStore((s) => s.tick);

  const [theme, setTheme] = useState<"modern" | "itest">("modern");
  const [showQuestionPalette, setShowQuestionPalette] = useState(false);
  const [showMobileStudentInfo, setShowMobileStudentInfo] = useState(false);
  const [showMobilePaletteModern, setShowMobilePaletteModern] = useState(false);
  const [quizInfo, setQuizInfo] = useState<{ title: string; category?: string } | null>(null);

  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [autoNextDelay, setAutoNextDelay] = useState(0);
  const autoNextTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<number, boolean>>({});
  const [showAskAI, setShowAskAI] = useState(false);
  const [aiModalMode, setAiModalMode] = useState<"explain" | "debate" | "mnemonic">("explain");
  const [copiedShare, setCopiedShare] = useState(false);
  const [zoomedImage, setZoomedImage] = useState<string | null>(null);

  const handleShareQuiz = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (url && typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2500);
    }
  };

  const [bookmarkedIds, setBookmarkedIds] = useState<number[]>([]);
  const bookmarksLoadedRef = useRef(false);

  useEffect(() => {
    if (loading || bookmarksLoadedRef.current || questions.length === 0) return;
    bookmarksLoadedRef.current = true;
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
  }, [loading, questions.length]);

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

  const toggleFlagCurrent = () => {
    const q = questions[currentQuestionIndex];
    if (!q) return;
    setFlaggedQuestions((prev) => ({
      ...prev,
      [q.id]: !prev[q.id],
    }));
  };

  const jumpToNextSaved = () => {
    const savedIndices = questions
      .map((q, idx) => (flaggedQuestions[q.id] ? idx : -1))
      .filter((idx) => idx !== -1);

    if (savedIndices.length === 0) return;

    const nextIdx = savedIndices.find((idx) => idx > currentQuestionIndex);
    if (nextIdx !== undefined) {
      setCurrentQuestionIndex(nextIdx);
    } else {
      setCurrentQuestionIndex(savedIndices[0]);
    }
  };

  // Timer tick interval + sync wall-clock time on tab resume
  useEffect(() => {
    if (status !== "doing") return;

    tick();
    const timer = setInterval(() => {
      tick();
    }, 1000);

    const handleSyncVisibility = () => {
      if (!document.hidden) {
        tick();
      }
    };
    document.addEventListener("visibilitychange", handleSyncVisibility);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleSyncVisibility);
    };
  }, [status, tick]);

  const initQuiz = async () => {
    setLoading(true);
    setLoadError(null);
    setCurrentQuestionIndex(0);
    setFlaggedQuestions({});

    const params = new URLSearchParams(window.location.search);
    const retryAttemptId = params.get("retry_attempt");
    const themeParam = params.get("theme") as "modern" | "itest";
    if (themeParam === "itest" || themeParam === "modern") {
      setTheme(themeParam);
    }

    const rawDelay = params.get("delay");
    let parsedDelay = 0;
    if (rawDelay && rawDelay !== "off") {
      const match = String(rawDelay).match(/(\d+(?:\.\d+)?)/);
      if (match) {
        parsedDelay = parseFloat(match[1]) || 0;
      }
    } else if (!rawDelay) {
      try {
        const savedDelay = localStorage.getItem("openquiz_auto_next_delay");
        if (savedDelay) {
          parsedDelay = parseFloat(savedDelay) || 0;
        }
      } catch {}
    }
    setAutoNextDelay(parsedDelay);

    try {
      let attemptPayload: AttemptPayload | null = null;
      if (retryAttemptId) {
        const retryData = (await retryWrong(Number(retryAttemptId))) as AttemptPayload | null;
        attemptPayload = retryData;
        if (retryData && retryData.questions) {
          const answersMap = retryData.answers || {};
          const firstWrongIdx = retryData.questions.findIndex((q) => !answersMap[q.id]);
          if (firstWrongIdx !== -1) {
            setCurrentQuestionIndex(firstWrongIdx);
          }
        }
      } else {
        const modeParam = params.get("mode");
        const limitParam = Number(params.get("limit")) || 0;
        const config = {
          mode: modeParam || "practice",
          shuffleQuestions: params.get("shuffleQ") === "1",
          shuffleOptions: params.get("shuffleO") === "1",
          autoNextDelay: parsedDelay,
          unlimitedTime: params.get("unlimited") === "1" || modeParam === "practice" || !modeParam,
          questionLimit: limitParam,
        };
        const startPromise = startQuiz(
          Number(id),
          config.mode,
          config.unlimitedTime,
          config.shuffleQuestions,
          config.shuffleOptions,
          true,
          config.questionLimit
        );

        // Instant 0ms render when optimistic practice cache hits while server start runs in background.
        const liveState = useQuizStore.getState();
        if (liveState.questions.length > 0 && liveState.isPractice) {
          if (liveState.quizInfo?.title) {
            setQuizInfo({
              title: liveState.quizInfo.title,
              category: liveState.quizInfo.category || undefined,
            });
          }
          setLoading(false);
        }

        attemptPayload = (await startPromise) as AttemptPayload | null;
      }

      if (attemptPayload?.quiz?.title) {
        setQuizInfo({
          title: attemptPayload.quiz.title,
          category: attemptPayload.quiz.category || undefined,
        });
      } else {
        // Fallback không chặn quá trình mở câu hỏi nếu backend chưa trả metadata kèm theo
        api
          .get(`/quizzes/${id}`)
          .then(({ data }) => {
            if (data.success && data.data) {
              setQuizInfo({
                title: data.data.title,
                category: data.data.category?.name,
              });
            }
          })
          .catch(() => {});
      }
    } catch (error: unknown) {
      const statusCode =
        typeof error === "object" &&
        error !== null &&
        "response" in error &&
        (error as { response?: { status?: number } }).response?.status;
      if (statusCode !== 401) {
        setLoadError("Không thể tải đề thi. Vui lòng kiểm tra lại kết nối mạng hoặc thử lại.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    initQuiz();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const [soundOn, setSoundOn] = useState(soundManager.isEnabled());
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [showWarningModal, setShowWarningModal] = useState(false);

  const handleToggleSound = () => {
    const newState = soundManager.toggle();
    setSoundOn(newState);
  };

  useEffect(() => {
    if (status !== "doing" || isPractice) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setTabSwitchCount((prev) => {
          const next = prev + 1;
          setShowWarningModal(true);
          return next;
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [status, isPractice]);

  const handleSelectOption = (optionId: number) => {
    const currentQ = questions[currentQuestionIndex];
    if (!currentQ) return;
    selectAnswer(currentQ.id, optionId);

    if (isPractice) {
      const opt = currentQ.options?.find((o) => o.id === optionId);
      if (opt && isOptionCorrect(opt.is_correct)) {
        soundManager.playCorrect();
      } else {
        soundManager.playWrong();
      }
    } else {
      soundManager.playClick();
    }

    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }

    if (autoNextDelay > 0 && currentQuestionIndex < questions.length - 1) {
      autoNextTimerRef.current = setTimeout(() => {
        setCurrentQuestionIndex((prev) => {
          if (prev < questions.length - 1) return prev + 1;
          return prev;
        });
        autoNextTimerRef.current = null;
      }, autoNextDelay * 1000);
    }
  };

  useEffect(() => {
    return () => {
      if (autoNextTimerRef.current) {
        clearTimeout(autoNextTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (autoNextTimerRef.current) {
      clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, [currentQuestionIndex]);

  // Keyboard navigation & Quick Answer shortcuts: A, B, C, D, E, 1-5, Arrows, F, Esc
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomedImage) {
          setZoomedImage(null);
          return;
        }
        if (showWarningModal) {
          setShowWarningModal(false);
          return;
        }
        if (showQuestionPalette) {
          setShowQuestionPalette(false);
          return;
        }
        if (showMobileStudentInfo) {
          setShowMobileStudentInfo(false);
          return;
        }
        if (showMobilePaletteModern) {
          setShowMobilePaletteModern(false);
          return;
        }
        return;
      }

      if (
        showAskAI ||
        zoomedImage ||
        showWarningModal ||
        showQuestionPalette ||
        showMobileStudentInfo ||
        showMobilePaletteModern
      ) {
        return;
      }

      if (["INPUT", "TEXTAREA", "SELECT"].includes((e.target as HTMLElement).tagName)) return;

      const q = questions[currentQuestionIndex];

      if (e.key === "ArrowLeft" || e.key === "h" || e.key === "H") {
        setCurrentQuestionIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight" || e.key === "l" || e.key === "L") {
        setCurrentQuestionIndex((prev) => Math.min(questions.length - 1, prev + 1));
      } else if (["a", "A", "1"].includes(e.key) && q && q.options[0]) {
        handleSelectOption(q.options[0].id);
      } else if (["b", "B", "2"].includes(e.key) && q && q.options[1]) {
        handleSelectOption(q.options[1].id);
      } else if (["c", "C", "3"].includes(e.key) && q && q.options[2]) {
        handleSelectOption(q.options[2].id);
      } else if (["d", "D", "4"].includes(e.key) && q && q.options[3]) {
        handleSelectOption(q.options[3].id);
      } else if (["e", "E", "5"].includes(e.key) && q && q.options[4]) {
        handleSelectOption(q.options[4].id);
      } else if (["f", "F"].includes(e.key) && q) {
        toggleFlagCurrent();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    questions,
    currentQuestionIndex,
    autoNextDelay,
    showAskAI,
    zoomedImage,
    showWarningModal,
    showQuestionPalette,
    showMobileStudentInfo,
    showMobilePaletteModern,
  ]);

  const handleExit = () => {
    const answeredCount = Object.keys(answers).length;
    if (answeredCount > 0) {
      if (
        !window.confirm("Bạn có bài đang làm dở. Bạn có chắc chắn muốn quay về trang chủ không?")
      ) {
        return;
      }
    }
    clearQuiz();
    router.push("/dashboard");
  };

  const handleSubmit = async (isAutoTimeout: boolean | React.MouseEvent = false) => {
    if (submitting) return;

    if (isAutoTimeout !== true) {
      const unansweredCount = questions.length - Object.keys(answers).length;
      const confirmMsg = isPractice
        ? unansweredCount > 0
          ? `Bạn còn ${unansweredCount} câu chưa hoàn thành. Bạn có chắc chắn muốn kết thúc và nộp bài ôn tập không?`
          : "Bạn có chắc chắn muốn hoàn thành bài ôn tập?"
        : unansweredCount > 0
        ? `Bạn còn ${unansweredCount} câu chưa trả lời. Bạn có chắc chắn muốn nộp bài thi ngay không?`
        : "Bạn có chắc chắn muốn nộp bài thi?";

      if (!window.confirm(confirmMsg)) return;
    }

    setSubmitting(true);
    try {
      const result = await submitQuiz();
      if (result) {
        soundManager.playFinish();
        setFlaggedQuestions({});
        router.push(`/result/${result.id}`);
      }
    } catch {
      alert("Có lỗi xảy ra khi nộp bài thi. Vui lòng kiểm tra lại kết nối và thử lại.");
    } finally {
      setSubmitting(false);
    }
  };

  // Tự động nộp bài khi hết giờ ở chế độ có tính giờ
  useEffect(() => {
    if (status === "doing" && remainingTime !== null && remainingTime <= 0 && !submitting && !loading) {
      handleSubmit(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, remainingTime, submitting, loading]);

  const currentQuestion = questions[currentQuestionIndex];
  const answeredCount = Object.keys(answers).length;
  const progressPercentage = questions.length > 0 ? (answeredCount / questions.length) * 100 : 0;

  // iTest formatted student info
  const studentCode = user?.id ? `282322${String(user.id).padStart(4, "0")}` : "2823225048";
  const studentName = user?.name || "Nguyễn Văn Nhật";
  const examDateStr = useMemo(() => {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, "0");
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const y = now.getFullYear();
    return `L1 - ${d}/${m}/${y}`;
  }, []);

  const timeDisplaySeconds = remainingTime !== null ? remainingTime : elapsedTime;
  const timerMinutes = Math.floor(timeDisplaySeconds / 60);
  const timerSeconds = timeDisplaySeconds % 60;

  if (loading) {
    return (
      <div
        className="fixed inset-0 flex flex-col items-center justify-center bg-background z-50 px-4"
        aria-busy="true"
        role="status"
      >
        <div className="w-10 h-10 border-[3px] border-border border-t-primary rounded-full animate-spin mb-3" />
        <p className="text-sm text-muted-foreground font-medium">Đang tải đề thi...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center p-6 bg-background z-50 text-center">
        <div className="w-full max-w-md rounded-2xl bg-card border border-border p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-700 dark:text-rose-300 mx-auto">
            <AlertCircle className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Không thể tải đề thi</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">{loadError}</p>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => router.push("/dashboard")}
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl border border-border bg-card text-foreground text-sm font-semibold hover:bg-secondary transition-colors duration-200 cursor-pointer"
            >
              <Home className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
              <span>Về trang chủ</span>
            </button>
            <button
              type="button"
              onClick={initQuiz}
              className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
            >
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (questions.length === 0 || !currentQuestion) {
    return (
      <div className="fixed inset-0 flex flex-col items-center justify-center p-6 bg-background z-50 text-center">
        <div className="w-full max-w-md rounded-2xl bg-card border border-border p-8 space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-secondary border border-border flex items-center justify-center text-muted-foreground mx-auto">
            <AlertCircle className="w-7 h-7" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-foreground">Đề thi chưa có câu hỏi</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Đề thi này hiện chưa có nội dung câu hỏi nào để luyện tập.
          </p>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Quay lại trang chủ</span>
          </button>
        </div>
      </div>
    );
  }

  const currentQuestionImage = getQuestionImage(
    currentQuestion as { question_image?: string | null; image?: string | null }
  );

  // =========================================================================
  // GIAO DIỆN 1: MÔ PHỎNG PHÒNG THI CHUẨN TRƯỜNG iTest (v12.2025)
  // Giữ nguyên thẩm mỹ phòng máy thật của trường, nâng cấp a11y & icons
  // =========================================================================
  if (theme === "itest") {
    const letters = ["A", "B", "C", "D", "E", "F"];
    const currentAnsId = answers[currentQuestion.id];
    const isSavedCurrent = !!flaggedQuestions[currentQuestion.id];
    const savedCount = Object.values(flaggedQuestions).filter(Boolean).length;

    const renderStudentCard = (isModal = false) => (
      <div
        className={cn(
          "flex flex-col text-[#000000] select-text",
          isModal ? "p-3 space-y-2.5" : "h-full"
        )}
      >
        {/* Ảnh thẻ 3x4 sinh viên chuẩn phông xanh */}
        <div className="flex justify-center mb-2">
          <div className="w-[110px] sm:w-[125px] h-[145px] sm:h-[165px] bg-[#2563eb] border-2 border-white shadow-sm overflow-hidden flex items-center justify-center shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={user?.avatar || "/images/itest_student.jpg"}
              alt="Ảnh thí sinh"
              width={125}
              height={165}
              className="w-full h-full object-cover object-top"
              onError={(e) => {
                e.currentTarget.src = "/images/itest_student.jpg";
              }}
            />
          </div>
        </div>

        {/* Thông tin thí sinh chuẩn mẫu iTest */}
        <div className="space-y-1 font-sans text-[13px] sm:text-[14px] leading-tight text-[#000000] pb-2">
          <div className="font-sans font-normal truncate">
            Mã: <strong className="font-bold font-mono tabular-nums">{studentCode}</strong>
          </div>
          <div className="font-bold truncate text-[14px]">{studentName}</div>
          <div className="text-[#222] font-mono tabular-nums">13/12/2005</div>
          <div className="text-[#222] font-mono tabular-nums">04</div>
          <div className="text-[#333] pt-0.5 text-[12px] font-mono tabular-nums">{examDateStr}</div>
        </div>

        <div className="border-t border-dashed border-[#8c8474] my-1" />

        {/* Trạng thái thi */}
        <div className="space-y-1 font-sans text-[13px] sm:text-[14px] text-[#000000]">
          <div className="font-bold text-[#000000] tabular-nums">
            Câu:{" "}
            <span className="font-mono">
              {currentQuestionIndex + 1}/{questions.length}
            </span>
          </div>
          <div className="font-bold text-[#b91c1c] sm:text-[#000000] tabular-nums">
            Làm bài còn:{" "}
            <span className="font-mono">
              {timerMinutes}&apos; {timerSeconds < 10 ? `0${timerSeconds}` : timerSeconds}&quot;
            </span>
          </div>
          <div className="text-[12px] text-[#444444] pt-0.5 font-mono">iTest v12.2025</div>
        </div>

        {/* Khu vực: Lưu câu hỏi làm sau */}
        <div className="bg-[#ede7da] border border-[#b8b09e] p-2.5 rounded-xs space-y-2 my-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#4a4335] uppercase">
            <span className="inline-flex items-center gap-1 min-w-0 truncate">
              <Bookmark className="w-3.5 h-3.5 text-[#b45309] shrink-0" aria-hidden="true" />
              <span className="truncate">Lưu câu hỏi làm sau</span>
            </span>
            <span className="bg-[#dfd8ca] px-1.5 py-0.5 rounded text-[11px] font-mono font-bold tabular-nums text-[#222] whitespace-nowrap shrink-0">
              {savedCount} câu
            </span>
          </div>

          <button
            type="button"
            aria-pressed={isSavedCurrent}
            onClick={toggleFlagCurrent}
            className={cn(
              "w-full py-2 px-2 rounded-xs border text-xs font-bold font-sans flex items-center justify-center gap-1.5 transition-colors duration-200 cursor-pointer",
              isSavedCurrent
                ? "bg-[#fef3c7] text-[#92400e] border-[#d97706]"
                : "bg-[#ffffff] hover:bg-[#faf7f0] text-[#222222] border-[#9e9788]"
            )}
          >
            {isSavedCurrent ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#92400e] shrink-0" aria-hidden="true" />
                <span>Đã lưu câu này (Làm sau)</span>
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Lưu câu này để làm sau</span>
              </>
            )}
          </button>

          {savedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                jumpToNextSaved();
                if (isModal) setShowMobileStudentInfo(false);
              }}
              className="w-full py-1.5 px-2 bg-[#dfd7c7] hover:bg-[#d5ccba] text-[#2e281f] text-[11px] font-bold rounded-xs border border-[#aba18e] flex items-center justify-center gap-1 transition-colors duration-200 cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">Xem câu đã lưu tiếp theo ({savedCount})</span>
            </button>
          )}
        </div>

        {/* Nút nộp bài trực tiếp */}
        <div className="mt-auto pt-2">
          <button
            type="button"
            onClick={() => {
              if (isModal) setShowMobileStudentInfo(false);
              handleSubmit();
            }}
            disabled={submitting}
            className="w-full py-2.5 px-2 bg-[#b91c1c] hover:bg-[#991b1b] text-white text-[13px] font-bold font-sans rounded-xs tracking-wide transition-colors duration-200 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? "Đang nộp bài..." : "Nộp bài thi"}
          </button>
        </div>
      </div>
    );

    return (
      <div className="fixed inset-0 flex flex-col bg-[#cfc6b4] text-[#000000] z-50 overflow-hidden font-sans select-none">
        {/* 1. Thanh tiêu đề cửa sổ Windows classic */}
        <div className="h-7 bg-gradient-to-r from-[#0a246a] via-[#104f96] to-[#2e6fb8] text-white flex items-center justify-between px-2 text-[11px] font-sans shrink-0 border-b border-[#001040]">
          <div className="flex items-center gap-1.5 font-bold tracking-tight truncate max-w-[200px] sm:max-w-none">
            <Monitor className="w-3.5 h-3.5 text-blue-100 shrink-0" aria-hidden="true" />
            <span className="truncate">TRẮC NGHIỆM :: iTest v12.2025</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              aria-pressed={autoNextDelay > 0}
              onClick={() => {
                const nextDelay =
                  autoNextDelay === 0 ? 1 : autoNextDelay === 1 ? 2 : autoNextDelay === 2 ? 3 : 0;
                setAutoNextDelay(nextDelay);
                try {
                  localStorage.setItem("openquiz_auto_next_delay", String(nextDelay));
                } catch {}
              }}
              title="Bấm để đổi tốc độ tự động chuyển sang câu tiếp theo"
              className={cn(
                "px-2 py-0.5 text-[10px] font-sans border rounded-xs transition-colors duration-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap",
                autoNextDelay > 0
                  ? "bg-[#d4edda] text-[#155724] border-[#c3e6cb] font-bold"
                  : "bg-[#ece9d8] hover:bg-white text-black border-[#707070]"
              )}
            >
              <Zap className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                Tự chuyển: {autoNextDelay > 0 ? `${autoNextDelay}s` : "Tắt"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTheme("modern")}
              title="Đổi sang giao diện OpenQuiz hiện đại"
              className="px-2 py-0.5 bg-[#ece9d8] hover:bg-white text-black text-[10px] font-sans border border-[#707070] rounded-xs transition-colors duration-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Đổi giao diện Hiện đại</span>
              <span className="sm:hidden inline">Hiện đại</span>
            </button>
            <button
              type="button"
              onClick={handleExit}
              title="Thoát phòng thi"
              aria-label="Thoát phòng thi"
              className="p-0.5 bg-[#c0392b] hover:bg-[#e74c3c] text-white rounded-xs transition-colors duration-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* 2. Thanh Header iTest đặc trưng */}
        <header className="h-10 sm:h-11 bg-[#0a192f] border-b-2 border-[#ffea00] flex items-center justify-between px-2.5 sm:px-5 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[#ffea00] font-black text-base sm:text-2xl font-mono tabular-nums tracking-wider">
              MÁY : 12
            </span>
          </div>

          <div className="text-center truncate px-2 min-w-0 flex-1 max-w-md mx-auto">
            <h1 className="text-[#ffea00] font-bold text-xs sm:text-lg uppercase tracking-wider font-sans truncate">
              MÔN {quizInfo?.title ? quizInfo.title.toUpperCase() : "CÔNG NGHỆ JAVA"}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowMobileStudentInfo(true)}
              className="md:hidden px-2 py-0.5 bg-[#dfd7c8] hover:bg-white text-black text-[11px] font-bold rounded-xs border border-[#8c8474] flex items-center gap-1 cursor-pointer transition-colors duration-200"
            >
              <User className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Thí sinh</span>
              {savedCount > 0 && (
                <span className="bg-[#b45309] text-white text-[9px] px-1 rounded-full font-mono font-bold tabular-nums">
                  {savedCount}
                </span>
              )}
            </button>
            <span className="text-[#cbd5e1] font-mono text-xs hidden sm:inline">iTest Online</span>
          </div>
        </header>

        {/* Mobile quick status strip */}
        <div className="md:hidden bg-[#ede7da] border-b border-[#a89f8d] px-2.5 py-1.5 flex items-center justify-between text-xs font-sans text-black shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-bold font-mono tabular-nums whitespace-nowrap">
              Câu {currentQuestionIndex + 1}/{questions.length}
            </span>
            <span className="text-[#8c8474]" aria-hidden="true">
              |
            </span>
            <span className="inline-flex items-center gap-1 font-bold text-[#b91c1c] font-mono tabular-nums whitespace-nowrap">
              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>
                {timerMinutes}&apos; {timerSeconds < 10 ? `0${timerSeconds}` : timerSeconds}&quot;
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {savedCount > 0 && (
              <button
                type="button"
                onClick={jumpToNextSaved}
                className="text-[11px] bg-[#dfd8ca] px-1.5 py-0.5 rounded border border-[#aba18e] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">{savedCount}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={submitting}
              className="px-2 py-0.5 bg-[#b91c1c] hover:bg-[#991b1b] text-white text-[11px] font-bold rounded transition-colors duration-200 cursor-pointer whitespace-nowrap"
            >
              Nộp bài
            </button>
          </div>
        </div>

        {/* 3. Thân ứng dụng */}
        <div className="flex-1 flex overflow-hidden p-1.5 sm:p-2.5 md:p-3 gap-2 sm:gap-2.5 bg-[#cfc6b4]">
          <aside className="hidden md:flex w-60 sm:w-68 md:w-76 bg-[#dfd7c8] border border-[#a89f8d] flex-col p-3 text-[#000000] shrink-0 select-text rounded-xs overflow-y-auto">
            {renderStudentCard(false)}
          </aside>

          <main className="flex-1 w-full flex flex-col bg-[#fcf9f0] border border-[#aba18e] rounded-xs overflow-hidden">
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 lg:p-8 font-serif text-[#000000] select-text">
              <div className="relative flex items-center justify-center my-1.5 sm:my-2 text-xs md:text-sm text-[#444444] font-mono">
                <div className="border-t border-dashed border-[#8c8474] w-full" />
                <h2 className="absolute bg-[#fcf9f0] px-3 font-serif font-normal text-[14px] sm:text-[15px] text-[#222222]">
                  :: Câu hỏi ::
                </h2>
              </div>

              <div
                className="text-[16px] sm:text-[17px] md:text-[18px] leading-relaxed my-3 sm:my-4 text-[#000000] whitespace-pre-wrap break-words"
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                <FormattedText text={currentQuestion.question_text} />
              </div>

              {Boolean(currentQuestionImage) && (
                <div className="my-3 sm:my-4 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setZoomedImage(currentQuestionImage)}
                    aria-label="Phóng to hình minh họa câu hỏi"
                    className="group max-w-full sm:max-w-xl border-2 border-[#b8b09e] bg-white p-2 rounded-xs cursor-zoom-in transition-colors duration-200 hover:border-[#0f3d75]"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentQuestionImage!}
                      alt="Hình minh họa câu hỏi"
                      className="max-h-72 sm:max-h-80 min-h-[120px] w-auto object-contain mx-auto"
                    />
                    <span className="text-[11px] text-[#444] text-center mt-1.5 font-sans flex items-center justify-center gap-1 group-hover:text-[#0f3d75]">
                      <Maximize2 className="w-3 h-3 text-[#0f3d75] shrink-0" aria-hidden="true" />
                      <span>Bấm vào hình để phóng to xem chi tiết</span>
                    </span>
                  </button>
                </div>
              )}

              <div className="relative flex items-center justify-center my-4 sm:my-6 text-xs md:text-sm text-[#444444] font-mono">
                <div className="border-t border-dashed border-[#8c8474] w-full" />
                <h2 className="absolute bg-[#fcf9f0] px-3 font-serif font-normal text-[14px] sm:text-[15px] text-[#222222]">
                  :: Trả lời ::
                </h2>
              </div>

              <div
                className="space-y-2.5 sm:space-y-3 text-[15px] sm:text-[16px] md:text-[17px] text-[#000000] max-w-4xl pt-1"
                style={{ fontFamily: '"Times New Roman", Times, Georgia, serif' }}
              >
                {currentQuestion.options.map((option, idx) => {
                  const isSelected = currentAnsId === option.id;
                  const hasAnswered = !!currentAnsId;
                  const isCorrect = isOptionCorrect(option.is_correct);

                  let optHighlight = "border border-transparent hover:bg-[#f3efe4]";
                  if (isSelected) {
                    optHighlight =
                      "bg-[#e8f0fe] font-semibold text-[#0f2e5c] border border-[#1a569d]";
                  }

                  if (isPractice && hasAnswered) {
                    if (isCorrect) {
                      optHighlight =
                        "bg-emerald-100 text-emerald-950 font-semibold border border-emerald-700";
                    } else if (isSelected && !isCorrect) {
                      optHighlight =
                        "bg-rose-100 text-rose-950 font-semibold border border-rose-700";
                    }
                  }

                  return (
                    <button
                      key={option.id}
                      type="button"
                      disabled={isPractice && hasAnswered}
                      aria-pressed={isSelected}
                      onClick={() => (!isPractice || !hasAnswered) && handleSelectOption(option.id)}
                      className={cn(
                        "w-full text-left py-2 px-2.5 rounded-xs transition-colors duration-200 flex items-baseline gap-2 sm:gap-2.5 leading-relaxed cursor-pointer disabled:cursor-default",
                        optHighlight
                      )}
                    >
                      <span className="font-serif font-bold text-[#000000] shrink-0">
                        {letters[idx]})
                      </span>
                      <span className="flex-1 break-words">
                        <FormattedText text={cleanOptionPrefix(option.option_text)} />
                      </span>
                      {isPractice && hasAnswered && isCorrect && (
                        <span className="text-[11px] sm:text-xs bg-emerald-700 text-white font-sans px-1.5 sm:px-2 py-0.5 rounded-xs font-bold shrink-0 whitespace-nowrap">
                          Đáp án đúng
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {isPractice && currentAnsId && (
                <div className="mt-6 sm:mt-8 p-3 sm:p-3.5 bg-[#f4f0e6] border border-[#c4bcae] rounded-xs text-xs sm:text-sm font-sans text-[#1e293b]">
                  <div className="font-bold text-[#0f172a] mb-1 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#0f3d75] shrink-0" aria-hidden="true" />
                    <span>Đã ghi nhận câu trả lời.</span>
                  </div>
                  {isOptionCorrect(
                    currentQuestion.options.find((o) => o.id === currentAnsId)?.is_correct
                  ) ? (
                    <p className="text-emerald-800 font-semibold">Bạn đã trả lời chính xác!</p>
                  ) : (
                    <p className="text-rose-800 font-semibold">
                      Đáp án chưa chính xác, hãy chú ý nhé!
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* THANH ĐIỀU KHIỂN DƯỚI */}
            <div className="h-14 bg-[#dfd7c8] border-t border-[#a89f8d] px-2 sm:px-3.5 flex items-center justify-between shrink-0 gap-1 sm:gap-2">
              <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowQuestionPalette(true)}
                  className="h-9 sm:h-10 px-2 sm:px-3.5 bg-[#fbf8f1] hover:bg-white text-gray-900 text-xs sm:text-sm font-sans font-bold rounded-xs border-2 border-[#6d6657] flex items-center gap-1.5 transition-colors duration-200 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <LayoutGrid className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#0f3d75] shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Bảng câu hỏi</span>
                  <span className="sm:hidden inline">Bảng</span>
                </button>

                <div className="flex items-center gap-1 sm:gap-2">
                  {["A", "B", "C", "D"].map((letter, idx) => {
                    const opt = currentQuestion.options[idx];
                    if (!opt) return null;
                    const isSelected = currentAnsId === opt.id;

                    return (
                      <button
                        key={letter}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => handleSelectOption(opt.id)}
                        title={`Chọn đáp án ${letter}`}
                        className={cn(
                          "w-9 sm:w-12 md:w-14 h-9 sm:h-10 md:h-11 rounded-xs font-sans font-black text-sm sm:text-base md:text-lg border-2 transition-colors duration-200 flex items-center justify-center shrink-0 cursor-pointer",
                          isSelected
                            ? "bg-[#0f3d75] text-white border-[#082242] ring-2 ring-blue-400"
                            : "bg-[#fbf8f1] text-black border-[#6d6657] hover:bg-white"
                        )}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                <button
                  type="button"
                  disabled={currentQuestionIndex === 0}
                  onClick={() => setCurrentQuestionIndex((prev) => Math.max(0, prev - 1))}
                  aria-label="Câu trước"
                  className="h-9 sm:h-10 px-2 sm:px-3 bg-[#fbf8f1] hover:bg-white text-gray-900 text-xs sm:text-sm font-sans font-bold rounded-xs border-2 border-[#6d6657] disabled:opacity-40 flex items-center gap-1 transition-colors duration-200 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Câu trước</span>
                </button>
                <button
                  type="button"
                  disabled={currentQuestionIndex === questions.length - 1}
                  onClick={() =>
                    setCurrentQuestionIndex((prev) => Math.min(questions.length - 1, prev + 1))
                  }
                  aria-label="Câu sau"
                  className="h-9 sm:h-10 px-2 sm:px-3 bg-[#0f3d75] hover:bg-[#1a569d] text-white text-xs sm:text-sm font-sans font-bold rounded-xs border-2 border-[#082242] flex items-center gap-1 disabled:opacity-40 transition-colors duration-200 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <span className="hidden sm:inline">Câu sau</span>
                  <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </main>
        </div>

        {/* Mobile Student Info Drawer */}
        {showMobileStudentInfo && (
          <div
            className="fixed inset-0 z-50 md:hidden flex flex-col justify-end bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Thông tin thí sinh và lưu bài"
          >
            <div className="fixed inset-0" onClick={() => setShowMobileStudentInfo(false)} />
            <div className="relative w-full max-h-[85vh] bg-[#dfd7c8] border-t border-[#8c8474] rounded-t-2xl shadow-2xl z-10 flex flex-col overflow-hidden">
              <div className="bg-[#0a192f] text-[#ffea00] px-4 py-2.5 flex items-center justify-between">
                <span className="font-bold text-xs">THÔNG TIN THÍ SINH & LƯU BÀI</span>
                <button
                  type="button"
                  aria-label="Đóng thông tin thí sinh"
                  onClick={() => setShowMobileStudentInfo(false)}
                  className="text-white hover:text-gray-200 p-1 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <div className="overflow-y-auto flex-1 p-2">{renderStudentCard(true)}</div>
            </div>
          </div>
        )}

        {/* Modal Bảng câu hỏi (iTest) */}
        {showQuestionPalette && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Danh sách câu hỏi"
          >
            <div className="fixed inset-0" onClick={() => setShowQuestionPalette(false)} />
            <div className="relative z-10 w-full max-w-xl bg-[#dfd7c8] rounded-xs shadow-2xl border-2 border-[#6d6657] overflow-hidden flex flex-col max-h-[85vh]">
              <div className="bg-[#0a192f] text-[#ffea00] px-3.5 py-2.5 flex items-center justify-between border-b-2 border-[#6d6657]">
                <div className="flex items-center gap-2 font-bold font-sans text-xs sm:text-sm min-w-0">
                  <LayoutGrid className="w-4 h-4 text-[#ffea00] shrink-0" aria-hidden="true" />
                  <span className="truncate font-mono tabular-nums">
                    DANH SÁCH CÂU HỎI ({answeredCount}/{questions.length} ĐÃ LÀM)
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Đóng bảng câu hỏi"
                  onClick={() => setShowQuestionPalette(false)}
                  className="text-gray-200 hover:text-white p-1 hover:bg-white/10 rounded-xs cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-3.5 overflow-y-auto flex-1 bg-[#fcf9f0]">
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-2 font-sans">
                  {questions.map((q, idx) => {
                    const isAnswered = !!answers[q.id];
                    const isCurrent = currentQuestionIndex === idx;
                    const isFlagged = !!flaggedQuestions[q.id];

                    let colorClass =
                      "bg-[#fbf8f1] text-gray-900 border-[#aba18e] hover:bg-[#ede7da]";
                    if (isAnswered) {
                      colorClass = "bg-[#0f3d75] text-white border-[#082242] font-bold";
                    }
                    if (isCurrent) {
                      colorClass += " ring-2 ring-amber-500 font-black";
                    }

                    return (
                      <button
                        key={q.id}
                        type="button"
                        aria-label={`Câu hỏi ${idx + 1}${isFlagged ? " (Đã lưu)" : ""}`}
                        onClick={() => {
                          setCurrentQuestionIndex(idx);
                          setShowQuestionPalette(false);
                        }}
                        className={cn(
                          "h-9 rounded-xs border flex items-center justify-center text-xs font-mono tabular-nums relative font-medium transition-colors duration-200 cursor-pointer",
                          colorClass
                        )}
                      >
                        {idx + 1}
                        {isFlagged && (
                          <span
                            aria-hidden="true"
                            className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-500 text-white rounded-full flex items-center justify-center"
                          >
                            <Flag className="w-2 h-2 fill-current" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 bg-[#dfd7c8] border-t border-[#aba18e] flex flex-wrap items-center justify-between gap-2 text-xs text-gray-900 font-sans">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-3.5 h-3.5 bg-[#0f3d75] rounded-xs border border-[#082242]" />
                    <span>Đã làm</span>
                  </div>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-3.5 h-3.5 bg-[#fbf8f1] border border-[#aba18e] rounded-xs" />
                    <span>Chưa làm</span>
                  </div>
                  <div className="flex items-center gap-1.5 whitespace-nowrap">
                    <span className="w-3.5 h-3.5 bg-amber-500 rounded-xs" />
                    <span>Đã lưu</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuestionPalette(false)}
                  className="px-3.5 py-1.5 bg-[#475569] hover:bg-[#334155] text-white font-bold rounded-xs text-xs transition-colors duration-200 cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Lightbox Modal phóng to ảnh (iTest) */}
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
                  aria-label="Đóng hình ảnh phóng to"
                  onClick={() => setZoomedImage(null)}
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

  // =========================================================================
  // GIAO DIỆN 2: OPENQUIZ HIỆN ĐẠI (2026 MINIMALIST SAAS)
  // =========================================================================
  const flaggedCount = Object.values(flaggedQuestions).filter(Boolean).length;

  const renderModernNavigator = (isModal = false) => (
    <div className="flex flex-col h-full">
      <div className="p-4 md:p-5 border-b border-border flex items-center justify-between gap-2 bg-card shrink-0">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-foreground truncate">Bảng câu hỏi</h2>
          <p className="text-[11px] font-mono tabular-nums text-muted-foreground mt-0.5">
            {answeredCount}/{questions.length} đã trả lời
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPractice && answeredCount > 0 && (
            <button
              type="button"
              onClick={async () => {
                setClearing(true);
                try {
                  const wrongIndices: number[] = [];
                  questions.forEach((q, idx) => {
                    const ansId = answers[q.id];
                    if (ansId) {
                      const opt = q.options.find((o) => o.id === ansId);
                      if (!opt || !isOptionCorrect(opt.is_correct)) {
                        wrongIndices.push(idx);
                      }
                    }
                  });

                  if (wrongIndices.length === 0) {
                    alert("Tất cả câu trả lời hiện tại đều đúng, không có câu sai cần làm lại!");
                    return;
                  }

                  await clearWrongAnswers();

                  if (wrongIndices.length > 0) {
                    setCurrentQuestionIndex(wrongIndices[0]);
                  }
                  if (isModal) setShowMobilePaletteModern(false);
                } catch (e) {
                  console.error("Lỗi xóa câu sai:", e);
                  alert("Có lỗi khi làm mới các câu sai. Vui lòng thử lại.");
                } finally {
                  setClearing(false);
                }
              }}
              disabled={clearing}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/15 border border-amber-500/25 transition-colors duration-200 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {clearing ? "Đang lọc..." : "Làm lại câu sai"}
            </button>
          )}

          {isModal && (
            <button
              type="button"
              aria-label="Đóng bảng câu hỏi"
              onClick={() => setShowMobilePaletteModern(false)}
              className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto min-h-0 p-4 md:p-5 scrollbar-hide">
        <div className="grid grid-cols-5 gap-2">
          {questions.map((q, idx) => {
            const isAnswered = !!answers[q.id];
            let isCorrect = false;
            let isWrong = false;

            if (isPractice && isAnswered) {
              const selectedOpt = q.options.find((o) => o.id === answers[q.id]);
              if (selectedOpt && isOptionCorrect(selectedOpt.is_correct)) {
                isCorrect = true;
              } else {
                isWrong = true;
              }
            }

            return (
              <QuestionGridButton
                key={q.id}
                idx={idx}
                isCurrent={currentQuestionIndex === idx}
                isAnswered={isAnswered}
                isCorrect={isCorrect}
                isWrong={isWrong}
                isFlagged={!!flaggedQuestions[q.id]}
                onSelect={(selectedIdx) => {
                  setCurrentQuestionIndex(selectedIdx);
                  if (isModal) setShowMobilePaletteModern(false);
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Navigator Footer Stats */}
      <div className="p-4 border-t border-border bg-card grid grid-cols-3 gap-2 shrink-0">
        <div className="p-2.5 rounded-xl bg-secondary/50 border border-border/70 text-center">
          <span className="text-muted-foreground text-[10px] font-mono uppercase tracking-wider block">
            Đã làm
          </span>
          <span className="text-foreground font-mono font-bold text-base tabular-nums">
            {answeredCount}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 text-center">
          <span className="text-amber-700 dark:text-amber-300 text-[10px] font-mono uppercase tracking-wider block">
            Đánh dấu
          </span>
          <span className="text-amber-700 dark:text-amber-300 font-mono font-bold text-base tabular-nums">
            {flaggedCount}
          </span>
        </div>
        <div className="p-2.5 rounded-xl bg-secondary/50 border border-border/70 text-center">
          <span className="text-muted-foreground text-[10px] font-mono uppercase tracking-wider block">
            Còn lại
          </span>
          <span className="text-foreground font-mono font-bold text-base tabular-nums">
            {questions.length - answeredCount}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 flex flex-col bg-background text-foreground z-50 overflow-hidden font-sans">
      {/* Top Bar */}
      <header className="relative h-14 sm:h-16 shrink-0 bg-card/95 backdrop-blur-xs border-b border-border flex items-center px-3 sm:px-5 z-20">
        <div className="flex items-center justify-between w-full gap-2 min-w-0">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={handleExit}
              aria-label="Thoát về trang chủ"
              className="p-2 -ml-1 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors duration-200 shrink-0 cursor-pointer"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="min-w-0 flex-1">
              <h1 className="font-semibold text-sm sm:text-base text-foreground tracking-tight truncate">
                {quizInfo?.title ? quizInfo.title : `Đang làm bài #${id}`}
              </h1>
              {quizInfo?.category && (
                <p className="hidden sm:block text-[11px] text-muted-foreground truncate">
                  {quizInfo.category}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Âm thanh */}
            <button
              type="button"
              aria-pressed={soundOn}
              aria-label={soundOn ? "Tắt âm thanh hiệu ứng" : "Bật âm thanh hiệu ứng"}
              onClick={handleToggleSound}
              title={soundOn ? "Tắt âm thanh hiệu ứng" : "Bật âm thanh hiệu ứng"}
              className="w-9 h-9 rounded-xl border border-border bg-card hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer inline-flex items-center justify-center shrink-0"
            >
              {soundOn ? (
                <Volume2 className="w-4 h-4 text-primary" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
              )}
            </button>

            {/* Tự chuyển câu */}
            <button
              type="button"
              aria-pressed={autoNextDelay > 0}
              onClick={() => {
                const nextDelay =
                  autoNextDelay === 0 ? 1 : autoNextDelay === 1 ? 2 : autoNextDelay === 2 ? 3 : 0;
                setAutoNextDelay(nextDelay);
                try {
                  localStorage.setItem("openquiz_auto_next_delay", String(nextDelay));
                } catch {}
              }}
              title="Bấm để bật hoặc thay đổi thời gian tự động chuyển sang câu tiếp theo"
              className={cn(
                "inline-flex items-center gap-1 px-2.5 h-9 rounded-xl border text-xs font-medium transition-colors duration-200 cursor-pointer select-none whitespace-nowrap shrink-0",
                autoNextDelay > 0
                  ? "border-primary/35 bg-primary/10 text-primary font-semibold"
                  : "border-border bg-card text-muted-foreground hover:text-foreground hover:bg-secondary"
              )}
            >
              <Zap className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Tự chuyển:</span>
              <span className="font-mono tabular-nums">
                {autoNextDelay > 0 ? `${autoNextDelay}s` : "Tắt"}
              </span>
            </button>

            {/* Đổi sang iTest */}
            <button
              type="button"
              onClick={() => setTheme("itest")}
              title="Chuyển sang giao diện mô phỏng phòng thi iTest của trường"
              className="inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl border border-border bg-card hover:bg-secondary text-foreground font-medium text-xs transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Monitor className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Chuẩn iTest</span>
            </button>

            {/* Chia sẻ */}
            <button
              type="button"
              onClick={handleShareQuiz}
              aria-label="Sao chép link làm bài"
              title="Sao chép link làm bài gửi bạn bè"
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 h-9 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedShare ? (
                <>
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-emerald-700 dark:text-emerald-300 font-semibold hidden lg:inline">
                    Đã copy!
                  </span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span className="hidden lg:inline">Chia sẻ</span>
                </>
              )}
            </button>

            <QuizTimer />

            <button
              type="button"
              onClick={() => handleSubmit()}
              disabled={submitting}
              aria-label="Nộp bài thi"
              className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-3 sm:px-4 h-9 text-xs sm:text-sm rounded-xl transition-colors duration-200 disabled:opacity-50 disabled:pointer-events-none cursor-pointer whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Đang nộp...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Nộp bài</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div
          className="absolute bottom-0 left-0 right-0 h-0.5 bg-secondary overflow-hidden"
          role="progressbar"
          aria-label="Tiến độ làm bài"
          aria-valuenow={Math.round(progressPercentage)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full bg-primary origin-left transition-transform duration-300 ease-out"
            style={{ transform: `scaleX(${progressPercentage / 100})` }}
          />
        </div>
      </header>

      <div className="flex-1 flex flex-col md:flex-row overflow-hidden relative">
        {/* LEFT/CENTER: Question Area */}
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-6 md:p-8 lg:p-10 relative z-10 scrollbar-hide pb-24 md:pb-10">
          <div
            key={currentQuestion.id}
            className="max-w-3xl xl:max-w-4xl mx-auto flex flex-col min-h-full animate-slide-up motion-reduce:animate-none"
          >
            {/* Question Meta & Action Chips */}
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-foreground whitespace-nowrap mr-1">
                  Câu {currentQuestionIndex + 1} / {questions.length}
                </span>

                <button
                  type="button"
                  aria-pressed={!!flaggedQuestions[currentQuestion.id]}
                  onClick={toggleFlagCurrent}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium border transition-colors duration-200 cursor-pointer whitespace-nowrap",
                    flaggedQuestions[currentQuestion.id]
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/35"
                      : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                  )}
                  title="Đánh dấu xem lại trong phiên thi hiện tại (Phím F)"
                >
                  <Flag
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      flaggedQuestions[currentQuestion.id] && "fill-amber-500 text-amber-500"
                    )}
                    aria-hidden="true"
                  />
                  <span>{flaggedQuestions[currentQuestion.id] ? "Đã lưu" : "Lưu sau"}</span>
                </button>

                <button
                  type="button"
                  aria-pressed={bookmarkedIds.includes(currentQuestion.id)}
                  onClick={() => handleToggleBookmark(currentQuestion.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium border transition-colors duration-200 cursor-pointer whitespace-nowrap",
                    bookmarkedIds.includes(currentQuestion.id)
                      ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/35"
                      : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                  )}
                  title="Lưu câu hỏi này vào Sổ tay câu khó vĩnh viễn"
                >
                  <Bookmark
                    className={cn(
                      "w-3.5 h-3.5 shrink-0",
                      bookmarkedIds.includes(currentQuestion.id) && "fill-amber-500 text-amber-500"
                    )}
                    aria-hidden="true"
                  />
                  <span>
                    {bookmarkedIds.includes(currentQuestion.id) ? "Đã lưu sổ tay" : "Sổ tay"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAiModalMode("mnemonic");
                    setShowAskAI(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-medium border transition-colors duration-200 cursor-pointer bg-card text-foreground border-border hover:bg-secondary whitespace-nowrap"
                  title="Xem mẹo nhớ nhanh 3 giây & từ khóa ghi nhớ"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  <span>Mẹo nhớ</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAiModalMode("explain");
                    setShowAskAI(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-xs font-semibold border transition-colors duration-200 cursor-pointer bg-primary/10 text-primary border-primary/25 hover:bg-primary/15 whitespace-nowrap"
                  title="Hỏi AI giải thích hoặc kiểm tra đáp án"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Hỏi AI</span>
                </button>
              </div>

              <span className="bg-secondary px-2.5 py-1 rounded-lg border border-border text-foreground font-mono font-semibold text-xs tabular-nums whitespace-nowrap shrink-0">
                1 Điểm
              </span>
            </div>

            {/* Question Card */}
            <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 md:p-8 mb-4 sm:mb-5 shrink-0">
              <h2 className="text-[17px] sm:text-[19px] md:text-[21px] font-semibold leading-[1.6] text-foreground break-words">
                <FormattedText text={currentQuestion.question_text} />
              </h2>

              {Boolean(currentQuestionImage) && (
                <div className="mt-5 pt-4 border-t border-border/70 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setZoomedImage(currentQuestionImage)}
                    aria-label="Phóng to hình ảnh minh họa câu hỏi"
                    className="group max-w-full sm:max-w-xl rounded-xl overflow-hidden border border-border bg-secondary/30 p-2 transition-colors duration-200 hover:border-primary/50 cursor-zoom-in text-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentQuestionImage!}
                      alt="Hình minh họa câu hỏi"
                      className="max-h-72 sm:max-h-80 min-h-[120px] w-auto rounded-lg object-contain mx-auto"
                    />
                    <span className="text-xs text-muted-foreground mt-2 flex items-center justify-center gap-1.5 group-hover:text-primary transition-colors duration-200">
                      <Maximize2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                      <span>Bấm vào hình để phóng to chi tiết</span>
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Options */}
            <div className="space-y-2.5 sm:space-y-3" role="group" aria-label="Các phương án trả lời">
              {currentQuestion.options.map((option, idx) => {
                const isSelected = answers[currentQuestion.id] === option.id;
                const hasAnswered = !!answers[currentQuestion.id];
                const letters = ["A", "B", "C", "D", "E", "F"];
                const letter = letters[idx] || String(idx + 1);

                let boxClass =
                  "border-border bg-card hover:border-primary/45 hover:bg-secondary/45";
                let iconClass =
                  "bg-secondary text-muted-foreground border border-border group-hover:border-primary/30 group-hover:text-primary";
                let textClass = "text-foreground";

                if (isSelected) {
                  boxClass = "border-primary bg-primary/[0.06]";
                  iconClass = "bg-primary text-primary-foreground border border-primary";
                  textClass = "text-foreground font-medium";
                }

                if (isPractice && hasAnswered) {
                  const isCorrect = isOptionCorrect(option.is_correct);
                  if (isCorrect) {
                    boxClass = "border-emerald-500/60 bg-emerald-500/10";
                    iconClass = "bg-emerald-600 text-white border border-emerald-600 font-semibold";
                    textClass = "text-emerald-900 dark:text-emerald-200 font-semibold";
                  } else if (isSelected && !isCorrect) {
                    boxClass = "border-rose-500/60 bg-rose-500/10";
                    iconClass = "bg-rose-600 text-white border border-rose-600 font-semibold";
                    textClass = "text-rose-900 dark:text-rose-200 font-semibold";
                  } else {
                    boxClass = "border-border bg-secondary/30 opacity-60";
                    iconClass = "bg-secondary text-muted-foreground border border-border";
                    textClass = "text-muted-foreground";
                  }
                }

                return (
                  <button
                    key={option.id}
                    type="button"
                    disabled={isPractice && hasAnswered}
                    aria-pressed={isSelected}
                    onClick={() => (!isPractice || !hasAnswered) && handleSelectOption(option.id)}
                    className={cn(
                      "w-full text-left flex items-center p-3.5 sm:p-4 rounded-xl border transition-colors duration-200 group gap-3 sm:gap-3.5",
                      !isPractice || !hasAnswered ? "cursor-pointer" : "cursor-default",
                      boxClass
                    )}
                  >
                    <span
                      className={cn(
                        "w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-mono font-semibold transition-colors duration-200 shrink-0 text-xs sm:text-sm",
                        iconClass
                      )}
                    >
                      {letter}
                    </span>
                    <span
                      className={cn(
                        "text-[14px] sm:text-[15px] md:text-[16px] leading-relaxed break-words flex-1 min-w-0",
                        textClass
                      )}
                    >
                      <FormattedText text={cleanOptionPrefix(option.option_text)} />
                    </span>
                    <kbd
                      aria-hidden="true"
                      className="hidden md:inline-flex items-center text-[10px] font-mono font-semibold text-muted-foreground/70 group-hover:text-foreground px-1.5 py-0.5 rounded-md border border-border bg-secondary/60 shrink-0 transition-colors duration-200"
                    >
                      {letter}
                    </kbd>
                  </button>
                );
              })}
            </div>

            {/* Desktop Navigation Buttons */}
            <div className="hidden md:flex items-center justify-between pt-8 mt-auto gap-3">
              <button
                type="button"
                disabled={currentQuestionIndex === 0}
                onClick={() => setCurrentQuestionIndex((prev) => prev - 1)}
                className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl border border-border bg-card text-foreground text-sm font-semibold hover:bg-secondary transition-colors duration-200 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Câu trước</span>
              </button>
              <button
                type="button"
                disabled={currentQuestionIndex === questions.length - 1}
                onClick={() => setCurrentQuestionIndex((prev) => prev + 1)}
                className="inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors duration-200 disabled:opacity-35 disabled:pointer-events-none cursor-pointer"
              >
                <span>Câu sau</span>
                <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
          </div>
        </main>

        {/* Mobile Floating Bottom Bar */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 p-2.5 bg-card/95 backdrop-blur-xs border-t border-border flex items-center justify-between gap-2 z-30">
          <button
            type="button"
            onClick={() => setShowMobilePaletteModern(true)}
            className="inline-flex items-center gap-1.5 h-10 px-3 bg-secondary text-secondary-foreground rounded-xl text-xs font-semibold border border-border transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            <LayoutGrid className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span className="font-mono tabular-nums">
              {currentQuestionIndex + 1}/{questions.length}
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={currentQuestionIndex === 0}
              onClick={() => setCurrentQuestionIndex((prev) => prev - 1)}
              className="inline-flex items-center gap-1 h-10 px-3 rounded-xl border border-border bg-card text-foreground font-semibold text-xs disabled:opacity-35 transition-colors duration-200 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              disabled={currentQuestionIndex === questions.length - 1}
              onClick={() => setCurrentQuestionIndex((prev) => prev + 1)}
              className="inline-flex items-center gap-1 h-10 px-3.5 rounded-xl bg-primary text-primary-foreground font-semibold text-xs disabled:opacity-35 transition-colors duration-200 cursor-pointer"
            >
              <span>Sau</span>
              <ChevronRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* RIGHT: Question Navigator (Desktop only) */}
        <aside className="hidden md:flex md:w-[310px] lg:w-[324px] border-l border-border bg-card/70 flex-col shrink-0 z-20">
          {renderModernNavigator(false)}
        </aside>

        {/* Mobile Bottom Sheet Drawer */}
        {showMobilePaletteModern && (
          <div
            className="fixed inset-0 z-50 md:hidden flex flex-col justify-end bg-black/60 backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Bảng câu hỏi"
          >
            <div className="fixed inset-0" onClick={() => setShowMobilePaletteModern(false)} />
            <div className="relative w-full max-h-[80vh] bg-card border-t border-border rounded-t-2xl shadow-2xl z-10 flex flex-col overflow-hidden">
              {renderModernNavigator(true)}
            </div>
          </div>
        )}
      </div>

      {/* Tab-Switch Warning Modal */}
      {showWarningModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tab-warning-title"
        >
          <div className="bg-card border border-rose-500/45 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 text-center animate-scale-in motion-reduce:animate-none">
            <div
              className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-700 dark:text-rose-300 flex items-center justify-center mx-auto border border-rose-500/25"
              aria-hidden="true"
            >
              <ShieldAlert className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2
                id="tab-warning-title"
                className="text-lg font-bold text-rose-700 dark:text-rose-300"
              >
                Cảnh báo rời màn hình thi!
              </h2>
              <p className="text-sm text-foreground leading-relaxed">
                Hệ thống phát hiện bạn vừa chuyển tab hoặc thu nhỏ cửa sổ làm bài.
              </p>
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs font-semibold text-rose-700 dark:text-rose-300">
                Số lần phát hiện:{" "}
                <span className="text-base font-mono font-bold tabular-nums">{tabSwitchCount}</span>{" "}
                lần
              </div>
              <p className="text-xs text-muted-foreground">
                Vui lòng tập trung trên trang thi để kết quả được công nhận trung thực.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowWarningModal(false)}
              className="w-full h-10 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm rounded-xl transition-colors duration-200 cursor-pointer"
            >
              Tôi đã hiểu & Tiếp tục làm bài
            </button>
          </div>
        </div>
      )}

      {/* Lazy-loaded AskAIModal */}
      {showAskAI && (
        <AskAIModal
          isOpen={showAskAI}
          onClose={() => setShowAskAI(false)}
          questionText={currentQuestion.question_text}
          options={currentQuestion.options}
          initialMode={aiModalMode}
          correctOptionText={
            currentQuestion.options.find((o) => isOptionCorrect(o.is_correct))?.option_text
          }
          selectedOptionText={
            answers[currentQuestion.id]
              ? currentQuestion.options.find((o) => o.id === answers[currentQuestion.id])
                  ?.option_text
              : undefined
          }
          quizTitle={quizInfo?.title}
        />
      )}

      {/* Lightbox Modal phóng to ảnh câu hỏi */}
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
                aria-label="Đóng hình ảnh phóng to"
                onClick={() => setZoomedImage(null)}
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
