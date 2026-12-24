"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import api from "@/lib/axios";
import { useRouter } from "next/navigation";
import {
  Clock,
  CheckCircle2,
  FileUp,
  Trash2,
  Search,
  Play,
  BookOpen,
  GraduationCap,
  Sparkles,
  ArrowUpDown,
  Filter,
  FileQuestion,
  Printer,
  Pencil,
  Share2,
  Folder,
  Flag,
  X,
  Calendar,
  Image as ImageIcon,
} from "lucide-react";

import { QuizSettingsModal, QuizConfig } from "@/components/quiz/QuizSettingsModal";
import { ImportQuizModal } from "@/components/quiz/ImportQuizModal";
import { PrintQuizModal } from "@/components/quiz/PrintQuizModal";
import { EditQuizModal } from "@/components/quiz/EditQuizModal";
import { useAuthStore } from "@/store/authStore";
import { cn } from "@/lib/utils";
import { formatQuizUploadDate } from "@/lib/utils/time";
import {
  rankQuizzesBySchedule,
  RecommendedQuiz,
  isQuizMatchingSubject,
  isQuizMatchingSearch,
  ScheduleItem,
} from "@/lib/quizRecommendations";

interface ManagedQuiz extends RecommendedQuiz {
  duration_minutes: number;
  passing_score: number;
  visibility: "public" | "private";
  status: "draft" | "published";
  description?: string;
  cover_image?: string;
}

interface CategoryItem {
  id: number;
  name: string;
  quizzes_count?: number;
}

function getCoverImage(quiz: ManagedQuiz): string {
  if (quiz.cover_image) return quiz.cover_image;
  const text = `${quiz.title} ${quiz.category?.name || ""}`.toLowerCase();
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

function normalizeQuiz(raw: Record<string, unknown>): ManagedQuiz {
  return {
    ...(raw as unknown as RecommendedQuiz),
    duration_minutes: Number(raw.duration_minutes) || 60,
    passing_score: Number(raw.passing_score) || 80,
    visibility: raw.visibility === "private" ? "private" : "public",
    status: raw.status === "draft" ? "draft" : "published",
    description: typeof raw.description === "string" ? raw.description : undefined,
    cover_image: typeof raw.cover_image === "string" ? raw.cover_image : undefined,
    created_at: typeof raw.created_at === "string" ? raw.created_at : undefined,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : undefined,
  };
}

type SortOption = "recommended" | "newest" | "questions" | "duration";

export default function QuizzesPage() {
  const { user } = useAuthStore();
  const [quizzes, setQuizzes] = useState<ManagedQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const [selectedQuiz, setSelectedQuiz] = useState<ManagedQuiz | null>(null);
  const [printingQuiz, setPrintingQuiz] = useState<ManagedQuiz | null>(null);
  const [editingQuiz, setEditingQuiz] = useState<ManagedQuiz | null>(null);
  const [editInitialTab, setEditInitialTab] = useState<"questions" | "info">("questions");
  const [showImportModal, setShowImportModal] = useState(false);
  const [copiedQuizId, setCopiedQuizId] = useState<number | null>(null);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [studentMsv, setStudentMsv] = useState<string>("");
  const [activeSubjectFilter, setActiveSubjectFilter] = useState<string | null>(null);
  const [allCategories, setAllCategories] = useState<CategoryItem[]>([]);

  const handleShareQuiz = (quiz: ManagedQuiz) => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "https://openquiz-free.vercel.app";
    const url = `${origin}/play/${quiz.id}?mode=practice`;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedQuizId(quiz.id);
      setTimeout(() => setCopiedQuizId(null), 2500);
    }
  };

  // 1. Khôi phục tức thì từ bộ nhớ đệm (0ms Perceived Load)
  useEffect(() => {
    try {
      const cached = sessionStorage.getItem("openquiz_cached_quizzes");
      if (cached) {
        const parsed = JSON.parse(cached) as Record<string, unknown>[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQuizzes(parsed.map(normalizeQuiz));
          setLoading(false);
        }
      }
    } catch {
      // Ignore corrupt cache snapshot.
    }
  }, []);

  // Load schedule for personalized quiz recommendations
  useEffect(() => {
    const msv =
      user?.student_id ||
      (typeof window !== "undefined" ? localStorage.getItem("openquiz_saved_msv") || "" : "");
    setStudentMsv(msv);
    if (msv) {
      fetch(`/api/schedule?msv=${encodeURIComponent(msv)}`)
        .then((r) => r.json())
        .then((res) => {
          if (res.success && res.data?.schedules?.length > 0) {
            setSchedules(res.data.schedules as ScheduleItem[]);
            setSortBy("recommended");
          }
        })
        .catch((err) => console.warn("Lỗi tải lịch thi trong trang đề thi", err));
    }
  }, [user?.student_id]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("search") || "";
    if (q) {
      setSearch(q);
      setDebouncedSearch(q);
    }
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchQuizzes = useCallback(async () => {
    const hasCached =
      typeof window !== "undefined" && !!sessionStorage.getItem("openquiz_cached_quizzes");
    if (!hasCached) {
      setLoading(true);
    }
    try {
      // shortcut: client-side smart acronym search covers the 50 cached public quizzes; switch to server-side search if total exceeds 50
      const { data } = await api.get("/quizzes");
      if (data.success) {
        const rawList = Array.isArray(data.data) ? data.data : data.data?.data;
        const normalized = Array.isArray(rawList)
          ? (rawList as Record<string, unknown>[]).map(normalizeQuiz)
          : [];
        setQuizzes(normalized);
        try {
          sessionStorage.setItem("openquiz_cached_quizzes", JSON.stringify(rawList || []));
        } catch {
          // Ignore storage quota errors.
        }
      }
    } catch (error) {
      console.error("Lỗi tải danh sách đề thi", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQuizzes();
  }, [fetchQuizzes]);

  useEffect(() => {
    api
      .get("/categories")
      .then(({ data }) => {
        if (data?.success && Array.isArray(data.data)) {
          setAllCategories(data.data as CategoryItem[]);
        } else if (Array.isArray(data)) {
          setAllCategories(data as CategoryItem[]);
        }
      })
      .catch(() => {
        // Ignore category fetch error; fall back to quiz categories.
      });
  }, []);

  const categoryOptions = useMemo(() => {
    const map = new Map<string, { id?: number; name: string; count: number }>();
    allCategories.forEach((c) => {
      map.set(c.name.toLowerCase(), { id: c.id, name: c.name, count: c.quizzes_count || 0 });
    });
    quizzes.forEach((q) => {
      if (q.category?.name) {
        const key = q.category.name.toLowerCase();
        const existing = map.get(key);
        if (existing) {
          if (!existing.count) existing.count = 1;
        } else {
          map.set(key, { id: q.category.id, name: q.category.name, count: 1 });
        }
      }
    });
    return Array.from(map.values());
  }, [allCategories, quizzes]);

  const unclassifiedCount = useMemo(() => {
    return quizzes.filter((q) => !q.category || !q.category.name).length;
  }, [quizzes]);

  const processedQuizzes = useMemo(() => {
    let result = [...quizzes];

    if (selectedCategory !== "all") {
      if (selectedCategory === "unclassified") {
        result = result.filter((q) => !q.category || !q.category.name);
      } else {
        result = result.filter(
          (q) => q.category?.name?.toLowerCase() === selectedCategory.toLowerCase()
        );
      }
    }

    if (activeSubjectFilter) {
      result = result.filter((q) => isQuizMatchingSubject(q, activeSubjectFilter));
    }

    if (debouncedSearch.trim()) {
      result = result.filter((q) => isQuizMatchingSearch(q, debouncedSearch));
    }

    const annotated = rankQuizzesBySchedule(result, schedules) as ManagedQuiz[];

    if (sortBy === "recommended") {
      return annotated;
    } else if (sortBy === "questions") {
      return [...annotated].sort((a, b) => (b.total_questions || 0) - (a.total_questions || 0));
    } else if (sortBy === "duration") {
      return [...annotated].sort((a, b) => (b.duration_minutes || 0) - (a.duration_minutes || 0));
    } else {
      return [...annotated].sort((a, b) => b.id - a.id);
    }
  }, [quizzes, selectedCategory, activeSubjectFilter, debouncedSearch, sortBy, schedules]);

  const handleStartQuiz = (config: QuizConfig) => {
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

  const handleDeleteQuiz = async (e: React.MouseEvent, id: number, title: string) => {
    e.stopPropagation();
    if (window.confirm(`Bạn có chắc chắn muốn xóa đề thi "${title}"?`)) {
      try {
        const { data } = await api.delete(`/quizzes/${id}`);
        if (data.success) {
          fetchQuizzes();
        }
      } catch (error) {
        console.error("Lỗi khi xoá đề thi", error);
        alert("Xóa thất bại, vui lòng thử lại.");
      }
    }
  };

  const hasActiveFilters =
    search.trim() !== "" || selectedCategory !== "all" || activeSubjectFilter !== null;

  const clearAllFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedCategory("all");
    setActiveSubjectFilter(null);
  };

  return (
    <div className="space-y-5 pb-12">
      {/* 1. Command Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary">
              Kho đề công khai
            </span>
            <span className="text-border" aria-hidden="true">
              •
            </span>
            <span className="text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground border border-border whitespace-nowrap">
              {quizzes.length} bộ đề
            </span>
            {hasActiveFilters && (
              <span className="text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
                {processedQuizzes.length} kết quả
              </span>
            )}
          </div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">
            Danh sách đề thi
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Khám phá, tìm kiếm thông minh và luyện tập với toàn bộ kho đề thi trắc nghiệm.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowImportModal(true)}
          className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 shrink-0 cursor-pointer whitespace-nowrap self-start md:self-auto"
        >
          <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Import đề thi</span>
        </button>
      </header>

      {/* 2. Unified Filter Toolbar Card */}
      <section
        aria-label="Bộ lọc và tìm kiếm đề thi"
        className="rounded-2xl bg-card border border-border p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0 sm:max-w-md">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm kiếm theo tên đề thi hoặc từ viết tắt"
              placeholder="Tìm theo tên đề, môn học hoặc từ viết tắt (vd: QTM, CSDL)..."
              className="w-full h-9 bg-background border border-border rounded-xl pl-9 pr-9 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-colors duration-200"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Dropdown Controls */}
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 h-9 bg-background border border-border rounded-xl px-2.5 text-xs text-muted-foreground min-w-0">
              <Folder className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer pr-1 max-w-[170px] truncate"
                aria-label="Lọc theo danh mục đề thi"
              >
                <option value="all">Tất cả danh mục ({quizzes.length})</option>
                {categoryOptions.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name} {cat.count ? `(${cat.count})` : ""}
                  </option>
                ))}
                {unclassifiedCount > 0 && (
                  <option value="unclassified">Chưa phân loại ({unclassifiedCount})</option>
                )}
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 h-9 bg-background border border-border rounded-xl px-2.5 text-xs text-muted-foreground shrink-0">
              <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-transparent text-foreground font-medium focus:outline-none cursor-pointer pr-1"
                aria-label="Sắp xếp danh sách đề thi"
              >
                {schedules.length > 0 && <option value="recommended">Theo lịch thi</option>}
                <option value="newest">Mới nhất</option>
                <option value="questions">Nhiều câu nhất</option>
                <option value="duration">Thời lượng dài</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Quick Pills */}
        <div
          className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-border/70"
          role="group"
          aria-label="Lọc nhanh theo danh mục"
        >
          <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 shrink-0 mr-1 whitespace-nowrap">
            <Filter className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
            <span>Danh mục:</span>
          </span>
          <button
            type="button"
            aria-pressed={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
            className={cn(
              "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-200 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer border",
              selectedCategory === "all"
                ? "bg-primary text-primary-foreground border-primary font-semibold"
                : "bg-secondary/70 hover:bg-secondary text-muted-foreground hover:text-foreground border-border/70"
            )}
          >
            <span>Tất cả</span>
            <span
              className={cn(
                "text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md",
                selectedCategory === "all"
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-background/80 text-muted-foreground"
              )}
            >
              {quizzes.length}
            </span>
          </button>
          {categoryOptions.map((cat) => {
            const isSelected = selectedCategory.toLowerCase() === cat.name.toLowerCase();
            return (
              <button
                key={cat.name}
                type="button"
                aria-pressed={isSelected}
                onClick={() => setSelectedCategory(cat.name)}
                className={cn(
                  "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-200 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer border",
                  isSelected
                    ? "bg-primary text-primary-foreground border-primary font-semibold"
                    : "bg-secondary/70 hover:bg-secondary text-muted-foreground hover:text-foreground border-border/70"
                )}
              >
                <span className="truncate max-w-[160px]">{cat.name}</span>
                {cat.count > 0 && (
                  <span
                    className={cn(
                      "text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md",
                      isSelected
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-background/80 text-muted-foreground"
                    )}
                  >
                    {cat.count}
                  </span>
                )}
              </button>
            );
          })}
          {unclassifiedCount > 0 && (
            <button
              type="button"
              aria-pressed={selectedCategory === "unclassified"}
              onClick={() => setSelectedCategory("unclassified")}
              className={cn(
                "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-200 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer border",
                selectedCategory === "unclassified"
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : "bg-secondary/70 hover:bg-secondary text-muted-foreground hover:text-foreground border-border/70"
              )}
            >
              <span>Chưa phân loại</span>
              <span
                className={cn(
                  "text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-md",
                  selectedCategory === "unclassified"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-background/80 text-muted-foreground"
                )}
              >
                {unclassifiedCount}
              </span>
            </button>
          )}
        </div>

        {/* Student Exam Subject Quick-Filter Chips */}
        {schedules.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-border/70"
            role="group"
            aria-label="Lọc nhanh theo môn thi sắp tới"
          >
            <span className="text-[11px] font-semibold text-muted-foreground inline-flex items-center gap-1 shrink-0 mr-1 whitespace-nowrap">
              <GraduationCap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>Môn thi sắp tới:</span>
            </span>
            {schedules.map((s) => {
              const isActive = activeSubjectFilter === s.subject;
              return (
                <button
                  key={s.subject}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setActiveSubjectFilter(isActive ? null : s.subject)}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-xs font-medium transition-colors duration-200 whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer border",
                    isActive
                      ? "bg-amber-600 text-white border-amber-600 font-semibold"
                      : "bg-amber-500/10 hover:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/25"
                  )}
                  title={`Lọc đề thi môn ${s.subject}`}
                >
                  <span className="truncate max-w-[200px]">{s.subject}</span>
                  {s.status === "today" ? (
                    <span className="text-[10px] bg-rose-600 text-white px-1.5 py-0.5 rounded-md font-mono font-bold whitespace-nowrap">
                      Hôm nay
                    </span>
                  ) : s.countdownText ? (
                    <span className="text-[10px] font-mono opacity-85 whitespace-nowrap">
                      ({s.countdownText})
                    </span>
                  ) : null}
                </button>
              );
            })}
            {activeSubjectFilter && (
              <button
                type="button"
                onClick={() => setActiveSubjectFilter(null)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground underline whitespace-nowrap px-1.5 cursor-pointer"
              >
                Bỏ lọc môn
              </button>
            )}
          </div>
        )}
      </section>

      {/* 3. MSV Prompt Banner */}
      {!studentMsv && (
        <section
          aria-label="Gợi ý đồng bộ lịch thi"
          className="rounded-2xl bg-card border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-lg bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <GraduationCap className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-foreground">
                Cá nhân hóa theo lịch thi của bạn
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Nhập Mã sinh viên HUBT để hệ thống tự động ưu tiên các đề thi đúng môn sắp thi lên đầu danh sách.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard/settings")}
            className="h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shrink-0 self-start sm:self-auto transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            Cài đặt MSV
          </button>
        </section>
      )}

      {/* 4. Quizzes Grid / Loading / Empty States */}
      <section aria-label="Kết quả danh sách đề thi" aria-busy={loading}>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="animate-pulse flex flex-col bg-card rounded-2xl overflow-hidden border border-border"
              >
                <div className="h-32 bg-muted w-full" />
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-5 w-24 bg-muted rounded-lg" />
                    <div className="h-4 w-14 bg-muted rounded-md" />
                  </div>
                  <div className="h-5 bg-muted rounded-md w-4/5" />
                  <div className="h-4 bg-muted rounded-md w-full" />
                  <div className="h-4 bg-muted rounded-md w-2/3" />
                  <div className="pt-3 border-t border-border/60 flex justify-between items-center">
                    <div className="h-6 bg-muted rounded-full w-24" />
                    <div className="h-8 bg-muted rounded-xl w-24" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : processedQuizzes.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-card rounded-2xl border border-dashed border-border">
            <div
              className="w-12 h-12 bg-primary/10 border border-primary/20 rounded-xl flex items-center justify-center mb-4 text-primary"
              aria-hidden="true"
            >
              <BookOpen className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-foreground mb-1.5">
              {hasActiveFilters ? "Không tìm thấy đề thi phù hợp" : "Chưa có đề thi nào"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-sm mb-5">
              {search
                ? `Không có kết quả nào cho "${search}". Hãy thử từ khóa hoặc từ viết tắt khác.`
                : hasActiveFilters
                ? "Không có đề thi nào khớp với bộ lọc hiện tại. Hãy thử bỏ lọc để xem toàn bộ kho đề."
                : "Bạn chưa có bộ đề thi nào. Hãy tải lên file Word (.docx) hoặc dán văn bản để bắt đầu ôn thi."}
            </p>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={clearAllFilters}
                className="h-9 px-4 bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border rounded-xl text-xs sm:text-sm font-medium transition-colors duration-200 cursor-pointer"
              >
                Xóa tất cả bộ lọc
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-2 h-9 px-4 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl font-semibold text-xs sm:text-sm transition-colors duration-200 cursor-pointer"
              >
                <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Tạo đề thi đầu tiên</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {processedQuizzes.map((quiz) => {
              const coverImg = getCoverImage(quiz);
              const uploadDate = formatQuizUploadDate(quiz.created_at);
              const isOwner = Boolean(
                user?.id && (quiz.user_id === user.id || quiz.author?.id === user.id)
              );
              const canManage = user?.role === "admin" || isOwner;

              return (
                <article
                  key={quiz.id}
                  className={cn(
                    "group relative flex flex-col bg-card rounded-2xl border transition-colors duration-200 overflow-hidden",
                    quiz.isRecommended
                      ? "border-amber-500/40 hover:border-amber-500/70"
                      : "border-border hover:border-primary/40"
                  )}
                >
                  {/* Cover Area + Top Right Management Actions */}
                  <div className="relative h-32 w-full bg-muted border-b border-border/70 shrink-0 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setSelectedQuiz(quiz)}
                      aria-label={`Mở cài đặt luyện tập đề thi ${quiz.title}`}
                      className="block w-full h-full cursor-pointer text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverImg}
                        alt=""
                        width={480}
                        height={128}
                        className="w-full h-full object-cover"
                      />
                      <span
                        className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15 pointer-events-none"
                        aria-hidden="true"
                      />
                    </button>

                    {quiz.isRecommended && quiz.matchedSubject && (
                      <div className="absolute top-2.5 left-2.5 max-w-[calc(100%-5.5rem)] pointer-events-none">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-white bg-amber-700/95 rounded-lg whitespace-nowrap max-w-full">
                          <Sparkles className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                          <span className="truncate">Trùng môn: {quiz.matchedSubject.subject}</span>
                        </span>
                      </div>
                    )}

                    {canManage && (
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditInitialTab("info");
                            setEditingQuiz(quiz);
                          }}
                          className="p-1.5 bg-card/95 hover:bg-primary text-foreground hover:text-primary-foreground border border-border rounded-lg transition-colors duration-200 cursor-pointer"
                          aria-label={`Đổi ảnh nền bộ đề ${quiz.title}`}
                          title="Đổi ảnh nền & thông tin bộ đề"
                        >
                          <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditInitialTab("questions");
                            setEditingQuiz(quiz);
                          }}
                          className="p-1.5 bg-card/95 hover:bg-primary text-foreground hover:text-primary-foreground border border-border rounded-lg transition-colors duration-200 cursor-pointer"
                          aria-label={`Chỉnh sửa đề thi ${quiz.title}`}
                          title="Chỉnh sửa câu hỏi & thông tin"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteQuiz(e, quiz.id, quiz.title)}
                          className="p-1.5 bg-card/95 hover:bg-destructive text-foreground hover:text-destructive-foreground border border-border rounded-lg transition-colors duration-200 cursor-pointer"
                          aria-label={`Xóa đề thi ${quiz.title}`}
                          title={user?.role === "admin" ? "Quản trị viên xóa đề thi" : "Xóa đề thi của bạn"}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="min-w-0">
                      {/* Category & Ownership Row */}
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                        {canManage && !quiz.category?.name ? (
                          <button
                            type="button"
                            onClick={() => setEditingQuiz(quiz)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 transition-colors duration-200 cursor-pointer whitespace-nowrap"
                            title="Bộ đề này chưa có danh mục. Bấm để chọn danh mục ngay."
                          >
                            <Folder className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>+ Chọn danh mục</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCategory(
                                quiz.category?.name ? quiz.category.name : "unclassified"
                              )
                            }
                            className={cn(
                              "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border transition-colors duration-200 cursor-pointer whitespace-nowrap max-w-[180px]",
                              quiz.category?.name
                                ? "bg-primary/10 text-primary border-primary/20 hover:bg-primary/15"
                                : "bg-secondary text-muted-foreground border-border hover:text-foreground"
                            )}
                            title={`Lọc danh mục: ${quiz.category?.name || "Chưa phân loại"}`}
                          >
                            <Folder className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">
                              {quiz.category?.name || "Chưa phân loại"}
                            </span>
                          </button>
                        )}

                        {isOwner && (
                          <span className="px-2 py-0.5 text-[10px] font-mono font-medium text-secondary-foreground bg-secondary border border-border rounded-md shrink-0 whitespace-nowrap">
                            Của bạn
                          </span>
                        )}
                      </div>

                      <h3 className="text-[15px] font-semibold tracking-tight leading-snug mb-1">
                        <button
                          type="button"
                          onClick={() => setSelectedQuiz(quiz)}
                          title={quiz.title}
                          className="text-left text-foreground group-hover:text-primary transition-colors duration-200 line-clamp-1 w-full cursor-pointer"
                        >
                          {quiz.title}
                        </button>
                      </h3>

                      {quiz.isRecommended && quiz.matchedSubject && (
                        <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300 font-medium">
                          <span className="font-mono tabular-nums whitespace-nowrap">
                            Lịch thi: {quiz.matchedSubject.date} ({quiz.matchedSubject.time})
                          </span>
                          {quiz.matchedSubject.countdownText && (
                            <span className="px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/25 rounded-md text-[10px] font-mono font-semibold whitespace-nowrap">
                              {quiz.matchedSubject.countdownText}
                            </span>
                          )}
                        </div>
                      )}

                      <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed mb-3">
                        {quiz.description ||
                          "Bộ đề thi trắc nghiệm phục vụ luyện tập và củng cố kiến thức học phần."}
                      </p>

                      {/* Metadata Strip */}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-muted-foreground">
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <FileQuestion className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                          <span>{quiz.total_questions || 0} câu</span>
                        </span>
                        <span className="inline-flex items-center gap-1 whitespace-nowrap">
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{quiz.duration_minutes || 60}p</span>
                        </span>
                        {uploadDate && (
                          <time
                            dateTime={quiz.created_at || undefined}
                            title={`Tải lên lúc ${uploadDate.full}`}
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{uploadDate.short}</span>
                          </time>
                        )}
                        <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-medium ml-auto whitespace-nowrap">
                          Đạt {quiz.passing_score ? `${quiz.passing_score}%` : "80%"}
                        </span>
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-border/70 mt-auto">
                      <div className="flex items-center gap-2 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={quiz.author?.avatar || "/images/avatar-student.jpg"}
                          alt=""
                          width={24}
                          height={24}
                          className="w-6 h-6 rounded-full object-cover border border-border shrink-0 bg-muted"
                        />
                        <span className="text-xs text-muted-foreground truncate max-w-[104px]">
                          {quiz.author?.name || "OpenQuiz"}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {canManage && (
                          <button
                            type="button"
                            aria-label={`Chỉnh sửa câu hỏi trong ${quiz.title}`}
                            title="Chỉnh sửa câu hỏi trong đề thi"
                            className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-colors duration-200 cursor-pointer"
                            onClick={() => setEditingQuiz(quiz)}
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Xem và in đề thi ${quiz.title}`}
                          title="Xem & In đề thi ra giấy"
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors duration-200 cursor-pointer"
                          onClick={() => setPrintingQuiz(quiz)}
                        >
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Sao chép liên kết đề thi ${quiz.title}`}
                          title="Sao chép link làm bài gửi bạn bè"
                          className="p-1.5 text-muted-foreground hover:text-primary hover:bg-secondary rounded-lg transition-colors duration-200 cursor-pointer"
                          onClick={() => handleShareQuiz(quiz)}
                        >
                          {copiedQuizId === quiz.id ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <a
                          href={`mailto:contact.openquiz@gmail.com?subject=${encodeURIComponent(
                            `[Báo cáo vi phạm] Đề thi #${quiz.id} - ${quiz.title}`
                          )}&body=${encodeURIComponent(
                            `Kính gửi BQT OpenQuiz,\n\nTôi muốn báo cáo đề thi sau vì lý do vi phạm bản quyền / nội dung:\n- Tên đề: ${quiz.title}\n- ID: ${quiz.id}\n- Lý do chi tiết: \n\nXin cảm ơn!`
                          )}`}
                          aria-label={`Báo cáo vi phạm đề thi ${quiz.title}`}
                          title="Báo cáo vi phạm bản quyền hoặc nội dung không phù hợp"
                          className="p-1.5 text-muted-foreground hover:text-amber-700 dark:hover:text-amber-300 hover:bg-amber-500/10 rounded-lg transition-colors duration-200"
                        >
                          <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          onClick={() => setSelectedQuiz(quiz)}
                          className="ml-0.5 inline-flex items-center gap-1.5 h-8 bg-primary hover:bg-primary/90 text-primary-foreground px-3 rounded-xl text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap"
                        >
                          <span>Luyện tập</span>
                          <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modals */}
      <QuizSettingsModal
        isOpen={!!selectedQuiz}
        onClose={() => setSelectedQuiz(null)}
        quizId={selectedQuiz?.id}
        quizTitle={selectedQuiz?.title}
        totalQuestions={selectedQuiz?.total_questions || selectedQuiz?.questions_count}
        createdAt={selectedQuiz?.created_at}
        updatedAt={selectedQuiz?.updated_at}
        onConfirm={handleStartQuiz}
      />

      <ImportQuizModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onSuccess={() => {
          setShowImportModal(false);
          fetchQuizzes();
        }}
      />

      <PrintQuizModal
        isOpen={!!printingQuiz}
        onClose={() => setPrintingQuiz(null)}
        quiz={printingQuiz}
      />

      <EditQuizModal
        isOpen={!!editingQuiz}
        onClose={() => setEditingQuiz(null)}
        quiz={editingQuiz}
        initialTab={editInitialTab}
        onUpdated={() => {
          fetchQuizzes();
        }}
      />

      {copiedQuizId && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 bg-card border border-border rounded-2xl px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-foreground shadow-[var(--shadow-elevated)]"
        >
          <CheckCircle2
            className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
            aria-hidden="true"
          />
          <span>Đã copy link bài thi! Bạn bè bấm vào link sẽ vào thẳng bài này.</span>
        </div>
      )}
    </div>
  );
}
