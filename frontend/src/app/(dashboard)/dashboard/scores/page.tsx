"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Award,
  Search,
  Calendar,
  Printer,
  Share2,
  Check,
  RefreshCcw,
  ExternalLink,
  Play,
  Star,
  FileText,
  LayoutGrid,
  List,
  CalendarCheck,
  Info,
} from "lucide-react";
import { cn } from "@/lib/utils";
import api from "@/lib/axios";
import { useAuthStore } from "@/store/authStore";

interface ExamScoreItem {
  index: string;
  msv: string;
  fullName: string;
  dob: string;
  className: string;
  subject: string;
  examDate: string;
  testScore: number | null;
  examScore: number | null;
  finalScore: number | null;
  note: string;
  letterGrade: string;
  gpa4: number | null;
  status: "passed" | "failed" | "pending";
  searchKeyword?: string;
}

interface ExamScoreStats {
  totalGraded: number;
  averageFinalScore: number | null;
  averageGpa4: number | null;
  passedCount: number;
  failedCount: number;
  highestScoreSubject: string | null;
}

interface ScoreLookupResponse {
  semester?: string;
  student?: { msv: string; fullName: string; dob?: string; className: string } | null;
  scores?: ExamScoreItem[];
  scoreStats?: ExamScoreStats;
  source?: string;
  examResultNote?: string;
}

export default function ExamScoresPage() {
  const { user } = useAuthStore();
  const [msvInput, setMsvInput] = useState("");
  const [savedMsv, setSavedMsv] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [scoreSearch, setScoreSearch] = useState("");
  const [scoreViewMode, setScoreViewMode] = useState<"cards" | "table">("cards");

  const [data, setData] = useState<ScoreLookupResponse | null>(null);

  // Khởi tạo MSV từ bộ nhớ hoặc tài khoản sinh viên
  useEffect(() => {
    let initialMsv = "";
    const local = localStorage.getItem("openquiz_saved_msv");
    if (local) {
      initialMsv = local;
      setSavedMsv(local);
    } else if (user?.student_id) {
      initialMsv = user.student_id;
      setSavedMsv(user.student_id);
    } else if (user?.email?.match(/\d{8,}/)) {
      const match = user.email.match(/\d{8,}/);
      if (match) initialMsv = match[0];
    } else {
      initialMsv = "2823231208";
    }

    setMsvInput(initialMsv);
    fetchScores(initialMsv);
  }, [user]);

  const fetchScores = async (code: string, isRefresh = false) => {
    if (!code.trim()) return;
    setLoading(true);
    setError(null);

    const refreshParam = isRefresh ? "&refresh=1" : "";
    try {
      let resData: ScoreLookupResponse | null = null;
      try {
        const localRes = await fetch(`/api/schedule?msv=${encodeURIComponent(code)}${refreshParam}`);
        const json = await localRes.json();
        if (json.success) {
          resData = json.data;
        } else {
          setError(json.message || "Không tìm thấy dữ liệu điểm thi.");
        }
      } catch {
        // Fallback qua Laravel backend API
        const { data: apiData } = await api.get(
          `/exam-schedule/lookup?msv=${encodeURIComponent(code)}${refreshParam}`
        );
        if (apiData.success) {
          resData = apiData.data;
        } else {
          setError(apiData.message || "Không tìm thấy dữ liệu điểm thi.");
        }
      }

      if (resData) {
        setData(resData);
      }
    } catch (err) {
      console.error("Lỗi tra cứu điểm thi:", err);
      setError(
        "Không thể tải kết quả thi lúc này. Vui lòng kiểm tra lại kết nối hoặc thử lại sau."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!msvInput.trim()) return;
    fetchScores(msvInput, true);
  };

  const handleSaveDefault = () => {
    if (!msvInput.trim()) return;
    localStorage.setItem("openquiz_saved_msv", msvInput.trim());
    setSavedMsv(msvInput.trim());
    alert(`Đã lưu "${msvInput.trim()}" làm Mã sinh viên mặc định của bạn!`);
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Bảng điểm thi ${data?.student?.fullName || msvInput}`,
          text: `Tra cứu điểm thi trắc nghiệm & học phần sinh viên HUBT trên OpenQuiz`,
          url,
        });
        return;
      } catch {}
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const handlePrint = () => {
    window.print();
  };

  const filteredScores = useMemo(() => {
    const list = data?.scores || [];
    if (!scoreSearch.trim()) return list;
    const q = scoreSearch.toLowerCase();
    return list.filter(
      (s) =>
        s.subject.toLowerCase().includes(q) ||
        s.note.toLowerCase().includes(q) ||
        s.letterGrade.toLowerCase().includes(q)
    );
  }, [data?.scores, scoreSearch]);

  const getGradeBadge = (letterGrade: string, finalScore: number | null) => {
    if (!letterGrade || finalScore === null) {
      return (
        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-secondary text-muted-foreground border border-border whitespace-nowrap">
          Chưa có
        </span>
      );
    }
    if (finalScore >= 8.5) {
      return (
        <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
          {letterGrade} • Xuất sắc
        </span>
      );
    }
    if (finalScore >= 7.0) {
      return (
        <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-primary/10 text-primary border border-primary/25 whitespace-nowrap">
          {letterGrade} • Giỏi/Khá
        </span>
      );
    }
    if (finalScore >= 5.5) {
      return (
        <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 whitespace-nowrap">
          {letterGrade} • Trung bình
        </span>
      );
    }
    if (finalScore >= 4.0) {
      return (
        <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30 whitespace-nowrap">
          {letterGrade} • Đạt
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 whitespace-nowrap">
        {letterGrade} • Học lại
      </span>
    );
  };

  const getScoreColor = (score: number | null) => {
    if (score === null || score === undefined) return "text-muted-foreground";
    if (score >= 8.5) return "text-emerald-700 dark:text-emerald-300 font-extrabold";
    if (score >= 7.0) return "text-blue-700 dark:text-blue-300 font-bold";
    if (score >= 5.0) return "text-amber-700 dark:text-amber-300 font-bold";
    return "text-rose-700 dark:text-rose-300 font-bold";
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header Area */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div className="flex items-center gap-3.5 min-w-0">
          <span
            className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0"
            aria-hidden="true"
          >
            <Award className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                Bảng điểm thi trắc nghiệm
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-secondary text-muted-foreground border border-border whitespace-nowrap">
                HUBT ITC
              </span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Tra cứu điểm điều kiện (KT), điểm thi trắc nghiệm và điểm tổng kết học phần (HP) trực tiếp từ Nhà trường.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/dashboard/schedule"
            className="px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-200 whitespace-nowrap"
          >
            <CalendarCheck className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>Xem Lịch thi</span>
          </Link>

          <button
            type="button"
            onClick={() => fetchScores(msvInput || savedMsv || "2823231208", true)}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-200 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            title="Làm mới dữ liệu từ máy chủ trường"
          >
            <RefreshCcw
              className={cn("w-3.5 h-3.5 text-muted-foreground shrink-0", loading && "animate-spin")}
              aria-hidden="true"
            />
            <span>{loading ? "Đang cập nhật..." : "Làm mới"}</span>
          </button>
        </div>
      </header>

      {/* Tra cứu Form Bar */}
      <section
        aria-label="Tìm kiếm điểm thi theo mã sinh viên"
        className="p-4 sm:p-5 rounded-2xl bg-card border border-border space-y-3"
      >
        <form
          onSubmit={handleSearch}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
        >
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={msvInput}
              onChange={(e) => setMsvInput(e.target.value)}
              aria-label="Nhập mã sinh viên để xem điểm"
              placeholder="Nhập mã sinh viên (ví dụ: 2823231208)..."
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-background border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors duration-200 disabled:opacity-50 inline-flex items-center gap-1.5 justify-center flex-1 sm:flex-initial cursor-pointer whitespace-nowrap"
            >
              {loading ? (
                <>
                  <RefreshCcw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Đang tra cứu...</span>
                </>
              ) : (
                <>
                  <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Xem điểm</span>
                </>
              )}
            </button>

            {msvInput.trim() && msvInput.trim() !== savedMsv && (
              <button
                type="button"
                onClick={handleSaveDefault}
                title="Lưu MSV này làm mặc định để tự động tải các lần sau"
                className="px-3 py-2.5 rounded-xl border border-border bg-card hover:bg-secondary text-muted-foreground hover:text-foreground text-xs font-semibold inline-flex items-center gap-1 transition-colors duration-200 cursor-pointer whitespace-nowrap"
              >
                <Star
                  className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0"
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Lưu mặc định</span>
              </button>
            )}
          </div>
        </form>

        {/* Quick Suggestion Pills */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
          <span className="mr-0.5">Gợi ý tra cứu nhanh:</span>
          {savedMsv && (
            <button
              type="button"
              onClick={() => {
                setMsvInput(savedMsv);
                fetchScores(savedMsv);
              }}
              className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary hover:bg-primary/15 transition-colors duration-200 font-medium border border-primary/20 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap font-mono tabular-nums"
            >
              <Star className="w-3 h-3 fill-primary shrink-0" aria-hidden="true" />
              <span>MSV của bạn: {savedMsv}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMsvInput("2823231208");
              fetchScores("2823231208");
            }}
            className="px-2.5 py-1 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors duration-200 cursor-pointer whitespace-nowrap font-mono tabular-nums"
          >
            Demo MSV: 2823231208
          </button>
          <button
            type="button"
            onClick={() => {
              setMsvInput("PM28.04");
              fetchScores("PM28.04");
            }}
            className="px-2.5 py-1 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors duration-200 cursor-pointer whitespace-nowrap font-mono"
          >
            Lớp: PM28.04
          </button>
        </div>
      </section>

      {/* Error notification */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-destructive/10 border border-destructive/25 text-destructive text-xs font-medium flex items-center gap-2.5"
        >
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Content Area */}
      <div aria-busy={loading}>
        {!data?.scores || data.scores.length === 0 ? (
          <div className="p-10 sm:p-12 text-center bg-card border border-dashed border-border rounded-2xl space-y-4">
            <div
              className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20 mx-auto flex items-center justify-center"
              aria-hidden="true"
            >
              <Award className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-1.5">
              <h2 className="text-base font-bold text-foreground">
                Chưa có kết quả điểm thi học kỳ
              </h2>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Hiện chưa tìm thấy bảng điểm thi trắc nghiệm cho mã sinh viên{" "}
                <span className="font-mono font-semibold text-foreground">
                  &ldquo;{msvInput || savedMsv || "này"}&rdquo;
                </span>{" "}
                trên hệ thống ITC HUBT. Điểm thi trắc nghiệm được cập nhật liên tục sau mỗi ca thi hoàn tất.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => fetchScores(msvInput || savedMsv || "2823231208", true)}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
              >
                <RefreshCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Thử tải lại dữ liệu mới</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMsvInput("2823231208");
                  fetchScores("2823231208");
                }}
                className="px-4 py-2 rounded-xl bg-secondary text-secondary-foreground border border-border text-xs font-medium hover:bg-secondary/80 transition-colors duration-200 cursor-pointer"
              >
                Xem dữ liệu mẫu (MSV 2823231208)
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Student Passport & Semester Banner */}
            <section className="p-4 sm:p-5 rounded-2xl bg-card border border-border flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <span
                  className="w-11 h-11 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <Award className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="text-base sm:text-lg font-bold text-foreground truncate">
                      {data.student?.fullName || "Sinh viên HUBT"}
                    </h2>
                    <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-primary/10 text-primary border border-primary/20 whitespace-nowrap tabular-nums">
                      {data.student?.msv || msvInput}
                    </span>
                    {data.student?.className && (
                      <span className="px-2 py-0.5 rounded-md text-xs font-medium bg-secondary text-muted-foreground border border-border whitespace-nowrap">
                        {data.student.className}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>
                      Kỳ thi:{" "}
                      <strong className="text-foreground font-semibold">
                        KẾT QUẢ THI TRẮC NGHIỆM {data.semester || "HỌC KỲ I, NĂM HỌC 2026-2027"}
                      </strong>
                    </span>
                    {data.student?.dob && (
                      <>
                        <span aria-hidden="true">•</span>
                        <span className="font-mono tabular-nums">
                          Ngày sinh: {data.student.dob}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start md:self-auto shrink-0">
                <button
                  type="button"
                  onClick={handlePrint}
                  className="px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-200 cursor-pointer whitespace-nowrap"
                  title="In bảng điểm ra giấy hoặc lưu thành file PDF"
                >
                  <Printer className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span>In / Xuất PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-200 cursor-pointer whitespace-nowrap"
                  title="Chia sẻ hoặc sao chép liên kết"
                >
                  {copied ? (
                    <>
                      <Check
                        className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="text-emerald-700 dark:text-emerald-300">Đã chép link</span>
                    </>
                  ) : (
                    <>
                      <Share2
                        className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                        aria-hidden="true"
                      />
                      <span>Chia sẻ</span>
                    </>
                  )}
                </button>

                <a
                  href="https://itc.hubt.edu.vn/lichthi/"
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-2 rounded-xl bg-secondary hover:bg-secondary/80 text-secondary-foreground border border-border text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-200 whitespace-nowrap"
                >
                  <span>Cổng ITC</span>
                  <ExternalLink
                    className="w-3 h-3 text-muted-foreground shrink-0"
                    aria-hidden="true"
                  />
                </a>
              </div>
            </section>

            {/* Toolbar: Search & Switch View (Bento Grid vs Official Table) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="relative flex-1 max-w-md">
                <Search
                  className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={scoreSearch}
                  onChange={(e) => setScoreSearch(e.target.value)}
                  aria-label="Lọc môn học trong bảng điểm"
                  placeholder="Tìm tên môn học, xếp loại (A, B+...), ghi chú..."
                  className="w-full pl-10 pr-12 py-2 rounded-xl bg-card border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                />
                {scoreSearch && (
                  <button
                    type="button"
                    onClick={() => setScoreSearch("")}
                    aria-label="Xóa từ khóa tìm kiếm điểm"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Xóa
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <span className="text-xs text-muted-foreground hidden sm:inline">Chế độ xem:</span>
                <div
                  role="group"
                  aria-label="Chọn chế độ hiển thị bảng điểm"
                  className="p-1 rounded-xl bg-secondary border border-border flex items-center gap-1"
                >
                  <button
                    type="button"
                    aria-pressed={scoreViewMode === "cards"}
                    onClick={() => setScoreViewMode("cards")}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-200 cursor-pointer whitespace-nowrap",
                      scoreViewMode === "cards"
                        ? "bg-card text-foreground shadow-2xs border border-border/70"
                        : "text-muted-foreground hover:text-foreground border border-transparent"
                    )}
                  >
                    <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Thẻ Bento</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={scoreViewMode === "table"}
                    onClick={() => setScoreViewMode("table")}
                    className={cn(
                      "px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-200 cursor-pointer whitespace-nowrap",
                      scoreViewMode === "table"
                        ? "bg-card text-foreground shadow-2xs border border-border/70"
                        : "text-muted-foreground hover:text-foreground border border-transparent"
                    )}
                  >
                    <List className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Bảng chi tiết</span>
                  </button>
                </div>
              </div>
            </div>

            {/* VIEW 1: BENTO CARDS VIEW */}
            {scoreViewMode === "cards" && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredScores.map((score, idx) => (
                  <article
                    key={idx}
                    className="p-5 rounded-2xl bg-card border border-border hover:border-primary/40 transition-colors duration-200 flex flex-col justify-between gap-4 group min-w-0"
                  >
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-bold bg-secondary text-muted-foreground border border-border/70 whitespace-nowrap">
                          #{score.index || idx + 1}
                        </span>
                        <div>{getGradeBadge(score.letterGrade, score.finalScore)}</div>
                      </div>

                      <h3 className="text-base font-bold text-foreground leading-snug group-hover:text-primary transition-colors">
                        {score.subject}
                      </h3>

                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums whitespace-nowrap">
                          <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Ngày thi: {score.examDate || "Đang cập nhật"}</span>
                        </span>
                        {score.note && (
                          <span className="px-1.5 py-0.5 rounded-md bg-secondary text-muted-foreground text-[10px] font-mono font-medium border border-border/60 whitespace-nowrap">
                            {score.note}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Middle: 3 Score Pillars (KT, Thi, HP) */}
                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-secondary/45 border border-border/70 text-center">
                      <div className="space-y-0.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                          Điểm KT
                        </span>
                        <span
                          className={cn(
                            "text-base font-mono tabular-nums font-bold",
                            getScoreColor(score.testScore)
                          )}
                        >
                          {score.testScore !== null ? score.testScore : "--"}
                        </span>
                      </div>

                      <div className="space-y-0.5 border-x border-border px-1">
                        <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">
                          Điểm Thi
                        </span>
                        <span
                          className={cn(
                            "text-lg font-mono tabular-nums font-bold",
                            getScoreColor(score.examScore)
                          )}
                        >
                          {score.examScore !== null ? score.examScore : "--"}
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                          Điểm HP
                        </span>
                        <span
                          className={cn(
                            "text-lg font-mono tabular-nums font-bold",
                            getScoreColor(score.finalScore)
                          )}
                        >
                          {score.finalScore !== null ? score.finalScore : "--"}
                        </span>
                      </div>
                    </div>

                    {/* Bottom Action */}
                    <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60">
                      <span className="text-[11px] text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                        Quy đổi:{" "}
                        <strong className="text-foreground">
                          {score.gpa4 !== null ? `${score.gpa4.toFixed(1)} (hệ 4)` : "--"}
                        </strong>
                      </span>

                      <Link
                        href={`/dashboard/quizzes?search=${encodeURIComponent(
                          score.searchKeyword || score.subject
                        )}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold transition-colors duration-200 whitespace-nowrap"
                      >
                        <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                        <span>Luyện đề môn này</span>
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {/* VIEW 2: FORMAL TABLE VIEW */}
            {scoreViewMode === "table" && (
              <div className="rounded-2xl border border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-foreground">
                    <thead className="bg-secondary/60 text-muted-foreground uppercase font-semibold text-[11px] tracking-wider border-b border-border">
                      <tr>
                        <th className="py-3 px-3 text-center w-12">TT</th>
                        <th className="py-3 px-3">Mã SV</th>
                        <th className="py-3 px-4">Họ và Tên</th>
                        <th className="py-3 px-3 text-center">Ngày sinh</th>
                        <th className="py-3 px-3 text-center">Lớp</th>
                        <th className="py-3 px-4 min-w-[180px]">Môn thi</th>
                        <th className="py-3 px-3 text-center">Ngày thi</th>
                        <th className="py-3 px-3 text-center bg-secondary/80 font-bold">Điểm KT</th>
                        <th className="py-3 px-3 text-center bg-primary/10 text-primary font-bold">
                          Điểm Thi
                        </th>
                        <th className="py-3 px-3 text-center bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-extrabold">
                          Điểm HP
                        </th>
                        <th className="py-3 px-3 text-center">Xếp loại</th>
                        <th className="py-3 px-3 text-center">Ghi chú</th>
                        <th className="py-3 px-3 text-center">Ôn thi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/70">
                      {filteredScores.map((score, index) => (
                        <tr
                          key={index}
                          className="hover:bg-secondary/35 transition-colors duration-150"
                        >
                          <td className="py-3.5 px-3 text-center font-mono tabular-nums font-medium text-muted-foreground">
                            {score.index || index + 1}
                          </td>
                          <td className="py-3.5 px-3 font-mono tabular-nums font-medium text-foreground whitespace-nowrap">
                            {score.msv || data.student?.msv || "--"}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-foreground whitespace-nowrap">
                            {score.fullName || data.student?.fullName || "--"}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                            {score.dob || data.student?.dob || "--"}
                          </td>
                          <td className="py-3.5 px-3 text-center font-medium text-muted-foreground whitespace-nowrap">
                            {score.className || data.student?.className || "--"}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-foreground">{score.subject}</td>
                          <td className="py-3.5 px-3 text-center font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                            {score.examDate || "--"}
                          </td>
                          <td
                            className={cn(
                              "py-3.5 px-3 text-center font-mono tabular-nums font-bold text-sm bg-secondary/35",
                              getScoreColor(score.testScore)
                            )}
                          >
                            {score.testScore !== null ? score.testScore : "--"}
                          </td>
                          <td
                            className={cn(
                              "py-3.5 px-3 text-center font-mono tabular-nums font-bold text-sm bg-primary/5",
                              getScoreColor(score.examScore)
                            )}
                          >
                            {score.examScore !== null ? score.examScore : "--"}
                          </td>
                          <td
                            className={cn(
                              "py-3.5 px-3 text-center font-mono tabular-nums font-bold text-base bg-emerald-500/5",
                              getScoreColor(score.finalScore)
                            )}
                          >
                            {score.finalScore !== null ? score.finalScore : "--"}
                          </td>
                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            {getGradeBadge(score.letterGrade, score.finalScore)}
                          </td>
                          <td className="py-3.5 px-3 text-center text-muted-foreground font-mono text-[11px]">
                            {score.note || "--"}
                          </td>
                          <td className="py-3.5 px-3 text-center">
                            <Link
                              href={`/dashboard/quizzes?search=${encodeURIComponent(
                                score.searchKeyword || score.subject
                              )}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary/10 hover:bg-primary/15 text-primary text-[11px] font-semibold transition-colors duration-200 whitespace-nowrap"
                              title={`Luyện đề trắc nghiệm môn ${score.subject}`}
                            >
                              <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                              <span>Luyện đề</span>
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Informative Footer & Quy chế đào tạo tín chỉ */}
            <section className="p-4 sm:p-5 rounded-2xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <span
                  className="w-10 h-10 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 border border-blue-500/20 flex items-center justify-center shrink-0"
                  aria-hidden="true"
                >
                  <FileText className="w-5 h-5" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-foreground">
                    Quy chế tính điểm học phần (ĐH Kinh doanh và Công nghệ Hà Nội)
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                    Điểm học phần (Điểm HP) = Điểm điều kiện (Điểm KT) x Trọng số + Điểm thi trắc nghiệm (Điểm Thi) x Trọng số. Thang điểm chữ: A (4.0), B+ (3.5), B (3.0), C+ (2.5), C (2.0), D+ (1.5), D (1.0), F (0.0). Điểm HP &ge; 4.0 là đạt môn.
                  </p>
                </div>
              </div>

              <Link
                href="/dashboard/quizzes"
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold transition-colors duration-200 self-start sm:self-auto shrink-0 whitespace-nowrap"
              >
                Kho đề ôn thi trắc nghiệm
              </Link>
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
