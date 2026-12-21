"use client";

import React, { useEffect, useState, useCallback } from "react";
import api from "@/lib/axios";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Trash2,
  Search,
  BookOpen,
  Edit3,
  Check,
  X,
  Sparkles,
  Printer,
  Lightbulb,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { FormattedText, cleanOptionPrefix } from "@/components/quiz/FormattedText";

interface BookmarkOption {
  id?: number;
  option_text?: string;
  is_correct?: boolean | number | string;
}

interface BookmarkItem {
  id: number;
  question_id: number;
  note?: string | null;
  quiz?: {
    id?: number;
    title?: string;
  } | null;
  question?: {
    question_text?: string;
    question_image?: string | null;
    explanation?: string | null;
    options?: BookmarkOption[];
  } | null;
}

export default function BookmarksPage() {
  const router = useRouter();
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const fetchBookmarks = useCallback(async (query: string) => {
    setLoading(true);
    try {
      const res = await api.get(`/bookmarks${query ? `?search=${encodeURIComponent(query)}` : ""}`);
      if (res.data?.success) {
        const list = res.data.data?.data || res.data.data || [];
        setBookmarks(Array.isArray(list) ? (list as BookmarkItem[]) : []);
      }
    } catch (err) {
      console.error("Lỗi tải bookmark", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchBookmarks(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, fetchBookmarks]);

  const handleToggleRemove = async (questionId: number) => {
    try {
      await api.post("/bookmarks/toggle", { question_id: questionId });
      setBookmarks((prev) => prev.filter((b) => b.question_id !== questionId));
    } catch (err) {
      console.error("Lỗi xóa bookmark", err);
    }
  };

  const handleStartEditNote = (bookmark: BookmarkItem) => {
    setEditingNoteId(bookmark.id);
    setNoteText(bookmark.note || "");
  };

  const handleSaveNote = async (bookmarkId: number) => {
    setSavingNote(true);
    try {
      await api.put(`/bookmarks/${bookmarkId}/note`, { note: noteText });
      setBookmarks((prev) => prev.map((b) => (b.id === bookmarkId ? { ...b, note: noteText } : b)));
      setEditingNoteId(null);
    } catch (err) {
      console.error("Lỗi lưu ghi chú", err);
    } finally {
      setSavingNote(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5 pb-12">
      {/* 1. Command Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-widest text-primary">
              Ôn tập trọng tâm
            </span>
            <span className="text-border" aria-hidden="true">
              •
            </span>
            <span className="text-xs font-mono font-medium tabular-nums px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground border border-border whitespace-nowrap">
              {bookmarks.length} câu đã lưu
            </span>
          </div>
          <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-foreground">
            Sổ tay câu hỏi khó
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Lưu giữ những câu hỏi hay nhầm lẫn và ghi chú mẹo nhớ trước ngày thi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          {bookmarks.length > 0 && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs sm:text-sm font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>In / Xuất PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => router.push("/dashboard/quizzes")}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Kho đề thi</span>
          </button>
        </div>
      </header>

      {/* 2. Search Bar */}
      <section aria-label="Tìm kiếm trong sổ tay" className="print:hidden">
        <div className="flex items-center gap-2.5 bg-card border border-border rounded-2xl px-3.5 py-2.5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20 transition-colors duration-200">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Tìm kiếm nội dung câu hỏi trong sổ tay"
            placeholder="Tìm kiếm nội dung câu hỏi trong sổ tay..."
            className="flex-1 min-w-0 bg-transparent border-none text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Xóa từ khóa tìm kiếm"
              className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>

      {/* 3. Bookmarks List */}
      <section aria-label="Danh sách câu hỏi đã lưu" aria-busy={loading}>
        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="p-5 rounded-2xl bg-card border border-border animate-pulse space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="h-5 bg-muted rounded-lg w-24" />
                  <div className="h-8 w-16 bg-muted rounded-lg" />
                </div>
                <div className="h-5 bg-muted rounded-md w-4/5" />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                  <div className="h-10 bg-muted rounded-xl w-full" />
                  <div className="h-10 bg-muted rounded-xl w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : bookmarks.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-center bg-card rounded-2xl border border-dashed border-border">
            <div
              className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-4 border border-amber-500/25"
              aria-hidden="true"
            >
              <Bookmark className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-bold text-foreground mb-1.5">
              {search ? "Không tìm thấy câu hỏi phù hợp" : "Sổ tay câu khó đang trống"}
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-5">
              {search
                ? "Hãy thử tìm kiếm với từ khóa khác."
                : "Trong lúc làm bài thi trắc nghiệm hoặc xem lại kết quả, hãy bấm biểu tượng Đánh dấu (Bookmark) để lưu câu hỏi khó vào đây ôn tập."}
            </p>
            <button
              type="button"
              onClick={() => router.push("/dashboard/quizzes")}
              className="h-9 px-4 bg-primary hover:bg-primary/90 text-primary-foreground text-xs sm:text-sm font-semibold rounded-xl transition-colors duration-200 cursor-pointer"
            >
              Bắt đầu làm bài thi
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {bookmarks.map((bm, index) => {
              const q = bm.question;
              const options = q?.options || [];
              const isEditing = editingNoteId === bm.id;
              const noteInputId = `bookmark-note-${bm.id}`;

              return (
                <article
                  key={bm.id}
                  className="p-4 sm:p-5 rounded-2xl bg-card border border-border hover:border-primary/30 transition-colors duration-200 space-y-3.5 print:break-inside-avoid"
                >
                  {/* Header row */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-xs font-mono font-bold tabular-nums px-2.5 py-0.5 rounded-lg bg-amber-500/10 text-amber-800 dark:text-amber-300 border border-amber-500/25 whitespace-nowrap">
                        Câu #{index + 1}
                      </span>
                      {bm.quiz?.title && (
                        <span
                          className="text-xs text-muted-foreground inline-flex items-center gap-1 min-w-0 max-w-xs sm:max-w-md"
                          title={bm.quiz.title}
                        >
                          <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                          <span className="truncate font-medium text-foreground">
                            {bm.quiz.title}
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 print:hidden">
                      <button
                        type="button"
                        onClick={() => handleStartEditNote(bm)}
                        aria-label={`Ghi chú cho câu hỏi ${index + 1}`}
                        title="Ghi chú mẹo nhớ"
                        className="h-8 px-2.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Ghi chú</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRemove(bm.question_id)}
                        aria-label={`Bỏ lưu câu hỏi ${index + 1} khỏi sổ tay`}
                        title="Bỏ lưu khỏi sổ tay"
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors duration-200 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Question Text */}
                  <h3 className="text-sm sm:text-base font-semibold text-foreground leading-relaxed">
                    <FormattedText text={q?.question_text || ""} />
                  </h3>

                  {/* Question Image */}
                  {q?.question_image && (
                    <div className="rounded-xl overflow-hidden border border-border bg-secondary/30 p-2.5 max-w-lg mx-auto flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={q.question_image}
                        alt="Ảnh minh họa câu hỏi"
                        className="max-h-64 max-w-full rounded-lg object-contain"
                      />
                    </div>
                  )}

                  {/* Options List */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                    {options.map((opt, optIdx) => {
                      const prefix = String.fromCharCode(65 + optIdx);
                      const isCorrect =
                        opt.is_correct === true ||
                        opt.is_correct === 1 ||
                        String(opt.is_correct) === "1";

                      return (
                        <div
                          key={opt.id || optIdx}
                          className={cn(
                            "flex items-start gap-2.5 p-3 rounded-xl border text-xs sm:text-sm",
                            isCorrect
                              ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-900 dark:text-emerald-200 font-semibold"
                              : "bg-secondary/40 border-border/80 text-muted-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "w-5 h-5 rounded-md flex items-center justify-center shrink-0 font-mono font-bold text-[11px] mt-0.5",
                              isCorrect
                                ? "bg-emerald-600 text-white"
                                : "bg-background text-muted-foreground border border-border/70"
                            )}
                          >
                            {prefix}
                          </span>
                          <span className="flex-1 min-w-0 leading-relaxed">
                            <FormattedText text={cleanOptionPrefix(opt.option_text || "")} />
                          </span>
                          {isCorrect && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/25 text-emerald-800 dark:text-emerald-300 shrink-0 whitespace-nowrap">
                              Đáp án đúng
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Explanation */}
                  {q?.explanation && (
                    <div className="p-3.5 rounded-xl bg-accent border border-primary/20 text-xs sm:text-sm text-foreground flex items-start gap-2.5">
                      <Sparkles
                        className="w-4 h-4 text-accent-foreground shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <strong className="text-accent-foreground text-xs uppercase tracking-wider block">
                          Lời giải chi tiết
                        </strong>
                        <FormattedText text={q.explanation} />
                      </div>
                    </div>
                  )}

                  {/* Note Editor / Display */}
                  {isEditing ? (
                    <div className="p-3.5 rounded-xl bg-secondary/50 border border-border space-y-2.5 print:hidden">
                      <label
                        htmlFor={noteInputId}
                        className="text-xs font-bold text-foreground inline-flex items-center gap-1.5"
                      >
                        <Edit3
                          className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                          aria-hidden="true"
                        />
                        <span>Ghi chú / Mẹo nhớ của bạn</span>
                      </label>
                      <textarea
                        id={noteInputId}
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder="Nhập mẹo ghi nhớ, lý do hay nhầm lẫn..."
                        className="w-full bg-card border border-border rounded-xl p-2.5 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary min-h-[72px]"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="h-8 px-3 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary rounded-xl transition-colors cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveNote(bm.id)}
                          disabled={savingNote}
                          className="h-8 px-3.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 transition-colors duration-200 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{savingNote ? "Đang lưu..." : "Lưu ghi chú"}</span>
                        </button>
                      </div>
                    </div>
                  ) : bm.note ? (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-foreground flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2 min-w-0">
                        <Lightbulb
                          className="w-4 h-4 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <span className="font-semibold text-amber-800 dark:text-amber-300 mr-1.5">
                            Ghi chú:
                          </span>
                          <span className="text-foreground/90">{bm.note}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleStartEditNote(bm)}
                        className="text-xs font-semibold text-amber-800 dark:text-amber-300 hover:underline shrink-0 cursor-pointer print:hidden"
                      >
                        Sửa
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
