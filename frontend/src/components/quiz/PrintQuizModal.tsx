"use client";

import React, { useEffect, useState } from "react";
import { X, Printer, Loader2, CheckCircle2, Eye, EyeOff } from "lucide-react";
import api from "@/lib/axios";
import { cn } from "@/lib/utils";
import { FormattedText, cleanOptionPrefix } from "@/components/quiz/FormattedText";

interface PrintQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  quiz: any;
}

export function PrintQuizModal({ isOpen, onClose, quiz }: PrintQuizModalProps) {
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAnswers, setShowAnswers] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !quiz?.id) return;

    const fetchQuestions = async () => {
      setLoading(true);
      setError(null);
      try {
        const { data } = await api.get(`/quizzes/${quiz.id}/questions`);
        if (data.success) {
          setQuestions(data.data || []);
        } else {
          setError("Không thể tải danh sách câu hỏi.");
        }
      } catch (err: any) {
        setError(err.response?.data?.message || "Lỗi khi lấy dữ liệu câu hỏi.");
      } finally {
        setLoading(false);
      }
    };

    fetchQuestions();
  }, [isOpen, quiz?.id]);

  if (!isOpen || !quiz) return null;

  const handlePrint = () => {
    window.print();
  };

  const letters = ["A", "B", "C", "D", "E", "F"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="print-quiz-modal-title"
    >
      <div
        className="w-full max-w-3xl bg-card rounded-2xl border border-border shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Controls Bar (hidden during print) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 px-4 py-3.5 border-b border-border bg-secondary/30 print:hidden shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
              <Printer className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 id="print-quiz-modal-title" className="font-semibold text-foreground text-sm sm:text-base truncate">
              In Đề Thi Ra Giấy
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Toggle show answers */}
            <button
              type="button"
              aria-pressed={showAnswers}
              onClick={() => setShowAnswers(!showAnswers)}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors duration-200 cursor-pointer whitespace-nowrap",
                showAnswers 
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" 
                  : "bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
              )}
            >
              {showAnswers ? (
                <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <EyeOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{showAnswers ? "Hiện đáp án" : "Đề trắng"}</span>
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              disabled={loading || questions.length === 0}
              className="flex items-center gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground px-3.5 py-1.5 rounded-xl font-semibold text-xs transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>In / PDF</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Content Viewport */}
        <div
          className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 md:p-8 bg-card text-foreground print:bg-white print:text-black"
          id="printable-exam-sheet"
          aria-busy={loading}
        >
          {loading ? (
            <div className="p-16 text-center" role="status">
              <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">Đang chuẩn bị bản in đề thi...</p>
            </div>
          ) : error ? (
            <div className="p-8 text-center rounded-xl bg-destructive/10 border border-destructive/20 text-destructive" role="alert">
              <p className="text-sm font-semibold">{error}</p>
            </div>
          ) : questions.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">
              <p className="text-sm">Đề thi này chưa có câu hỏi nào để in.</p>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-6">
              
              {/* Paper Header */}
              <div className="border-b-2 border-foreground/80 print:border-black pb-4 text-center space-y-1.5">
                <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-muted-foreground print:text-black/70 font-mono">
                  <span>HỆ THỐNG LUYỆN THI OPENQUIZ</span>
                  <span>{quiz.category?.name || "HỌC PHẦN ÔN THI"}</span>
                </div>
                <h3 className="text-xl md:text-2xl font-bold uppercase tracking-tight text-foreground print:text-black">
                  {quiz.title}
                </h3>
                <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground print:text-black/80 pt-1">
                  <span>Số câu: <strong className="font-mono tabular-nums text-foreground print:text-black">{questions.length} câu</strong></span>
                  <span aria-hidden="true">•</span>
                  <span>Thời gian: <strong className="font-mono tabular-nums text-foreground print:text-black">{quiz.duration_minutes || 60} phút</strong></span>
                  {showAnswers && (
                    <>
                      <span aria-hidden="true">•</span>
                      <span className="text-emerald-700 dark:text-emerald-300 font-bold">(BẢN CÓ ĐÁP ÁN)</span>
                    </>
                  )}
                </div>

                {/* Candidate Info Line (if printing blank exam) */}
                {!showAnswers && (
                  <div className="pt-4 pb-1 grid grid-cols-1 sm:grid-cols-2 text-xs text-left text-muted-foreground print:text-black/80 gap-3 font-mono">
                    <div className="truncate">Họ và tên: ....................................................</div>
                    <div className="truncate">Mã SV / SBD: ............................................</div>
                  </div>
                )}
              </div>

              {/* Questions List */}
              <div className="space-y-6 pt-2">
                {questions.map((q, qIdx) => (
                  <div key={q.id || qIdx} className="space-y-2.5 break-inside-avoid">
                    <div className="font-semibold text-sm md:text-base text-foreground print:text-black leading-relaxed">
                      <span className="text-primary print:text-black font-mono tabular-nums font-bold">Câu {qIdx + 1}:</span>{" "}
                      <FormattedText text={q.question_text} />
                    </div>

                    {/* Question image if present */}
                    {Boolean(q.question_image || q.image) && (
                      <div className="py-2 flex justify-center">
                        <img 
                          src={q.question_image || q.image} 
                          alt={`Hình minh họa câu ${qIdx + 1}`} 
                          className="max-h-56 w-auto max-w-full object-contain border border-border rounded-lg" 
                        />
                      </div>
                    )}

                    {/* Options Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pl-2">
                      {q.options?.map((opt: any, optIdx: number) => {
                        const isCorrect = showAnswers && (opt.is_correct === true || opt.is_correct === 1 || String(opt.is_correct) === '1');
                        return (
                          <div 
                            key={opt.id || optIdx}
                            className={cn(
                              "flex items-start gap-2 p-2.5 rounded-xl text-xs md:text-sm border transition-colors duration-200",
                              isCorrect 
                                ? "bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300 font-semibold" 
                                : "border-border bg-secondary/30 text-foreground print:bg-white print:text-black print:border-black/25"
                            )}
                          >
                            <span className="font-mono font-bold shrink-0">{letters[optIdx] || optIdx + 1}.</span>
                            <span className="flex-1 min-w-0">
                              <FormattedText text={cleanOptionPrefix(opt.option_text)} />
                            </span>
                            {isCorrect && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Explanation */}
                    {showAnswers && q.explanation && (
                      <div className="pl-3 py-1 text-xs text-muted-foreground print:text-black/75 italic border-l-2 border-primary/40">
                        <strong>Giải thích:</strong>{" "}
                        <FormattedText text={q.explanation} />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Footer */}
              <div className="border-t border-border print:border-black/30 pt-4 text-center text-xs text-muted-foreground print:text-black/70">
                <p>OpenQuiz — Học tập phi lợi nhuận • Chúc bạn ôn tập tốt và đạt kết quả cao!</p>
              </div>

            </div>
          )}
        </div>
      </div>
    </div>
  );
}
