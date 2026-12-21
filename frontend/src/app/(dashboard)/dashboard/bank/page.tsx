"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  FileQuestion,
  Search,
  Loader2,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Eye,
  Trash2,
  X,
  CheckCircle2,
  Sparkles,
  Image as ImageIcon,
  LayoutGrid,
  List,
} from "lucide-react";
import api from "@/lib/axios";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { FormattedText, cleanInlineText, cleanOptionPrefix } from "@/components/quiz/FormattedText";

interface Option {
  id: number;
  option_text: string;
  is_correct?: boolean | number | string;
}

interface QuizSummary {
  id: number;
  title: string;
  user_id?: number;
}

interface Question {
  id: number;
  question_text: string;
  question_image?: string | null;
  explanation?: string | null;
  type: string;
  difficulty: "easy" | "medium" | "hard";
  points: number;
  quiz?: QuizSummary;
  options?: Option[];
}

const DIFFICULTY_FILTERS = [
  { val: "", label: "Tất cả" },
  { val: "easy", label: "Dễ" },
  { val: "medium", label: "TB" },
  { val: "hard", label: "Khó" },
] as const;

const LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

function getDifficultyColor(diff: string): string {
  switch (diff) {
    case "easy":
      return "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25";
    case "medium":
      return "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25";
    case "hard":
      return "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25";
    default:
      return "bg-secondary text-secondary-foreground border-border";
  }
}

function getDifficultyLabel(diff: string): string {
  switch (diff) {
    case "easy":
      return "Dễ";
    case "medium":
      return "Trung bình";
    case "hard":
      return "Khó";
    default:
      return diff;
  }
}

export default function QuestionBankPage() {
  const { user } = useAuthStore();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [selectedQuizId, setSelectedQuizId] = useState("");
  const [userQuizzes, setUserQuizzes] = useState<{ id: number; title: string }[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        search: debouncedSearch,
        difficulty,
        ...(selectedQuizId ? { quiz_id: selectedQuizId } : {}),
      });
      const { data } = await api.get(`/bank/questions?${params.toString()}`);
      if (data.success) {
        setQuestions(data.data.data as Question[]);
        setTotalPages(Number(data.data.last_page) || 1);
        setTotalItems(Number(data.data.total) || 0);
        if (Array.isArray(data.data.user_quizzes)) {
          setUserQuizzes(data.data.user_quizzes as { id: number; title: string }[]);
        }
      }
    } catch (error) {
      console.error("Error fetching questions:", error);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, difficulty, selectedQuizId]);

  useEffect(() => {
    fetchQuestions();
  }, [fetchQuestions]);

  // Close detail modal on Escape
  useEffect(() => {
    if (!activeQuestion) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveQuestion(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeQuestion]);

  const canDeleteQuestion = (q: Question): boolean => {
    if (user?.role === "admin") return true;
    if (!user?.id) return false;
    return !q.quiz || q.quiz.user_id === user.id;
  };

  const handleDeleteQuestion = async (id: number, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm("Bạn có chắc chắn muốn xóa câu hỏi này khỏi đề thi?")) return;

    setDeletingId(id);
    try {
      const { data } = await api.delete(`/questions/${id}`);
      if (data.success) {
        if (activeQuestion?.id === id) {
          setActiveQuestion(null);
        }
        fetchQuestions();
      }
    } catch {
      alert("Không thể xóa câu hỏi. Vui lòng thử lại.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5 pb-12">
      {/* 1. Command Header */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary">
              Ngân hàng dữ liệu
            </span>
            <span className="text-border" aria-hidden="true">
              •
            </span>
            <span className="text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground border border-border whitespace-nowrap">
              {totalItems} câu hỏi
            </span>
          </div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">
            Ngân hàng câu hỏi
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tra cứu, kiểm tra đáp án chi tiết và quản lý toàn bộ câu hỏi từ các bộ đề của bạn.
          </p>
        </div>

        {/* View Mode Switcher */}
        <div
          className="inline-flex items-center gap-1 bg-card p-1 rounded-xl border border-border self-start md:self-auto shrink-0"
          role="group"
          aria-label="Chế độ hiển thị"
        >
          <button
            type="button"
            aria-pressed={viewMode === "grid"}
            aria-label="Hiển thị dạng thẻ"
            onClick={() => setViewMode("grid")}
            title="Dạng thẻ Bento"
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap",
              viewMode === "grid"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Thẻ</span>
          </button>
          <button
            type="button"
            aria-pressed={viewMode === "table"}
            aria-label="Hiển thị dạng bảng"
            onClick={() => setViewMode("table")}
            title="Dạng bảng chi tiết"
            className={cn(
              "inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap",
              viewMode === "table"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <List className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Bảng</span>
          </button>
        </div>
      </header>

      {/* 2. Unified Filter Toolbar */}
      <section
        aria-label="Bộ lọc ngân hàng câu hỏi"
        className="rounded-2xl bg-card border border-border p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5"
      >
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 min-w-0">
          {/* Search Input */}
          <div className="relative flex-1 min-w-0 sm:max-w-sm">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              placeholder="Tìm kiếm nội dung câu hỏi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Tìm kiếm nội dung câu hỏi"
              className="w-full h-9 pl-9 pr-9 bg-background border border-border rounded-xl text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition-colors duration-200"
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

          {/* Filter by Quiz */}
          {userQuizzes.length > 0 && (
            <div className="inline-flex items-center gap-1.5 h-9 bg-background border border-border rounded-xl px-2.5 text-xs text-muted-foreground min-w-0">
              <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <select
                value={selectedQuizId}
                onChange={(e) => {
                  setSelectedQuizId(e.target.value);
                  setPage(1);
                }}
                aria-label="Lọc theo bộ đề"
                className="bg-transparent text-foreground font-medium focus:outline-none cursor-pointer pr-1 max-w-[220px] truncate w-full"
              >
                <option value="">Tất cả bộ đề ({userQuizzes.length})</option>
                {userQuizzes.map((quiz) => (
                  <option key={quiz.id} value={quiz.id}>
                    {quiz.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Difficulty Segmented Control */}
        <div
          className="inline-flex flex-wrap items-center gap-1 bg-secondary/70 p-1 rounded-xl border border-border/70 self-start lg:self-auto shrink-0"
          role="group"
          aria-label="Lọc theo độ khó"
        >
          {DIFFICULTY_FILTERS.map((d) => {
            const isActive = difficulty === d.val;
            return (
              <button
                key={d.val}
                type="button"
                aria-pressed={isActive}
                onClick={() => {
                  setDifficulty(d.val);
                  setPage(1);
                }}
                className={cn(
                  "h-7 px-3 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap",
                  isActive
                    ? "bg-card text-foreground border border-border"
                    : "text-muted-foreground hover:text-foreground border border-transparent"
                )}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Main Content: Grid or Table */}
      <section aria-label="Danh sách câu hỏi" aria-busy={loading}>
        {loading ? (
          <div className="bg-card border border-border rounded-2xl p-12 text-center">
            <Loader2
              className="w-7 h-7 animate-spin text-primary mx-auto mb-2.5"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-foreground">Đang tải ngân hàng câu hỏi...</p>
            <p className="text-xs text-muted-foreground mt-1">
              Trích xuất câu hỏi từ các bộ đề trắc nghiệm
            </p>
          </div>
        ) : questions.length === 0 ? (
          <div className="bg-card border border-dashed border-border rounded-2xl p-12 text-center flex flex-col items-center">
            <div
              className="w-12 h-12 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center mb-3.5"
              aria-hidden="true"
            >
              <FileQuestion className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-foreground">Không tìm thấy câu hỏi phù hợp</h2>
            <p className="text-muted-foreground text-xs sm:text-sm max-w-sm mt-1">
              Hãy thử tìm kiếm với từ khóa khác hoặc chuyển bộ lọc sang &quot;Tất cả bộ đề&quot;.
            </p>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {questions.map((q) => (
              <article
                key={q.id}
                className="group bg-card rounded-2xl border border-border hover:border-primary/40 p-4 sm:p-5 transition-colors duration-200 flex flex-col justify-between gap-3"
              >
                <div className="min-w-0">
                  {/* Card Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border whitespace-nowrap",
                        getDifficultyColor(q.difficulty)
                      )}
                    >
                      {getDifficultyLabel(q.difficulty)}
                    </span>

                    {q.quiz && (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] text-muted-foreground min-w-0 max-w-[180px]"
                        title={q.quiz.title}
                      >
                        <BookOpen className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
                        <span className="truncate font-medium">{q.quiz.title}</span>
                      </span>
                    )}
                  </div>

                  {/* Question Body */}
                  <h3 className="text-sm font-semibold leading-relaxed">
                    <button
                      type="button"
                      onClick={() => setActiveQuestion(q)}
                      className="text-left text-foreground group-hover:text-primary transition-colors duration-200 line-clamp-3 w-full cursor-pointer"
                    >
                      <FormattedText text={q.question_text} />
                    </button>
                  </h3>

                  {/* Question Image Preview */}
                  {q.question_image && (
                    <button
                      type="button"
                      onClick={() => setActiveQuestion(q)}
                      className="mt-2.5 w-full text-left rounded-xl overflow-hidden border border-border bg-secondary/40 p-1.5 flex items-center gap-2.5 hover:border-primary/40 transition-colors duration-200 cursor-pointer"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={q.question_image}
                        alt=""
                        width={48}
                        height={48}
                        className="w-12 h-12 rounded-lg object-cover bg-background shrink-0 border border-border/60"
                      />
                      <div className="min-w-0 text-xs">
                        <span className="font-semibold text-foreground inline-flex items-center gap-1">
                          <ImageIcon className="w-3 h-3 text-primary shrink-0" aria-hidden="true" />
                          <span>Có ảnh minh họa</span>
                        </span>
                        <span className="text-[11px] text-muted-foreground block truncate">
                          Bấm để xem phóng to
                        </span>
                      </div>
                    </button>
                  )}
                </div>

                {/* Card Footer */}
                <div className="pt-3 border-t border-border/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="bg-secondary px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-medium text-secondary-foreground border border-border/70 whitespace-nowrap">
                      {q.options?.length || 4} đáp án
                    </span>
                    <span className="bg-secondary px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-medium text-secondary-foreground border border-border/70 whitespace-nowrap">
                      {q.points || 1} đ
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveQuestion(q)}
                      className="h-7 px-2.5 rounded-lg bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold inline-flex items-center gap-1 transition-colors duration-200 cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Xem đáp án</span>
                    </button>

                    {canDeleteQuestion(q) && (
                      <button
                        type="button"
                        onClick={(e) => handleDeleteQuestion(q.id, e)}
                        disabled={deletingId === q.id}
                        aria-label="Xóa câu hỏi"
                        title="Xóa câu hỏi này"
                        className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors duration-200 disabled:opacity-50 cursor-pointer"
                      >
                        {deletingId === q.id ? (
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin text-destructive"
                            aria-hidden="true"
                          />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-secondary/60 border-b border-border">
                    <th
                      scope="col"
                      className="px-4 py-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground w-[48%]"
                    >
                      Nội dung câu hỏi
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground w-[22%]"
                    >
                      Thuộc bộ đề
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground w-[12%]"
                    >
                      Độ khó
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground w-[8%] text-center"
                    >
                      Điểm
                    </th>
                    <th
                      scope="col"
                      className="px-4 py-3 text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground w-[10%] text-right"
                    >
                      Chi tiết
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {questions.map((q) => (
                    <tr
                      key={q.id}
                      className="border-b border-border last:border-0 hover:bg-secondary/40 transition-colors duration-200 group"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-2 min-w-0">
                          <button
                            type="button"
                            onClick={() => setActiveQuestion(q)}
                            className="text-left text-sm font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors duration-200 flex-1 cursor-pointer"
                            title={cleanInlineText(q.question_text)}
                          >
                            <FormattedText text={q.question_text} />
                          </button>
                          {q.question_image && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary bg-primary/10 px-1.5 py-0.5 rounded-md border border-primary/20 shrink-0 mt-0.5 whitespace-nowrap"
                              title="Câu hỏi có ảnh minh họa"
                            >
                              <ImageIcon className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>Ảnh</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {q.quiz ? (
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground min-w-0">
                            <BookOpen className="w-3.5 h-3.5 shrink-0 text-primary" aria-hidden="true" />
                            <span className="truncate max-w-[180px]" title={q.quiz.title}>
                              {q.quiz.title}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium border whitespace-nowrap",
                            getDifficultyColor(q.difficulty)
                          )}
                        >
                          {getDifficultyLabel(q.difficulty)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span className="text-sm font-mono tabular-nums font-semibold text-foreground">
                          {q.points || 1}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveQuestion(q)}
                            aria-label="Xem chi tiết câu hỏi"
                            title="Xem đáp án & giải thích"
                            className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg transition-colors duration-200 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          </button>
                          {canDeleteQuestion(q) && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteQuestion(q.id, e)}
                              disabled={deletingId === q.id}
                              aria-label="Xóa câu hỏi"
                              title="Xóa câu hỏi này"
                              className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors duration-200 disabled:opacity-50 cursor-pointer"
                            >
                              {deletingId === q.id ? (
                                <Loader2
                                  className="w-4 h-4 animate-spin text-destructive"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* 4. Pagination Bar */}
      {totalPages > 1 && (
        <nav
          aria-label="Phân trang ngân hàng câu hỏi"
          className="rounded-2xl bg-card border border-border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-xs text-muted-foreground font-mono tabular-nums">
            Trang <span className="font-semibold text-foreground">{page}</span> / {totalPages} (
            {totalItems} câu)
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1 || loading}
              aria-label="Trang trước"
              className="h-8 px-3 inline-flex items-center gap-1 rounded-xl border border-border bg-background text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 text-xs font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages || loading}
              aria-label="Trang tiếp theo"
              className="h-8 px-3 inline-flex items-center gap-1 rounded-xl border border-border bg-background text-foreground hover:bg-secondary disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-200 text-xs font-semibold cursor-pointer"
            >
              <span>Sau</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}

      {/* 5. Question Detail Modal */}
      {activeQuestion && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setActiveQuestion(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="question-detail-title"
            className="w-full max-w-2xl bg-card rounded-2xl border border-border shadow-[var(--shadow-elevated)] overflow-hidden flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-border bg-secondary/40">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h2 id="question-detail-title" className="sr-only">
                  Chi tiết câu hỏi
                </h2>
                <span
                  className={cn(
                    "px-2.5 py-0.5 rounded-lg text-xs font-semibold border whitespace-nowrap",
                    getDifficultyColor(activeQuestion.difficulty)
                  )}
                >
                  Độ khó: {getDifficultyLabel(activeQuestion.difficulty)}
                </span>
                {activeQuestion.quiz && (
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1 min-w-0 max-w-[260px]">
                    <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span className="truncate">{activeQuestion.quiz.title}</span>
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveQuestion(null)}
                aria-label="Đóng chi tiết câu hỏi"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-5">
              <div>
                <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                  Câu hỏi
                </p>
                <div className="p-4 rounded-xl bg-secondary/50 border border-border text-foreground font-semibold text-base leading-relaxed">
                  <FormattedText text={activeQuestion.question_text} />
                </div>
              </div>

              {activeQuestion.question_image && (
                <div className="rounded-xl overflow-hidden border border-border bg-secondary/30 p-2.5 max-w-lg mx-auto flex justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activeQuestion.question_image}
                    alt="Ảnh minh họa câu hỏi"
                    className="max-h-72 max-w-full rounded-lg object-contain"
                  />
                </div>
              )}

              {activeQuestion.options && activeQuestion.options.length > 0 && (
                <div>
                  <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-muted-foreground mb-2.5 tabular-nums">
                    Các lựa chọn ({activeQuestion.options.length})
                  </p>
                  <div className="space-y-2">
                    {activeQuestion.options.map((opt, idx) => {
                      const isCorrect =
                        opt.is_correct === true ||
                        opt.is_correct === 1 ||
                        String(opt.is_correct) === "1";
                      return (
                        <div
                          key={opt.id || idx}
                          className={cn(
                            "flex items-start gap-3 p-3.5 rounded-xl border transition-colors",
                            isCorrect
                              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-900 dark:text-emerald-200"
                              : "bg-card border-border text-foreground"
                          )}
                        >
                          <div
                            className={cn(
                              "w-7 h-7 rounded-lg flex items-center justify-center text-xs font-mono font-bold shrink-0 mt-0.5",
                              isCorrect
                                ? "bg-emerald-600 text-white"
                                : "bg-secondary text-muted-foreground border border-border/70"
                            )}
                          >
                            {LETTERS[idx] || idx + 1}
                          </div>
                          <div className="flex-1 text-sm leading-relaxed pt-0.5 min-w-0">
                            <FormattedText text={cleanOptionPrefix(opt.option_text)} />
                          </div>
                          {isCorrect && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 rounded-md shrink-0 whitespace-nowrap">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Đáp án đúng</span>
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeQuestion.explanation && (
                <div className="p-4 rounded-xl bg-accent border border-primary/20 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-accent-foreground font-semibold text-xs uppercase tracking-wider">
                    <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Lời giải / Giải thích</span>
                  </div>
                  <div className="text-sm text-foreground leading-relaxed">
                    <FormattedText text={activeQuestion.explanation} />
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-border bg-secondary/40">
              {canDeleteQuestion(activeQuestion) ? (
                <button
                  type="button"
                  onClick={() => handleDeleteQuestion(activeQuestion.id)}
                  disabled={deletingId === activeQuestion.id}
                  className="inline-flex items-center gap-1.5 h-9 px-3 text-destructive hover:bg-destructive/10 rounded-xl text-xs font-semibold transition-colors duration-200 disabled:opacity-50 cursor-pointer"
                >
                  {deletingId === activeQuestion.id ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>Xóa câu hỏi này</span>
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => setActiveQuestion(null)}
                className="h-9 px-4 rounded-xl bg-primary text-primary-foreground font-semibold text-xs hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
