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
  ArrowUpDown,
  Filter,
  FileQuestion,
  Printer,
  ShieldCheck,
  Pencil,
  Folder,
  X,
  Share2,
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
import { isQuizMatchingSearch, QuizItem } from "@/lib/quizRecommendations";

interface ManagedQuiz extends QuizItem {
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
    ...(raw as unknown as QuizItem),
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

type SortOption = "newest" | "questions" | "duration";

const getCacheKey = (userId: number | undefined, query: string, isViewAll: boolean) =>
  `cache_my_quizzes_${userId}_${isViewAll ? "all" : "mine"}_${query}`;

export default function MyQuizzesPage() {
  const { user } = useAuthStore();
  const router = useRouter();

  const [quizzes, setQuizzes] = useState<ManagedQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminViewAll, setAdminViewAll] = useState(false);

  const [selectedQuiz, setSelectedQuiz] = useState<ManagedQuiz | null>(null);
  const [printingQuiz, setPrintingQuiz] = useState<ManagedQuiz | null>(null);
  const [editingQuiz, setEditingQuiz] = useState<ManagedQuiz | null>(null);
  const [editInitialTab, setEditInitialTab] = useState<"questions" | "info">("questions");
  const [copiedQuizId, setCopiedQuizId] = useState<number | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [sortBy, setSortBy] = useState<SortOption>("newest");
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

  // Đọc cache ngay khi mount (0ms perceived load)
  useEffect(() => {
    try {
      const keys = Object.keys(sessionStorage).filter(
        (k) => k.startsWith("cache_my_quizzes_") && k.endsWith("_mine_")
      );
      if (keys.length > 0) {
        const cached = sessionStorage.getItem(keys[0]);
        if (cached) {
          const parsed = JSON.parse(cached) as Record<string, unknown>[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            setQuizzes(parsed.map(normalizeQuiz));
            setLoading(false);
          }
        }
      }
    } catch {
      // Ignore corrupt cache snapshot.
    }
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
    }, 350);
    return () => clearTimeout(handler);
  }, [search]);

  const fetchQuizzes = useCallback(
    async (isViewAll = adminViewAll) => {
      const cacheKey = getCacheKey(user?.id, "", isViewAll);

      try {
        const cached = sessionStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as Record<string, unknown>[];
          if (Array.isArray(parsed)) {
            setQuizzes(parsed.map(normalizeQuiz));
            setLoading(false);
          }
        }
      } catch {
        // Ignore corrupt cache snapshot.
      }

      try {
        const params = new URLSearchParams();
        if (user?.role === "admin" && isViewAll) {
          params.append("admin_all", "1");
        } else {
          params.append("mine", "1");
        }

        const { data } = await api.get(`/quizzes?${params.toString()}`);
        if (data.success) {
          const rawList = Array.isArray(data.data) ? data.data : data.data?.data;
          const list = Array.isArray(rawList)
            ? (rawList as Record<string, unknown>[]).map(normalizeQuiz)
            : [];
          setQuizzes(list);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify(rawList || []));
          } catch {
            // Ignore storage quota errors.
          }
        }
      } catch (error) {
        console.error("Lỗi tải đề thi của tôi", error);
      } finally {
        setLoading(false);
      }
    },
    [adminViewAll, user?.id, user?.role]
  );

  useEffect(() => {
    if (user) {
      fetchQuizzes(adminViewAll);
    }
  }, [adminViewAll, user, fetchQuizzes]);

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
        // Ignore category fetch errors.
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

    if (debouncedSearch.trim()) {
      result = result.filter((q) => isQuizMatchingSearch(q, debouncedSearch));
    }

    if (sortBy === "questions") {
      result.sort((a, b) => (b.total_questions || 0) - (a.total_questions || 0));
    } else if (sortBy === "duration") {
      result.sort((a, b) => (b.duration_minutes || 0) - (a.duration_minutes || 0));
    } else {
      result.sort((a, b) => b.id - a.id);
    }

    return result;
  }, [quizzes, selectedCategory, sortBy, debouncedSearch]);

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

  const clearMyQuizzesCache = () => {
    try {
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith("cache_my_quizzes_"))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // Ignore storage errors.
    }
  };

  const handleDeleteQuiz = async (e: React.MouseEvent, id: number, title: string) => {
    e.stopPropagation();
    if (window.confirm(`Bạn có chắc chắn muốn xóa bộ đề thi "${title}"?`)) {
      try {
        const { data } = await api.delete(`/quizzes/${id}`);
        if (data.success) {
          clearMyQuizzesCache();
          fetchQuizzes(adminViewAll);
        }
      } catch (error) {
        console.error("Lỗi khi xoá đề thi", error);
        alert("Xóa thất bại, vui lòng thử lại.");
      }
    }
  };

  const hasActiveFilters = search.trim() !== "" || selectedCategory !== "all";

  const clearAllFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setSelectedCategory("all");
  };

  return (
    <div className="space-y-5 pb-12">
      {/* 1. Command Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary">
              {user?.role === "admin" && adminViewAll ? "Chế độ quản trị" : "Không gian cá nhân"}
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
            Đề thi của tôi
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {user?.role === "admin" && adminViewAll
              ? "Toàn quyền kiểm soát, chỉnh sửa và quản lý tất cả đề thi trong hệ thống."
              : "Quản lý, chỉnh sửa và luyện tập với các bộ đề do chính bạn tạo hoặc tải lên."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {user?.role === "admin" && (
            <div
              className="inline-flex items-center bg-card border border-border rounded-xl p-1 gap-1"
              role="group"
              aria-label="Phạm vi hiển thị đề thi"
            >
              <button
                type="button"
                aria-pressed={!adminViewAll}
                onClick={() => setAdminViewAll(false)}
                className={cn(
                  "h-7 px-3 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap",
                  !adminViewAll
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Đề của tôi ({user.name})
              </button>
              <button
                type="button"
                aria-pressed={adminViewAll}
                onClick={() => setAdminViewAll(true)}
                className={cn(
                  "h-7 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-200 cursor-pointer whitespace-nowrap",
                  adminViewAll
                    ? "bg-rose-600 text-white"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Toàn hệ thống</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center justify-center gap-2 h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs sm:text-sm transition-colors duration-200 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Tạo / Import Đề thi</span>
          </button>
        </div>
      </header>

      {/* 2. Unified Filter Toolbar Card */}
      <section
        aria-label="Bộ lọc và tìm kiếm đề thi của tôi"
        className="rounded-2xl bg-card border border-border p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 min-w-0 sm:max-w-md">
            <Search
              className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm kiếm trong đề thi của tôi"
              placeholder="Tìm kiếm theo tên đề thi, từ khóa hoặc viết tắt..."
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

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1.5 h-9 bg-background border border-border rounded-xl px-2.5 text-xs text-muted-foreground min-w-0">
              <Folder className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Lọc theo danh mục đề thi"
                className="bg-transparent text-foreground font-semibold focus:outline-none cursor-pointer pr-1 max-w-[170px] truncate"
              >
                <option value="all">Tất cả môn học ({quizzes.length})</option>
                {categoryOptions.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name} {c.count ? `(${c.count})` : ""}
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
                aria-label="Sắp xếp theo thứ tự"
                className="bg-transparent text-foreground font-medium focus:outline-none cursor-pointer pr-1"
              >
                <option value="newest">Mới nhất</option>
                <option value="questions">Nhiều câu nhất</option>
                <option value="duration">Thời gian thi</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Pills */}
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
      </section>

      {/* 3. Quizzes Grid */}
      <section aria-label="Danh sách bộ đề cá nhân" aria-busy={loading}>
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="bg-card rounded-2xl border border-border overflow-hidden animate-pulse"
              >
                <div className="h-32 bg-muted" />
                <div className="p-4 space-y-3">
                  <div className="h-5 bg-muted rounded-lg w-24" />
                  <div className="h-5 bg-muted rounded-md w-3/4" />
                  <div className="h-4 bg-muted rounded-md w-1/2" />
                  <div className="pt-3 border-t border-border/60 flex justify-between items-center">
                    <div className="h-6 w-24 bg-muted rounded-full" />
                    <div className="h-8 w-24 bg-muted rounded-xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : processedQuizzes.length === 0 ? (
          <div className="text-center py-16 px-4 bg-card rounded-2xl border border-dashed border-border flex flex-col items-center justify-center">
            <div
              className="w-12 h-12 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center mb-4"
              aria-hidden="true"
            >
              <FileQuestion className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-foreground mb-1.5">
              {hasActiveFilters
                ? "Không tìm thấy bộ đề phù hợp"
                : user?.role === "admin" && adminViewAll
                ? "Chưa có đề thi nào trong hệ thống"
                : "Bạn chưa tải lên đề thi nào"}
            </h2>
            <p className="text-sm text-muted-foreground max-w-md mb-5">
              {search
                ? `Không có bộ đề nào khớp với từ khóa "${search}". Vui lòng thử từ khóa khác.`
                : hasActiveFilters
                ? "Không có bộ đề nào trong danh mục đã chọn. Hãy xóa bộ lọc để xem toàn bộ đề của bạn."
                : "Tải lên tài liệu Word (.docx) hoặc dán văn bản trắc nghiệm để hệ thống tự động nhận diện và tạo bộ đề cho riêng bạn."}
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
                <span>Tải lên bộ đề đầu tiên</span>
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
                  className="group relative flex flex-col bg-card rounded-2xl border border-border hover:border-primary/40 transition-colors duration-200 overflow-hidden"
                >
                  {/* Cover Area */}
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
                          title={
                            user?.role === "admin" && !isOwner
                              ? "Quản trị viên xóa đề thi này"
                              : "Xóa đề thi của bạn"
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                        {canManage && !quiz.category?.name ? (
                          <button
                            type="button"
                            onClick={() => setEditingQuiz(quiz)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium border border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15 transition-colors duration-200 cursor-pointer whitespace-nowrap"
                            title="Bộ đề này chưa có danh mục. Bấm vào đây để chọn danh mục ngay."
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

                        <span className="px-2 py-0.5 text-[10px] font-mono font-medium text-secondary-foreground bg-secondary border border-border rounded-md shrink-0 truncate max-w-[110px] whitespace-nowrap">
                          {isOwner ? "Của bạn" : quiz.author?.name || "Người dùng"}
                        </span>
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

                    {/* Footer */}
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
                        <span className="text-xs text-muted-foreground truncate max-w-[110px]">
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
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Xem và in đề thi ${quiz.title}`}
                          title="Xem & In đề thi ra giấy"
                          className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors duration-200 cursor-pointer"
                          onClick={() => setPrintingQuiz(quiz)}
                        >
                          <Printer className="w-4 h-4" aria-hidden="true" />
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
                              className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Share2 className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedQuiz(quiz)}
                          className="ml-0.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-xs transition-colors duration-200 cursor-pointer whitespace-nowrap"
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
          clearMyQuizzesCache();
          fetchQuizzes(adminViewAll);
        }}
      />

      {printingQuiz && (
        <PrintQuizModal
          isOpen={!!printingQuiz}
          quiz={printingQuiz}
          onClose={() => setPrintingQuiz(null)}
        />
      )}

      <EditQuizModal
        isOpen={!!editingQuiz}
        quiz={editingQuiz}
        initialTab={editInitialTab}
        onClose={() => setEditingQuiz(null)}
        onSuccess={() => {
          clearMyQuizzesCache();
          fetchQuizzes(adminViewAll);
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
