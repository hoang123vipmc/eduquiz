"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  X,
  Save,
  Pencil,
  Trash2,
  Plus,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  Circle,
  AlertCircle,
  Loader2,
  Check,
  RefreshCcw,
  Settings,
  BookOpen,
  Hash,
  Clock,
  Folder,
  FolderPlus,
  Sparkles,
  Image as ImageIcon,
  UploadCloud,
} from "lucide-react";
import { cn } from "@/lib/utils";
import api from "@/lib/axios";

interface Option {
  id?: number;
  text: string;
  is_correct: boolean;
}

interface Question {
  id: number;
  question_text: string;
  question_image?: string | null;
  explanation?: string;
  question_type: "single_choice" | "multiple_choice" | "true_false";
  options: Option[];
  order?: number;
}

interface QuizMeta {
  id: number;
  title: string;
  description?: string;
  category_id?: number | null;
  category?: { id: number; name: string } | null;
  cover_image?: string;
  duration_minutes: number;
  passing_score: number;
  visibility: "public" | "private";
  status: "draft" | "published";
  total_questions?: number;
}

interface Category {
  id: number;
  name: string;
  slug?: string;
  icon?: string;
  quizzes_count?: number;
}

interface EditQuizModalProps {
  isOpen: boolean;
  quiz: QuizMeta | null;
  initialTab?: "questions" | "info";
  onClose: () => void;
  onSuccess?: () => void;
  onUpdated?: () => void;
}

function blankQuestion(): Omit<Question, "id"> {
  return {
    question_text: "",
    question_image: null,
    explanation: "",
    question_type: "single_choice",
    options: [
      { text: "", is_correct: true },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
      { text: "", is_correct: false },
    ],
  };
}

function extractClipboardImage(e: React.ClipboardEvent<HTMLElement>): File | null {
  const files = e.clipboardData?.files;
  if (files && files.length > 0) {
    for (let i = 0; i < files.length; i++) {
      if (files[i].type.startsWith("image/")) {
        return files[i];
      }
    }
  }
  const items = e.clipboardData?.items;
  if (items) {
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.indexOf("image") !== -1) {
        const file = items[i].getAsFile();
        if (file) return file;
      }
    }
  }
  return null;
}

async function uploadQuestionImageFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("image", file);
  const res = await api.post("/upload/image", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  const uploadedUrl = res.data?.url || res.data?.data?.url;
  if (res.data?.success && typeof uploadedUrl === "string" && uploadedUrl.trim()) {
    return uploadedUrl.trim();
  }
  throw new Error(res.data?.message || "Máy chủ không trả về đường dẫn ảnh.");
}

interface QuestionRowProps {
  question: Question;
  index: number;
  onSave: (q: Question) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

function QuestionRow({ question, index, onSave, onDelete }: QuestionRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [draft, setDraft] = useState<Question>(question);
  const [error, setError] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(question);
    }
  }, [question, editing]);

  useEffect(() => {
    return () => {
      if (localPreview) URL.revokeObjectURL(localPreview);
    };
  }, [localPreview]);

  const handleUploadImage = async (file: File) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setLocalPreview(previewUrl);
    setUploadingImage(true);
    setError("");
    try {
      const uploadedUrl = await uploadQuestionImageFile(file);
      setDraft((d) => ({ ...d, question_image: uploadedUrl }));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Lỗi tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setUploadingImage(false);
      setLocalPreview(null);
      URL.revokeObjectURL(previewUrl);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLElement>) => {
    const file = extractClipboardImage(e);
    if (file) {
      e.preventDefault();
      handleUploadImage(file);
    }
  };

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDraft({
      ...question,
      options: question.options.map((o) => ({ ...o })),
    });
    setEditing(true);
    setExpanded(true);
    setError("");
  };

  const cancelEdit = () => {
    setDraft(question);
    setEditing(false);
    setError("");
  };

  const handleOptionChange = (idx: number, field: "text" | "is_correct", value: string | boolean) => {
    const opts = draft.options.map((o, i) => {
      if (draft.question_type === "single_choice" && field === "is_correct" && value === true) {
        return { ...o, is_correct: i === idx };
      }
      if (i === idx) return { ...o, [field]: value };
      return o;
    });
    setDraft((d) => ({ ...d, options: opts }));
  };

  const handleSave = async () => {
    if (uploadingImage) {
      setError("Ảnh đang được tải lên, vui lòng chờ giây lát rồi bấm Lưu.");
      return;
    }
    if (!draft.question_text.trim()) {
      setError("Nội dung câu hỏi không được để trống.");
      return;
    }
    if (!draft.options.some((o) => o.is_correct)) {
      setError("Phải có ít nhất 1 đáp án đúng.");
      return;
    }
    if (draft.options.some((o) => !o.text.trim())) {
      setError("Tất cả các lựa chọn phải có nội dung.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        ...draft,
        question_image: draft.question_image?.trim() || null,
      });
      setEditing(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || "Lưu câu hỏi thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Bạn có chắc chắn muốn xóa câu hỏi này?")) return;
    setDeleting(true);
    try {
      await onDelete(question.id);
    } catch {
      alert("Xóa thất bại.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className={cn(
        "border rounded-xl transition-colors duration-200",
        editing
          ? "border-primary/60 bg-primary/[0.04]"
          : "border-border bg-card hover:border-foreground/20"
      )}
    >
      <div className="flex items-start gap-2.5 p-3.5">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer"
        >
          <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-secondary text-muted-foreground text-xs font-mono font-bold tabular-nums shrink-0 mt-0.5 border border-border">
            {index + 1}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm leading-relaxed line-clamp-2 text-foreground font-medium">
              {question.question_text || <span className="italic text-muted-foreground">Câu hỏi trống</span>}
            </p>
            {question.question_image && (
              <div className="mt-1 flex items-center gap-1.5 text-xs text-primary font-medium">
                <ImageIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Có ảnh minh họa / sơ đồ</span>
              </div>
            )}
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          {!editing && (
            <>
              <button
                type="button"
                onClick={startEdit}
                aria-label={`Chỉnh sửa câu hỏi ${index + 1}`}
                className="p-1.5 rounded-lg hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors duration-200 cursor-pointer"
                title="Chỉnh sửa câu hỏi"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                aria-label={`Xóa câu hỏi ${index + 1}`}
                className="p-1.5 rounded-lg hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors duration-200 disabled:opacity-50 cursor-pointer"
                title="Xóa câu hỏi"
              >
                {deleting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? `Thu gọn câu hỏi ${index + 1}` : `Mở rộng câu hỏi ${index + 1}`}
            aria-expanded={expanded}
            className="p-1.5 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer"
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div
          className="px-3.5 pb-4 space-y-3 border-t border-border/70 pt-3"
          onPaste={editing ? handlePaste : undefined}
        >
          {editing ? (
            <>
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                  Nội dung câu hỏi
                </label>
                <textarea
                  value={draft.question_text}
                  onChange={(e) => setDraft((d) => ({ ...d, question_text: e.target.value }))}
                  rows={3}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary resize-none transition-colors duration-200"
                  placeholder="Nhập nội dung câu hỏi... (Có thể bấm Ctrl+V để dán ảnh trực tiếp từ bộ nhớ tạm)"
                />
              </div>

              {/* Ảnh minh họa câu hỏi */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>Ảnh minh họa / Sơ đồ (Tùy chọn)</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleUploadImage(file);
                        e.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="text-xs text-primary font-medium hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {uploadingImage ? (
                        <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <UploadCloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      <span>{uploadingImage ? "Đang tải ảnh lên..." : "Tải ảnh từ máy"}</span>
                    </button>
                    {draft.question_image && !uploadingImage && (
                      <button
                        type="button"
                        onClick={() => setDraft((d) => ({ ...d, question_image: null }))}
                        className="text-xs text-destructive hover:underline cursor-pointer"
                      >
                        Xóa ảnh
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  {(localPreview || draft.question_image) && (
                    <div className="p-2.5 rounded-xl border border-border bg-secondary/40 flex items-center gap-3">
                      <img
                        src={localPreview || draft.question_image || ""}
                        alt="Ảnh câu hỏi"
                        className="h-16 w-24 object-contain rounded-lg border border-border bg-card shrink-0"
                      />
                      <div className="flex-1 min-w-0 text-[11px] text-muted-foreground space-y-0.5">
                        <p className="font-medium text-foreground">
                          {uploadingImage ? "Đang tải ảnh lên máy chủ..." : "Đã đính kèm ảnh vào câu hỏi"}
                        </p>
                        <p>
                          Mẹo: Bạn có thể chụp màn hình (Win+Shift+S) rồi bấm <strong>Ctrl+V</strong> để dán ảnh mới thay thế!
                        </p>
                      </div>
                    </div>
                  )}
                  <input
                    type="text"
                    value={draft.question_image || ""}
                    onChange={(e) => setDraft((d) => ({ ...d, question_image: e.target.value }))}
                    placeholder="Dán link ảnh (https://...), bấm 'Tải ảnh từ máy' ở trên, hoặc Ctrl+V ảnh vào đây"
                    className="w-full text-xs bg-background border border-border rounded-xl px-3 py-2 focus:outline-none focus:border-primary font-mono placeholder:font-sans placeholder:text-muted-foreground transition-colors duration-200"
                  />
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                      Các lựa chọn
                    </label>
                    <span className="text-[11px] text-muted-foreground">
                      (bấm vòng tròn để đổi đáp án đúng)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      draft.options.length < 6 &&
                      setDraft((d) => ({
                        ...d,
                        options: [...d.options, { text: "", is_correct: false }],
                      }))
                    }
                    className="text-xs text-primary font-medium flex items-center gap-1 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Thêm lựa chọn</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {draft.options.map((opt, oi) => (
                    <div key={oi} className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOptionChange(oi, "is_correct", !opt.is_correct)}
                        aria-label={opt.is_correct ? `Lựa chọn ${oi + 1} đang là đáp án đúng` : `Đánh dấu lựa chọn ${oi + 1} là đáp án đúng`}
                        aria-pressed={opt.is_correct}
                        title={opt.is_correct ? "Đáp án đúng" : "Đánh dấu đáp án đúng"}
                        className={cn(
                          "shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors duration-200 cursor-pointer",
                          opt.is_correct
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-border hover:border-emerald-500"
                        )}
                      >
                        {opt.is_correct && <Check className="w-3 h-3" aria-hidden="true" />}
                      </button>
                      <div className="relative flex-1 min-w-0 flex items-center">
                        <input
                          value={opt.text}
                          onChange={(e) => handleOptionChange(oi, "text", e.target.value)}
                          className={cn(
                            "w-full border rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-primary transition-colors duration-200",
                            opt.is_correct
                              ? "border-emerald-500/40 bg-emerald-500/10 font-medium text-emerald-700 dark:text-emerald-300 pr-24"
                              : "bg-background border-border text-foreground"
                          )}
                          placeholder={`Lựa chọn ${oi + 1}`}
                        />
                        {opt.is_correct && (
                          <span className="pointer-events-none absolute right-2.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded-md whitespace-nowrap">
                            Đáp án đúng
                          </span>
                        )}
                      </div>
                      {draft.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => ({
                              ...d,
                              options: d.options.filter((_, i) => i !== oi),
                            }))
                          }
                          aria-label={`Xóa lựa chọn ${oi + 1}`}
                          className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors duration-200 cursor-pointer shrink-0"
                          title="Xóa lựa chọn này"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                  Giải thích (tùy chọn)
                </label>
                <textarea
                  value={draft.explanation || ""}
                  onChange={(e) => setDraft((d) => ({ ...d, explanation: e.target.value }))}
                  rows={2}
                  className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary resize-none transition-colors duration-200"
                  placeholder="Giải thích tại sao đáp án này đúng..."
                />
              </div>

              {error && (
                <div className="flex items-center gap-2 text-destructive text-xs bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2" role="alert">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || uploadingImage}
                  className="flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold transition-colors duration-200 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
                >
                  {saving || uploadingImage ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Save className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{uploadingImage ? "Đang tải ảnh..." : saving ? "Đang lưu..." : "Lưu câu hỏi"}</span>
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  disabled={saving}
                  className="px-4 py-2 border border-border rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              {question.question_image && (
                <div className="mb-3 rounded-xl overflow-hidden border border-border bg-secondary/40 p-2 flex justify-center">
                  <img
                    src={question.question_image}
                    alt="Ảnh minh họa câu hỏi"
                    className="max-h-64 w-auto max-w-full rounded-lg object-contain"
                  />
                </div>
              )}
              {question.options.map((opt, oi) => (
                <div
                  key={oi}
                  className={cn(
                    "flex items-start gap-2 px-3 py-2 rounded-xl text-sm border",
                    opt.is_correct
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 font-medium"
                      : "bg-secondary/50 text-muted-foreground border-transparent"
                  )}
                >
                  {opt.is_correct ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 shrink-0 mt-0.5 text-muted-foreground/60" aria-hidden="true" />
                  )}
                  <span className="min-w-0 break-words">{opt.text}</span>
                </div>
              ))}
              {question.explanation && (
                <div className="mt-2 px-3 py-2 bg-amber-500/10 border border-amber-500/25 rounded-xl text-xs text-amber-700 dark:text-amber-300">
                  <span className="font-semibold">Giải thích: </span>
                  {question.explanation}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function EditQuizModal({ isOpen, quiz, initialTab = "questions", onClose, onSuccess, onUpdated }: EditQuizModalProps) {
  const [activeTab, setActiveTab] = useState<"info" | "questions">(initialTab);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [showCreateCategory, setShowCreateCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [metaDraft, setMetaDraft] = useState<QuizMeta | null>(null);
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaError, setMetaError] = useState("");
  const [metaSaved, setMetaSaved] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [coverLocalPreview, setCoverLocalPreview] = useState<string | null>(null);
  const [coverError, setCoverError] = useState("");
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const [savingTitle, setSavingTitle] = useState(false);
  const [titleSaved, setTitleSaved] = useState(false);
  const [titleError, setTitleError] = useState("");
  const [showAddQuestion, setShowAddQuestion] = useState(false);
  const [newQuestion, setNewQuestion] = useState<ReturnType<typeof blankQuestion>>(blankQuestion());
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [addError, setAddError] = useState("");
  const [uploadingNewImage, setUploadingNewImage] = useState(false);
  const [newLocalPreview, setNewLocalPreview] = useState<string | null>(null);
  const newFileInputRef = useRef<HTMLInputElement | null>(null);
  const [qSearch, setQSearch] = useState("");

  useEffect(() => {
    return () => {
      if (coverLocalPreview) URL.revokeObjectURL(coverLocalPreview);
    };
  }, [coverLocalPreview]);

  useEffect(() => {
    return () => {
      if (newLocalPreview) URL.revokeObjectURL(newLocalPreview);
    };
  }, [newLocalPreview]);

  const handleUploadNewImage = async (file: File) => {
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setNewLocalPreview(previewUrl);
    setUploadingNewImage(true);
    setAddError("");
    try {
      const uploadedUrl = await uploadQuestionImageFile(file);
      setNewQuestion((d) => ({ ...d, question_image: uploadedUrl }));
    } catch (err: any) {
      setAddError(err?.response?.data?.message || err?.message || "Lỗi tải ảnh lên. Vui lòng thử lại.");
    } finally {
      setUploadingNewImage(false);
      setNewLocalPreview(null);
      URL.revokeObjectURL(previewUrl);
    }
  };

  const handleNewQuestionPaste = (e: React.ClipboardEvent<HTMLElement>) => {
    const file = extractClipboardImage(e);
    if (file) {
      e.preventDefault();
      handleUploadNewImage(file);
    }
  };

  const handleQuickUpdateCategory = async (catId: number | null) => {
    setMetaDraft((d) => (d ? { ...d, category_id: catId } : d));
    if (!quiz?.id) return;
    try {
      const { data } = await api.put(`/quizzes/${quiz.id}`, {
        category_id: catId,
      });
      if (data.success) {
        setMetaSaved(true);
        setTimeout(() => setMetaSaved(false), 2500);
        triggerNotifyUpdated();
      }
    } catch (err: any) {
      console.error("Lỗi cập nhật danh mục:", err);
    }
  };

  const handleCreateCategory = async (nameToUse?: string) => {
    const name = (nameToUse || newCategoryName).trim();
    if (!name) return;
    setCreatingCategory(true);
    try {
      const { data } = await api.post("/categories", { name });
      if (data.success && data.data) {
        const created = data.data;
        setCategories((prev) => {
          if (prev.some((c) => c.id === created.id)) return prev;
          return [...prev, created].sort((a, b) => a.name.localeCompare(b.name));
        });
        setMetaDraft((d) => (d ? { ...d, category_id: created.id } : d));
        setNewCategoryName("");
        setShowCreateCategory(false);
        // Lưu ngay lập tức danh mục vào đề thi
        await handleQuickUpdateCategory(created.id);
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || "Không thể tạo danh mục mới.");
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleUploadCoverImage = async (file: File) => {
    if (!file || !file.type.startsWith("image/")) {
      setCoverError("Vui lòng chọn file ảnh hợp lệ (JPEG, PNG, WebP hoặc GIF).");
      return;
    }
    const previewUrl = URL.createObjectURL(file);
    setCoverLocalPreview(previewUrl);
    setUploadingCover(true);
    setCoverError("");
    try {
      const uploadedUrl = await uploadQuestionImageFile(file);
      setMetaDraft((d) => (d ? { ...d, cover_image: uploadedUrl } : d));
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      setCoverError(
        e?.response?.data?.message || e?.message || "Lỗi tải ảnh bìa lên. Vui lòng thử lại."
      );
    } finally {
      setUploadingCover(false);
      setCoverLocalPreview(null);
      URL.revokeObjectURL(previewUrl);
    }
  };

  const handleCoverPaste = (e: React.ClipboardEvent<HTMLElement>) => {
    const file = extractClipboardImage(e);
    if (file) {
      e.preventDefault();
      handleUploadCoverImage(file);
    }
  };

  const triggerNotifyUpdated = useCallback(() => {
    try {
      sessionStorage.removeItem("openquiz_cached_quizzes");
      sessionStorage.removeItem("openquiz_dashboard_data");
      Object.keys(sessionStorage)
        .filter((k) => k.startsWith("cache_my_quizzes_"))
        .forEach((k) => sessionStorage.removeItem(k));
    } catch {
      // Ignore storage errors.
    }
    onSuccess?.();
    onUpdated?.();
  }, [onSuccess, onUpdated]);

  const loadQuestions = useCallback(async () => {
    if (!quiz?.id) return;
    setLoadingQuestions(true);
    try {
      const { data } = await api.get(`/quizzes/${quiz.id}/questions?_t=${Date.now()}`);
      if (data.success) {
        const rawList = Array.isArray(data.data) ? data.data : (data.data?.data || []);
        setQuestions(
          rawList.map((q: any) => ({
            id: q.id,
            question_text: q.question_text || "",
            question_image: q.question_image || null,
            explanation: q.explanation || "",
            question_type: q.type || q.question_type || "single_choice",
            options: (q.options || []).map((o: any) => ({
              id: o.id,
              text: o.option_text || o.text || "",
              is_correct: Boolean(o.is_correct),
            })),
            order: q.order ?? 0,
          }))
        );
      }
    } catch (err) {
      console.error("Lỗi tải câu hỏi:", err);
    } finally {
      setLoadingQuestions(false);
    }
  }, [quiz?.id]);

  const loadCategories = useCallback(async () => {
    try {
      const { data } = await api.get("/categories");
      if (data.success || Array.isArray(data)) {
        setCategories(Array.isArray(data) ? data : (data.data || []));
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isOpen || !quiz) return;
    setMetaDraft({
      ...quiz,
      category_id: quiz.category_id ?? quiz.category?.id ?? null,
    });
    setActiveTab(initialTab);
    setCoverError("");
    setCoverLocalPreview(null);
    setMetaError("");
    setQSearch("");
    setShowAddQuestion(false);
    setEditingTitle(false);
    setTitleDraft(quiz.title);
    setTitleError("");
    setTitleSaved(false);
    loadQuestions();
    loadCategories();
  }, [isOpen, quiz?.id, initialTab, loadQuestions, loadCategories]);

  const handleSaveTitle = async () => {
    if (!quiz?.id) return;
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleError("Tên đề thi không được để trống.");
      return;
    }
    if (trimmed === (metaDraft?.title || quiz.title)) {
      setEditingTitle(false);
      setTitleError("");
      return;
    }
    setSavingTitle(true);
    setTitleError("");
    try {
      const { data } = await api.put(`/quizzes/${quiz.id}`, { title: trimmed });
      if (!data?.success) {
        setTitleError(data?.message || "Đổi tên đề thất bại.");
        return;
      }
      setMetaDraft((d) => (d ? { ...d, title: trimmed } : d));
      setEditingTitle(false);
      setTitleSaved(true);
      setTimeout(() => setTitleSaved(false), 2500);
      triggerNotifyUpdated();
    } catch (err: any) {
      setTitleError(err?.response?.data?.message || "Đổi tên đề thất bại.");
    } finally {
      setSavingTitle(false);
    }
  };

  const filteredQuestions = questions.filter(
    (q) => !qSearch || q.question_text.toLowerCase().includes(qSearch.toLowerCase())
  );

  const handleSaveMeta = async () => {
    if (!metaDraft || !quiz?.id) return;
    if (uploadingCover) {
      setMetaError("Ảnh bìa đang được tải lên, vui lòng chờ giây lát rồi bấm Lưu.");
      return;
    }
    if (!metaDraft.title.trim()) {
      setMetaError("Tên đề thi không được để trống.");
      return;
    }
    setSavingMeta(true);
    setMetaError("");
    const submittedCover = metaDraft.cover_image?.trim() || null;
    try {
      const { data } = await api.put(`/quizzes/${quiz.id}`, {
        title: metaDraft.title.trim(),
        description: metaDraft.description || "",
        cover_image: submittedCover,
        category_id: metaDraft.category_id || null,
        duration_minutes: Number(metaDraft.duration_minutes) || 60,
        passing_score: Number(metaDraft.passing_score) || 80,
        visibility: metaDraft.visibility,
        status: metaDraft.status,
      });
      if (data.success) {
        const savedCover = data?.data?.cover_image ?? (submittedCover || undefined);
        setMetaDraft((d) => (d ? { ...d, cover_image: savedCover || undefined } : d));
        setMetaSaved(true);
        setTimeout(() => setMetaSaved(false), 2500);
        triggerNotifyUpdated();
      }
    } catch (err: any) {
      setMetaError(err?.response?.data?.message || "Cập nhật đề thi thất bại.");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveQuestion = useCallback(
    async (updated: Question) => {
      const submittedImage = updated.question_image?.trim() || null;
      const { data } = await api.put(`/questions/${updated.id}`, {
        question_text: updated.question_text.trim(),
        question_image: submittedImage,
        type: updated.question_type,
        question_type: updated.question_type,
        explanation: updated.explanation || null,
        options: updated.options.map((o, idx) => ({
          text: o.text.trim(),
          option_text: o.text.trim(),
          is_correct: Boolean(o.is_correct),
          order: idx,
        })),
      });
      if (!data?.success) {
        throw new Error(data?.message || "Lưu câu hỏi thất bại.");
      }
      const saved = data.data;
      const savedImage = saved?.question_image ?? submittedImage;
      if (submittedImage && !savedImage) {
        throw new Error("Máy chủ không lưu được đường dẫn ảnh. Vui lòng thử lại.");
      }
      const syncedQuestion: Question = saved
        ? {
            id: saved.id ?? updated.id,
            question_text: saved.question_text ?? updated.question_text,
            question_image: savedImage,
            explanation: saved.explanation ?? updated.explanation ?? "",
            question_type: saved.type || saved.question_type || updated.question_type,
            options: Array.isArray(saved.options)
              ? saved.options.map((o: any) => ({
                  id: o.id,
                  text: o.option_text || o.text || "",
                  is_correct: Boolean(o.is_correct),
                }))
              : updated.options,
            order: saved.order ?? updated.order,
          }
        : { ...updated, question_image: submittedImage };
      setQuestions((prev) => prev.map((q) => (q.id === updated.id ? syncedQuestion : q)));
      triggerNotifyUpdated();
    },
    [triggerNotifyUpdated]
  );

  const handleDeleteQuestion = useCallback(
    async (id: number) => {
      const { data } = await api.delete(`/questions/${id}`);
      if (data.success) {
        setQuestions((prev) => prev.filter((q) => q.id !== id));
        triggerNotifyUpdated();
      }
    },
    [triggerNotifyUpdated]
  );

  const handleAddQuestion = async () => {
    if (!quiz?.id) return;
    if (uploadingNewImage) {
      setAddError("Ảnh đang được tải lên, vui lòng chờ giây lát rồi bấm Thêm câu hỏi.");
      return;
    }
    if (!newQuestion.question_text.trim()) {
      setAddError("Nội dung câu hỏi không được để trống.");
      return;
    }
    if (!newQuestion.options.some((o) => o.is_correct)) {
      setAddError("Phải có ít nhất 1 đáp án đúng.");
      return;
    }
    if (newQuestion.options.some((o) => !o.text.trim())) {
      setAddError("Tất cả các lựa chọn phải có nội dung.");
      return;
    }
    setAddingQuestion(true);
    setAddError("");
    const submittedImage = newQuestion.question_image?.trim() || null;
    try {
      const { data } = await api.post(`/quizzes/${quiz.id}/questions`, {
        question_text: newQuestion.question_text.trim(),
        question_image: submittedImage,
        type: newQuestion.question_type,
        question_type: newQuestion.question_type,
        difficulty: "medium",
        points: 1,
        explanation: newQuestion.explanation || null,
        options: newQuestion.options.map((o, idx) => ({
          text: o.text.trim(),
          option_text: o.text.trim(),
          is_correct: Boolean(o.is_correct),
          order: idx,
        })),
      });
      if (!data?.success) {
        setAddError(data?.message || "Thêm câu hỏi thất bại.");
        return;
      }
      const created = data.data;
      setQuestions((prev) => [
        ...prev,
        {
          id: created.id,
          question_text: created.question_text,
          question_image: created.question_image ?? submittedImage,
          explanation: created.explanation || "",
          question_type: created.type || created.question_type || "single_choice",
          options: (created.options || []).map((o: any) => ({
            id: o.id,
            text: o.option_text || o.text || "",
            is_correct: Boolean(o.is_correct),
          })),
        },
      ]);
      setNewQuestion(blankQuestion());
      setShowAddQuestion(false);
      triggerNotifyUpdated();
    } catch (err: any) {
      setAddError(err?.response?.data?.message || "Thêm câu hỏi thất bại.");
    } finally {
      setAddingQuestion(false);
    }
  };

  if (!isOpen || !quiz) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-quiz-modal-title"
    >
      <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-3xl h-[90dvh] bg-card rounded-2xl border border-border shadow-2xl flex flex-col overflow-hidden animate-scale-in">
        {/* Modal Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-border bg-secondary/30 shrink-0">
          <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
            <Pencil className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            {editingTitle ? (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleSaveTitle();
                      } else if (e.key === "Escape") {
                        setEditingTitle(false);
                        setTitleError("");
                      }
                    }}
                    disabled={savingTitle}
                    autoFocus
                    aria-label="Tên đề thi mới"
                    placeholder="Nhập tên đề thi mới..."
                    className="flex-1 min-w-0 bg-background border border-primary/60 rounded-xl px-3 py-1.5 text-sm font-semibold text-foreground focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={handleSaveTitle}
                    disabled={savingTitle}
                    className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold flex items-center gap-1 disabled:opacity-60 shrink-0 cursor-pointer transition-colors duration-200"
                  >
                    {savingTitle ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>Lưu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTitle(false);
                      setTitleError("");
                    }}
                    disabled={savingTitle}
                    className="px-2.5 py-1.5 border border-border rounded-xl text-xs text-muted-foreground hover:text-foreground hover:bg-secondary shrink-0 cursor-pointer transition-colors duration-200"
                  >
                    Hủy
                  </button>
                </div>
                {titleError && <p className="text-[11px] text-destructive" role="alert">{titleError}</p>}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <h2 id="edit-quiz-modal-title" className="text-base font-semibold text-foreground truncate max-w-full">
                    {metaDraft?.title || quiz.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setTitleDraft(metaDraft?.title || quiz.title);
                      setTitleError("");
                      setEditingTitle(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-border bg-card hover:bg-secondary text-[11px] font-medium text-muted-foreground hover:text-primary transition-colors duration-200 shrink-0 cursor-pointer whitespace-nowrap"
                    title="Đổi tên đề thi"
                  >
                    <Pencil className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Đổi tên</span>
                  </button>
                  {titleSaved && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0 whitespace-nowrap">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Đã đổi tên!</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground font-mono tabular-nums mt-0.5">
                  {questions.length} câu hỏi trong đề
                </p>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="p-2 rounded-lg hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors duration-200 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Quick Category Bar - Always accessible across all tabs */}
        <div className="bg-primary/[0.04] border-b border-primary/15 px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-[240px]">
            <Folder className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <label htmlFor="edit-quiz-quick-category" className="font-semibold text-foreground shrink-0">
              Danh mục:
            </label>
            <select
              id="edit-quiz-quick-category"
              value={metaDraft?.category_id ?? ""}
              onChange={(e) => {
                const newId = e.target.value ? Number(e.target.value) : null;
                handleQuickUpdateCategory(newId);
              }}
              className="bg-card border border-border text-foreground rounded-xl px-2.5 py-1 text-xs font-medium focus:border-primary outline-none cursor-pointer flex-1 max-w-[280px] truncate transition-colors duration-200"
            >
              <option value="">-- Chưa phân loại --</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {metaSaved && (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Đã lưu!</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab("info");
              setShowCreateCategory(true);
            }}
            className="text-[11px] text-primary hover:underline font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Tạo danh mục mới</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-border bg-secondary/20 shrink-0" role="tablist" aria-label="Chế độ chỉnh sửa đề thi">
          {[
            { key: "questions", label: "Câu hỏi", icon: BookOpen },
            { key: "info", label: "Thông tin đề", icon: Settings },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key as "questions" | "info")}
              className={cn(
                "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-semibold transition-colors duration-200 border-b-2 cursor-pointer",
                activeTab === key
                  ? "border-primary text-primary bg-card"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:bg-secondary/50"
              )}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-background/50">
          {activeTab === "questions" && (
            <div className="p-4 space-y-3" aria-busy={loadingQuestions}>
              {/* Question search & Add Button */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <input
                    value={qSearch}
                    onChange={(e) => setQSearch(e.target.value)}
                    placeholder="Tìm câu hỏi trong đề..."
                    aria-label="Tìm câu hỏi trong đề"
                    className="w-full bg-card border border-border rounded-xl pl-9 pr-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary transition-colors duration-200"
                  />
                  <Hash className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddQuestion(true);
                    setAddError("");
                    setNewQuestion(blankQuestion());
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-sm font-semibold transition-colors duration-200 shrink-0 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Thêm câu</span>
                </button>
                <button
                  type="button"
                  onClick={loadQuestions}
                  aria-label="Tải lại danh sách câu hỏi"
                  className="p-2 rounded-xl border border-border bg-card text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 shrink-0 cursor-pointer"
                  title="Tải lại danh sách câu hỏi"
                >
                  <RefreshCcw className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              {/* Add New Question Form */}
              {showAddQuestion && (
                <div
                  className="border border-dashed border-primary/45 bg-primary/[0.04] rounded-2xl p-4 space-y-3"
                  onPaste={handleNewQuestionPaste}
                >
                  <h3 className="text-sm font-semibold text-primary flex items-center gap-2">
                    <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Thêm câu hỏi mới</span>
                  </h3>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                      Nội dung câu hỏi
                    </label>
                    <textarea
                      value={newQuestion.question_text}
                      onChange={(e) =>
                        setNewQuestion((d) => ({ ...d, question_text: e.target.value }))
                      }
                      rows={3}
                      className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary resize-none transition-colors duration-200"
                      placeholder="Nhập nội dung câu hỏi... (Có thể bấm Ctrl+V để dán ảnh trực tiếp từ bộ nhớ tạm)"
                      autoFocus
                    />
                  </div>

                  {/* Ảnh minh họa câu hỏi mới */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                        <ImageIcon className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                        <span>Ảnh minh họa / Sơ đồ (Tùy chọn)</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          ref={newFileInputRef}
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUploadNewImage(file);
                            e.target.value = "";
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploadingNewImage}
                          onClick={() => newFileInputRef.current?.click()}
                          className="text-xs text-primary font-medium hover:underline flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {uploadingNewImage ? (
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <UploadCloud className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>{uploadingNewImage ? "Đang tải ảnh lên..." : "Tải ảnh từ máy"}</span>
                        </button>
                        {newQuestion.question_image && !uploadingNewImage && (
                          <button
                            type="button"
                            onClick={() => setNewQuestion((d) => ({ ...d, question_image: null }))}
                            className="text-xs text-destructive hover:underline cursor-pointer"
                          >
                            Xóa ảnh
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {(newLocalPreview || newQuestion.question_image) && (
                        <div className="p-2.5 rounded-xl border border-border bg-secondary/40 flex items-center gap-3">
                          <img
                            src={newLocalPreview || newQuestion.question_image || ""}
                            alt="Ảnh câu hỏi"
                            className="h-16 w-24 object-contain rounded-lg border border-border bg-card shrink-0"
                          />
                          <div className="flex-1 min-w-0 text-[11px] text-muted-foreground space-y-0.5">
                            <p className="font-medium text-foreground">
                              {uploadingNewImage ? "Đang tải ảnh lên máy chủ..." : "Đã đính kèm ảnh vào câu hỏi"}
                            </p>
                            <p>
                              Mẹo: Bạn có thể chụp màn hình (Win+Shift+S) rồi bấm <strong>Ctrl+V</strong> để dán ảnh mới thay thế!
                            </p>
                          </div>
                        </div>
                      )}
                      <input
                        type="text"
                        value={newQuestion.question_image || ""}
                        onChange={(e) => setNewQuestion((d) => ({ ...d, question_image: e.target.value }))}
                        placeholder="Dán link ảnh (https://...), bấm 'Tải ảnh từ máy' ở trên, hoặc Ctrl+V ảnh vào đây"
                        className="w-full text-xs bg-card border border-border rounded-xl px-3 py-2 focus:outline-none focus:border-primary font-mono placeholder:font-sans placeholder:text-muted-foreground transition-colors duration-200"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                        Các lựa chọn
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setNewQuestion((d) => ({
                            ...d,
                            options: [...d.options, { text: "", is_correct: false }],
                          }))
                        }
                        disabled={newQuestion.options.length >= 6}
                        className="text-xs text-primary font-medium flex items-center gap-1 disabled:opacity-40 cursor-pointer hover:underline"
                      >
                        <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Thêm lựa chọn</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {newQuestion.options.map((opt, oi) => (
                        <div key={oi} className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const opts = newQuestion.options.map((o, i) => ({
                                ...o,
                                is_correct:
                                  newQuestion.question_type === "single_choice"
                                    ? i === oi
                                    : i === oi
                                    ? !o.is_correct
                                    : o.is_correct,
                              }));
                              setNewQuestion((d) => ({ ...d, options: opts }));
                            }}
                            aria-label={opt.is_correct ? `Lựa chọn ${oi + 1} đang là đáp án đúng` : `Đánh dấu lựa chọn ${oi + 1} là đáp án đúng`}
                            aria-pressed={opt.is_correct}
                            title={opt.is_correct ? "Đáp án đúng" : "Đánh dấu đáp án đúng"}
                            className={cn(
                              "shrink-0 w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors duration-200 cursor-pointer",
                              opt.is_correct
                                ? "border-emerald-600 bg-emerald-600 text-white"
                                : "border-border hover:border-emerald-500"
                            )}
                          >
                            {opt.is_correct && <Check className="w-3 h-3" aria-hidden="true" />}
                          </button>
                          <input
                            value={opt.text}
                            onChange={(e) => {
                              const opts = newQuestion.options.map((o, i) =>
                                i === oi ? { ...o, text: e.target.value } : o
                              );
                              setNewQuestion((d) => ({ ...d, options: opts }));
                            }}
                            className={cn(
                              "flex-1 min-w-0 border rounded-xl px-3 py-1.5 text-sm focus:outline-none focus:border-primary transition-colors duration-200",
                              opt.is_correct
                                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-medium"
                                : "bg-card border-border text-foreground"
                            )}
                            placeholder={`Lựa chọn ${oi + 1}`}
                          />
                          {newQuestion.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                setNewQuestion((d) => ({
                                  ...d,
                                  options: d.options.filter((_, i) => i !== oi),
                                }))
                              }
                              aria-label={`Xóa lựa chọn ${oi + 1}`}
                              className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg transition-colors duration-200 cursor-pointer shrink-0"
                            >
                              <X className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                      Giải thích (tùy chọn)
                    </label>
                    <textarea
                      value={newQuestion.explanation || ""}
                      onChange={(e) =>
                        setNewQuestion((d) => ({ ...d, explanation: e.target.value }))
                      }
                      rows={2}
                      className="w-full bg-card border border-border rounded-xl px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary resize-none transition-colors duration-200"
                      placeholder="Giải thích đáp án đúng..."
                    />
                  </div>

                  {addError && (
                    <div className="flex items-center gap-2 text-destructive text-xs bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2" role="alert">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{addError}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddQuestion}
                      disabled={addingQuestion || uploadingNewImage}
                      className="flex items-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold disabled:opacity-70 disabled:cursor-not-allowed transition-colors duration-200 cursor-pointer"
                    >
                      {addingQuestion || uploadingNewImage ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{uploadingNewImage ? "Đang tải ảnh..." : addingQuestion ? "Đang thêm..." : "Thêm câu hỏi"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddQuestion(false);
                        setAddError("");
                      }}
                      className="px-4 py-2 border border-border rounded-xl text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {/* Questions List */}
              {loadingQuestions ? (
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-muted-foreground text-sm" role="status">
                  <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
                  <span>Đang tải danh sách câu hỏi...</span>
                </div>
              ) : filteredQuestions.length === 0 ? (
                <div className="text-center py-16 px-4 bg-card rounded-2xl border border-dashed border-border">
                  <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center mx-auto mb-3 text-muted-foreground">
                    <BookOpen className="w-6 h-6" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-foreground mb-1">
                    {qSearch
                      ? `Không tìm thấy câu hỏi nào chứa "${qSearch}"`
                      : "Đề thi chưa có câu hỏi nào"}
                  </p>
                  <p className="text-xs text-muted-foreground max-w-xs mx-auto mb-4">
                    {qSearch
                      ? "Hãy thử tìm với từ khóa khác hoặc xóa bộ lọc."
                      : "Hãy nhấn nút \"Thêm câu\" bên trên để thêm câu hỏi đầu tiên."}
                  </p>
                  {qSearch && (
                    <button
                      type="button"
                      onClick={() => setQSearch("")}
                      className="text-xs text-primary font-medium hover:underline cursor-pointer"
                    >
                      Xóa tìm kiếm
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredQuestions.map((q, idx) => (
                    <QuestionRow
                      key={q.id}
                      question={q}
                      index={idx}
                      onSave={handleSaveQuestion}
                      onDelete={handleDeleteQuestion}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "info" && metaDraft && (
            <div className="p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label htmlFor="edit-meta-title" className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                    Tên đề thi *
                  </label>
                  <input
                    id="edit-meta-title"
                    value={metaDraft.title}
                    onChange={(e) =>
                      setMetaDraft((d) => (d ? { ...d, title: e.target.value } : d))
                    }
                    className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary transition-colors duration-200"
                    placeholder="Tên đề thi..."
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="edit-meta-desc" className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                    Mô tả
                  </label>
                  <textarea
                    id="edit-meta-desc"
                    value={metaDraft.description || ""}
                    onChange={(e) =>
                      setMetaDraft((d) => (d ? { ...d, description: e.target.value } : d))
                    }
                    rows={3}
                    className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary resize-none transition-colors duration-200"
                    placeholder="Mô tả ngắn gọn về nội dung đề thi..."
                  />
                </div>

                {/* Ảnh nền / Ảnh bìa bộ đề */}
                <div
                  className="sm:col-span-2 space-y-3 p-3.5 rounded-2xl border border-border bg-secondary/25"
                  onPaste={handleCoverPaste}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                      <span>Ảnh nền / Ảnh bìa bộ đề</span>
                    </span>
                    <div className="flex items-center gap-2.5">
                      <input
                        ref={coverFileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadCoverImage(file);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        disabled={uploadingCover}
                        onClick={() => coverFileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {uploadingCover ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                        ) : (
                          <UploadCloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{uploadingCover ? "Đang tải lên..." : "Tải ảnh từ máy"}</span>
                      </button>
                      {metaDraft.cover_image && !uploadingCover && (
                        <button
                          type="button"
                          onClick={() => setMetaDraft((d) => (d ? { ...d, cover_image: "" } : d))}
                          className="text-xs font-medium text-muted-foreground hover:text-destructive hover:underline cursor-pointer"
                        >
                          Dùng ảnh mặc định
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="relative h-28 sm:h-32 w-full rounded-xl overflow-hidden border border-border bg-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverLocalPreview || metaDraft.cover_image || "/images/cover-exam.jpg"}
                      alt="Xem trước ảnh nền bộ đề"
                      className="w-full h-full object-cover"
                    />
                    <span
                      className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent pointer-events-none"
                      aria-hidden="true"
                    />
                    <span className="absolute bottom-2 left-2.5 text-[11px] font-medium text-white/95 drop-shadow-xs">
                      {metaDraft.cover_image ? "Ảnh bìa đã chọn" : "Đang dùng ảnh mặc định theo chủ đề"}
                    </span>
                    {uploadingCover && (
                      <div
                        className="absolute inset-0 bg-black/60 flex items-center justify-center gap-2 text-white text-xs font-medium"
                        role="status"
                      >
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Đang tải ảnh nền lên...</span>
                      </div>
                    )}
                  </div>

                  <input
                    type="text"
                    value={metaDraft.cover_image || ""}
                    onChange={(e) => {
                      setCoverError("");
                      setMetaDraft((d) => (d ? { ...d, cover_image: e.target.value } : d));
                    }}
                    placeholder="Dán link ảnh (https://...), bấm 'Tải ảnh từ máy', hoặc nhấn Ctrl+V"
                    aria-label="URL ảnh nền bộ đề"
                    className="w-full text-xs bg-card border border-border rounded-xl px-3 py-2 focus:outline-none focus:border-primary font-mono placeholder:font-sans placeholder:text-muted-foreground transition-colors duration-200"
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: "Thi cử", url: "/images/cover-exam.jpg" },
                      { label: "Lập trình", url: "/images/cover-code.jpg" },
                      { label: "Mạng & Hệ thống", url: "/images/cover-network.jpg" },
                      { label: "Học tập", url: "/images/hero-learning.jpg" },
                    ].map((preset) => {
                      const active = metaDraft.cover_image === preset.url;
                      return (
                        <button
                          key={preset.url}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            setCoverError("");
                            setMetaDraft((d) => (d ? { ...d, cover_image: preset.url } : d));
                          }}
                          className={cn(
                            "relative rounded-xl overflow-hidden border-2 aspect-video transition-colors duration-200 cursor-pointer group",
                            active
                              ? "border-primary ring-2 ring-primary/20"
                              : "border-border hover:border-primary/50"
                          )}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-x-0 bottom-0 bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold text-white truncate text-left">
                            {preset.label}
                          </span>
                          {active && (
                            <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-primary text-primary-foreground flex items-center justify-center">
                              <Check className="w-2.5 h-2.5" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {coverError && (
                    <div className="flex items-center gap-2 text-destructive text-xs bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2" role="alert">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{coverError}</span>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="edit-meta-category" className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                      <Folder className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                      <span>Môn học / Danh mục</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowCreateCategory(!showCreateCategory)}
                      className="text-xs text-primary hover:underline font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{showCreateCategory ? "Đóng tạo nhanh" : "Thêm danh mục mới"}</span>
                    </button>
                  </div>

                  {/* Dropdown chọn danh mục */}
                  <select
                    id="edit-meta-category"
                    value={metaDraft.category_id ?? ""}
                    onChange={(e) => {
                      const newId = e.target.value ? Number(e.target.value) : null;
                      handleQuickUpdateCategory(newId);
                    }}
                    className="w-full bg-card border border-border text-foreground rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-primary transition-colors duration-200 cursor-pointer font-medium"
                  >
                    <option value="">-- Chưa phân loại / Không chọn --</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name} {cat.quizzes_count !== undefined ? `(${cat.quizzes_count} đề)` : ""}
                      </option>
                    ))}
                  </select>

                  {/* Form inline tạo danh mục mới */}
                  {showCreateCategory && (
                    <div className="mt-2.5 p-3 rounded-xl bg-primary/[0.04] border border-primary/20">
                      <div className="text-xs font-semibold text-foreground mb-2 flex items-center gap-1.5">
                        <FolderPlus className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        <span>Tạo danh mục môn học mới:</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleCreateCategory();
                            }
                          }}
                          placeholder="Ví dụ: Triết học Mác-Lênin, Cơ sở dữ liệu..."
                          aria-label="Tên danh mục môn học mới"
                          className="flex-1 min-w-0 bg-card border border-border rounded-xl px-3 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary transition-colors duration-200"
                        />
                        <button
                          type="button"
                          onClick={() => handleCreateCategory()}
                          disabled={creatingCategory || !newCategoryName.trim()}
                          className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-200 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          {creatingCategory ? (
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" aria-hidden="true" />
                          ) : (
                            <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                          )}
                          <span>Tạo & Chọn</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Gợi ý danh mục đại học phổ biến */}
                  <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-muted-foreground font-medium flex items-center gap-1 shrink-0">
                      <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                      <span>Gợi ý:</span>
                    </span>
                    {[
                      "Triết học & Khoa học chính trị",
                      "Công nghệ thông tin",
                      "Kinh tế & Quản trị kinh doanh",
                      "Ngoại ngữ & Tiếng Anh",
                      "Pháp luật đại cương",
                      "Toán & Khoa học tự nhiên",
                    ].map((sug) => {
                      const matchedCat = categories.find(
                        (c) => c.name.toLowerCase() === sug.toLowerCase()
                      );
                      const isSelected = matchedCat && metaDraft.category_id === matchedCat.id;
                      return (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => {
                            if (matchedCat) {
                              handleQuickUpdateCategory(matchedCat.id);
                            } else {
                              handleCreateCategory(sug);
                            }
                          }}
                          className={cn(
                            "text-[11px] px-2.5 py-1 rounded-lg border transition-colors duration-200 cursor-pointer whitespace-nowrap",
                            isSelected
                              ? "bg-primary text-primary-foreground border-primary font-semibold"
                              : "bg-secondary/60 hover:bg-secondary text-muted-foreground hover:text-foreground border-border"
                          )}
                        >
                          {sug}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-meta-duration" className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                    Thời gian thi (phút)
                  </label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <input
                      id="edit-meta-duration"
                      type="number"
                      min={1}
                      max={600}
                      value={metaDraft.duration_minutes}
                      onChange={(e) =>
                        setMetaDraft((d) =>
                          d ? { ...d, duration_minutes: Number(e.target.value) } : d
                        )
                      }
                      className="w-full bg-card border border-border rounded-xl pl-9 pr-3.5 py-2.5 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:border-primary transition-colors duration-200"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="edit-meta-passing" className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                    Điểm đạt (%)
                  </label>
                  <input
                    id="edit-meta-passing"
                    type="number"
                    min={0}
                    max={100}
                    value={metaDraft.passing_score}
                    onChange={(e) =>
                      setMetaDraft((d) =>
                        d ? { ...d, passing_score: Number(e.target.value) } : d
                      )
                    }
                    className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm font-mono tabular-nums text-foreground focus:outline-none focus:border-primary transition-colors duration-200"
                  />
                </div>

                <div>
                  <label htmlFor="edit-meta-visibility" className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                    Hiển thị
                  </label>
                  <select
                    id="edit-meta-visibility"
                    value={metaDraft.visibility}
                    onChange={(e) =>
                      setMetaDraft((d) => (d ? { ...d, visibility: e.target.value as "public" | "private" } : d))
                    }
                    className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary transition-colors duration-200 cursor-pointer"
                  >
                    <option value="public">Công khai (Mọi người đều thấy)</option>
                    <option value="private">Riêng tư (Chỉ mình bạn)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="edit-meta-status" className="text-xs font-semibold text-muted-foreground mb-1.5 block uppercase tracking-wide">
                    Trạng thái
                  </label>
                  <select
                    id="edit-meta-status"
                    value={metaDraft.status}
                    onChange={(e) =>
                      setMetaDraft((d) => (d ? { ...d, status: e.target.value as "draft" | "published" } : d))
                    }
                    className="w-full bg-card border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:border-primary transition-colors duration-200 cursor-pointer"
                  >
                    <option value="published">Đã xuất bản</option>
                    <option value="draft">Bản nháp</option>
                  </select>
                </div>
              </div>

              {metaError && (
                <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 border border-destructive/20 rounded-xl px-4 py-3" role="alert">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{metaError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        {activeTab === "info" && (
          <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-border bg-secondary/20 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors duration-200 cursor-pointer"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={handleSaveMeta}
              disabled={savingMeta}
              className="flex items-center gap-2 px-5 py-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl text-sm font-semibold transition-colors duration-200 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer"
            >
              {savingMeta ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : metaSaved ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Save className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>{savingMeta ? "Đang lưu..." : metaSaved ? "Đã lưu!" : "Lưu thay đổi"}</span>
            </button>
          </div>
        )}

        {activeTab === "questions" && (
          <div className="flex items-center justify-between gap-2 px-5 py-3 border-t border-border bg-secondary/20 shrink-0 text-xs text-muted-foreground">
            <span className="font-mono tabular-nums truncate">
              {filteredQuestions.length}/{questions.length} câu hỏi
              {qSearch && ` - lọc theo "${qSearch}"`}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 border border-border bg-card rounded-xl text-xs font-medium text-foreground hover:bg-secondary transition-colors duration-200 cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
