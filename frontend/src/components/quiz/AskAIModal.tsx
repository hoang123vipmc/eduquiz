"use client";

import React, { useState, useRef, useEffect } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { X, Sparkles, AlertTriangle, RefreshCw, Copy, Check, MessageSquare, Lightbulb, Star, BookmarkCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { normalizeAiMarkdown } from "@/lib/aiMarkdown";
import { cleanInlineText, normalizeLineBreaks } from "@/components/quiz/FormattedText";

interface Option {
  id: number;
  option_text: string;
  is_correct?: boolean | number | string;
}

interface SavedTipItem {
  id: number;
  quizTitle: string;
  questionText: string;
  correctOptionText?: string;
  mode: AIMode;
  content: string;
  savedAt: string;
}

export type AIMode = "explain" | "debate" | "mnemonic";

interface AskAIModalProps {
  isOpen: boolean;
  onClose: () => void;
  questionText: string;
  options: Option[];
  correctOptionText?: string;
  selectedOptionText?: string;
  quizTitle?: string;
  initialMode?: AIMode;
  autoRun?: boolean;
}

export function AskAIModal({
  isOpen,
  onClose,
  questionText,
  options,
  correctOptionText,
  selectedOptionText,
  quizTitle,
  initialMode = "explain",
  autoRun = false,
}: AskAIModalProps) {
  const [mode, setMode] = useState<AIMode>(initialMode);
  const [response, setResponse] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tipSaved, setTipSaved] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const askAI = async (m: AIMode) => {
    setMode(m);
    setLoading(true);
    setError(null);
    setResponse("");
    setTipSaved(false);
    if (abortRef.current) abortRef.current.abort();
    abortRef.current = new AbortController();

    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      const res = await fetch("/api/ai/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal: abortRef.current.signal,
        body: JSON.stringify({
          mode: m,
          questionText: normalizeLineBreaks(questionText),
          options,
          correctOptionText,
          selectedOptionText,
          quizTitle,
        }),
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.message || `Lỗi máy chủ (${res.status})`);
      }

      const txt = json.data?.text || "";
      if (!txt) throw new Error("AI không trả về kết quả.");
      setResponse(txt);
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Lỗi không xác định.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      const targetMode = initialMode || "explain";
      setResponse("");
      setError(null);
      setMode(targetMode);
      setTipSaved(false);
      if (autoRun) {
        askAI(targetMode);
      }
    }
  }, [isOpen, questionText, initialMode, autoRun]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(response);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handleSaveTip = () => {
    try {
      const existing = JSON.parse(localStorage.getItem("eduquiz_saved_tips") || "[]") as SavedTipItem[];
      const newTip: SavedTipItem = {
        id: Date.now(),
        quizTitle: quizTitle || "Chung",
        questionText,
        correctOptionText,
        mode,
        content: response,
        savedAt: new Date().toLocaleDateString("vi-VN"),
      };
      const filtered = existing.filter((item) => item.questionText !== questionText || item.mode !== mode);
      localStorage.setItem("eduquiz_saved_tips", JSON.stringify([newTip, ...filtered]));
      setTipSaved(true);
      setTimeout(() => setTipSaved(false), 2500);
    } catch (err) {
      console.error("Save tip failed", err);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ask-ai-modal-title"
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      <div className="relative w-full sm:max-w-2xl bg-card border border-border rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85dvh] overflow-hidden animate-scale-in">
        
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border bg-secondary/30 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className={cn(
              "w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 transition-colors duration-200",
              mode === "mnemonic"
                ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25"
                : mode === "debate"
                ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25"
                : "bg-primary/10 text-primary border-primary/20"
            )}>
              {mode === "mnemonic" ? (
                <Lightbulb className="w-4 h-4" aria-hidden="true" />
              ) : mode === "debate" ? (
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="ask-ai-modal-title" className="font-semibold text-foreground text-sm leading-tight truncate">
                  Trợ lý phân tích AI
                </h2>
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-secondary text-muted-foreground border border-border whitespace-nowrap shrink-0">
                  Gemini AI
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                Giải thích chuyên sâu, tạo từ khóa ghi nhớ và đối chiếu đề
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Question Context */}
        <div className="px-5 py-3 bg-secondary/20 border-b border-border shrink-0">
          <p className="text-[11px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-1">
            Câu hỏi đang phân tích
          </p>
          <p className="text-xs sm:text-sm text-foreground line-clamp-2 leading-relaxed font-medium">
            {cleanInlineText(questionText)}
          </p>
        </div>

        {/* Mode Segmented Control */}
        <div className="px-5 pt-3.5 pb-3 shrink-0">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-secondary/60 border border-border" role="group" aria-label="Chế độ phân tích AI">
            <button
              type="button"
              onClick={() => askAI("explain")}
              disabled={loading}
              aria-pressed={mode === "explain"}
              className={cn(
                "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap min-w-0",
                mode === "explain"
                  ? "bg-card text-foreground border border-border font-semibold"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <MessageSquare className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
              <span className="truncate">Giải thích</span>
            </button>

            <button
              type="button"
              onClick={() => askAI("mnemonic")}
              disabled={loading}
              aria-pressed={mode === "mnemonic"}
              className={cn(
                "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap min-w-0",
                mode === "mnemonic"
                  ? "bg-card text-foreground border border-border font-semibold"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Lightbulb className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Mẹo nhớ 3s</span>
            </button>

            <button
              type="button"
              onClick={() => askAI("debate")}
              disabled={loading}
              aria-pressed={mode === "debate"}
              className={cn(
                "flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg font-medium text-xs transition-colors duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap min-w-0",
                mode === "debate"
                  ? "bg-card text-foreground border border-border font-semibold"
                  : "border border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span className="truncate">Kiểm tra đề</span>
            </button>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 min-h-0" aria-busy={loading}>
          {loading && (
            <div className="flex flex-col items-center justify-center py-12 gap-3" role="status">
              <div className="w-10 h-10 rounded-lg bg-secondary border border-border flex items-center justify-center text-primary">
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              </div>
              <p className="text-xs font-medium text-foreground text-center">
                {mode === "mnemonic" ? "Đang trích xuất từ khóa và mẹo nhận diện 3 giây..." : "Đang phân tích dữ liệu câu hỏi..."}
              </p>
            </div>
          )}

          {error && !loading && (
            <div className="flex flex-col items-center justify-center py-10 gap-3 text-center" role="alert">
              <div className="w-10 h-10 rounded-lg bg-destructive/10 border border-destructive/20 flex items-center justify-center text-destructive">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <p className="text-xs font-semibold text-foreground">Không thể kết nối trợ lý AI</p>
              <p className="text-xs text-muted-foreground max-w-xs">{error}</p>
              <button
                type="button"
                onClick={() => askAI(mode)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {!loading && !error && !response && (
            <div className="py-4 space-y-3">
              <p className="text-xs text-muted-foreground">
                Chọn một chế độ phân tích bên dưới để bắt đầu:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                <button
                  type="button"
                  onClick={() => askAI("explain")}
                  className="p-3.5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-foreground/20 transition-colors duration-200 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <MessageSquare className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold text-foreground">Giải thích chi tiết</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Phân tích cơ sở lý thuyết của đáp án đúng và loại trừ từng phương án nhiễu.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => askAI("mnemonic")}
                  className="p-3.5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-foreground/20 transition-colors duration-200 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <Lightbulb className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold text-foreground">Mẹo nhớ 3 giây</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Trích xuất cặp từ khóa neo (anchor keywords) để khoanh nhanh trong phòng thi.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => askAI("debate")}
                  className="p-3.5 rounded-xl border border-border bg-secondary/20 hover:bg-secondary/60 hover:border-foreground/20 transition-colors duration-200 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-semibold text-foreground">Kiểm tra lỗi đề</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    Đối chiếu độc lập xem câu hỏi hoặc đáp án gốc trong đề cương có sai sót không.
                  </p>
                </button>
              </div>
            </div>
          )}

          {!loading && !error && response && (
            <div className="space-y-3">
              {/* Result Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-border">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "w-2 h-2 rounded-full shrink-0",
                      mode === "mnemonic" ? "bg-emerald-500" : mode === "debate" ? "bg-amber-500" : "bg-primary"
                    )}
                  />
                  <h3 className="text-xs font-semibold text-foreground truncate">
                    {mode === "mnemonic"
                      ? "Từ khóa & Mẹo nhận diện nhanh"
                      : mode === "debate"
                      ? "Báo cáo đối chiếu độ chính xác"
                      : "Phân tích & Giải thích đáp án"}
                  </h3>
                </div>
                
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveTip}
                    className={cn(
                      "flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors duration-200 cursor-pointer whitespace-nowrap",
                      tipSaved
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                        : "text-muted-foreground hover:text-foreground border-border hover:bg-secondary"
                    )}
                    title="Lưu vào sổ tay cá nhân"
                  >
                    {tipSaved ? (
                      <BookmarkCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <Star className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{tipSaved ? "Đã lưu" : "Lưu ghi chú"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopy}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground border border-border hover:bg-secondary transition-colors duration-200 cursor-pointer whitespace-nowrap"
                  >
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{copied ? "Đã chép" : "Sao chép"}</span>
                  </button>
                </div>
              </div>

              {/* Rendered Markdown */}
              <div className="ai-markdown bg-secondary/20 rounded-xl p-4 text-xs sm:text-sm border border-border leading-relaxed text-foreground">
                <ReactMarkdown
                  remarkPlugins={[remarkGfm, remarkMath]}
                  rehypePlugins={[[rehypeKatex, { strict: false, throwOnError: false, trust: false }]]}
                  components={{
                    h1: ({ children }) => <h3 className="text-base font-semibold mt-4 mb-2 text-foreground first:mt-0">{children}</h3>,
                    h2: ({ children }) => <h3 className="text-[15px] font-semibold mt-4 mb-1.5 text-foreground first:mt-0">{children}</h3>,
                    h3: ({ children }) => <h4 className="text-sm font-semibold mt-3 mb-1 text-foreground first:mt-0">{children}</h4>,
                    p: ({ children }) => <p className="my-1.5 leading-relaxed text-foreground">{children}</p>,
                    ul: ({ children }) => <ul className="my-1.5 ml-5 list-disc space-y-1 text-foreground">{children}</ul>,
                    ol: ({ children }) => <ol className="my-1.5 ml-5 list-decimal space-y-1 text-foreground">{children}</ol>,
                    li: ({ children }) => <li className="leading-relaxed">{children}</li>,
                    strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
                    em: ({ children }) => <em className="italic">{children}</em>,
                    hr: () => <hr className="my-3 border-border" />,
                    blockquote: ({ children }) => <blockquote className="my-2 pl-3 border-l-2 border-primary/50 text-muted-foreground italic">{children}</blockquote>,
                    code: ({ className, children, ...props }) => {
                      const isBlock = Boolean(className?.includes("language-"));
                      return isBlock ? (
                        <code className={cn("font-mono text-[12px]", className)} {...props}>{children}</code>
                      ) : (
                        <code className="px-1.5 py-0.5 rounded bg-secondary border border-border font-mono text-[12px]" {...props}>{children}</code>
                      );
                    },
                    pre: ({ children }) => <pre className="my-2 p-3 rounded-xl bg-secondary/80 border border-border overflow-x-auto text-xs">{children}</pre>,
                    table: ({ children }) => <div className="my-2 overflow-x-auto"><table className="w-full text-left border-collapse text-xs">{children}</table></div>,
                    th: ({ children }) => <th className="border border-border bg-secondary/60 px-2.5 py-1.5 font-semibold text-foreground">{children}</th>,
                    td: ({ children }) => <td className="border border-border px-2.5 py-1.5">{children}</td>,
                  }}
                >
                  {normalizeAiMarkdown(response)}
                </ReactMarkdown>
              </div>

              {/* Quick Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => askAI(mode)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 border border-border cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Tạo lại phân tích</span>
                </button>
                
                <div className="flex flex-wrap items-center gap-1.5">
                  {mode !== "mnemonic" && (
                    <button
                      type="button"
                      onClick={() => askAI("mnemonic")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground bg-secondary/60 hover:bg-secondary transition-colors duration-200 border border-border cursor-pointer whitespace-nowrap"
                    >
                      <Lightbulb className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      <span>Xem mẹo nhớ 3s</span>
                    </button>
                  )}

                  {mode !== "explain" && (
                    <button
                      type="button"
                      onClick={() => askAI("explain")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-foreground bg-secondary/60 hover:bg-secondary transition-colors duration-200 border border-border cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                      <span>Giải thích chi tiết</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
