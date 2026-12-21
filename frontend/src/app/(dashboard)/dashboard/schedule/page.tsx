"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CalendarCheck,
  Search,
  Clock,
  GraduationCap,
  Building2,
  Award,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Flame,
  RefreshCcw,
  ExternalLink,
  Plus,
  Trash2,
  Calendar,
  MapPin,
  Star,
  FileCheck2,
  Share2,
  Check,
  Info,
  Play,
  Copy,
  Printer,
  FileText,
  LayoutGrid,
  List,
} from "lucide-react";
import { cn } from "@/lib/utils";
import api from "@/lib/axios";
import { useAuthStore } from "@/store/authStore";

interface ScheduleItem {
  index: string;
  msv: string;
  lastName: string;
  firstName: string;
  fullName: string;
  dob: string;
  className: string;
  subject: string;
  room: string;
  date: string;
  time: string;
  duration?: string;
  testScore: number | null;
  note: string;
  status: "upcoming" | "today" | "passed";
  countdownText: string;
  searchKeyword: string;
}

export interface ExamScoreItem {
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
  searchKeyword: string;
}

export interface ExamScoreStats {
  totalGraded: number;
  averageFinalScore: number | null;
  averageGpa4: number | null;
  passedCount: number;
  failedCount: number;
  highestScoreSubject: string | null;
}

interface CustomSchedule {
  id: string;
  subject: string;
  date: string;
  time: string;
  room: string;
  note: string;
}

interface ScheduleLookupData {
  semester: string;
  student: { msv: string; fullName: string; dob: string; className: string } | null;
  schedules: ScheduleItem[];
  scores?: ExamScoreItem[];
  scoreStats?: ExamScoreStats;
  examResultNote: string;
  totalSubjects: number;
  source: string;
}

export default function ExamSchedulePage() {
  const searchParams = useSearchParams();
  const queryMsv = searchParams.get("msv") || "";
  const queryTab = searchParams.get("tab") || "";
  const { user } = useAuthStore();

  const [msvInput, setMsvInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ScheduleLookupData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsv, setSavedMsv] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"hubt" | "scores" | "custom">("hubt");
  const [customSchedules, setCustomSchedules] = useState<CustomSchedule[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newCustom, setNewCustom] = useState({
    subject: "",
    date: "",
    time: "",
    room: "",
    note: "",
  });
  const [copied, setCopied] = useState(false);
  const [copiedMsv, setCopiedMsv] = useState(false);
  const [filterStatus, setFilterStatus] = useState<"all" | "upcoming" | "today" | "passed">("all");
  const [scoreSearch, setScoreSearch] = useState("");
  const [scoreViewMode, setScoreViewMode] = useState<"cards" | "table">("cards");

  useEffect(() => {
    if (queryTab === "scores") {
      setActiveTab("scores");
    } else if (queryTab === "custom") {
      setActiveTab("custom");
    } else if (queryTab === "schedule" || queryTab === "hubt") {
      setActiveTab("hubt");
    }
  }, [queryTab]);

  const scheduleCounts = useMemo(() => {
    const list = data?.schedules || [];
    return {
      all: list.length,
      today: list.filter((s) => s.status === "today").length,
      upcoming: list.filter((s) => s.status === "upcoming").length,
      passed: list.filter((s) => s.status === "passed").length,
    };
  }, [data?.schedules]);

  const filteredSchedules = useMemo(() => {
    if (!data?.schedules) return [];
    if (filterStatus === "all") return data.schedules;
    return data.schedules.filter((s) => s.status === filterStatus);
  }, [data?.schedules, filterStatus]);

  // Load saved MSV and custom schedules from user profile or localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      const storedMsv =
        user?.student_id || localStorage.getItem("openquiz_saved_msv") || "2823231208";
      setSavedMsv(storedMsv);

      const targetMsv = queryMsv || storedMsv;
      if (targetMsv) {
        setMsvInput(targetMsv);
        fetchSchedule(targetMsv);
      }

      try {
        const storedCustom = localStorage.getItem("openquiz_custom_schedules");
        if (storedCustom) {
          setCustomSchedules(JSON.parse(storedCustom));
        }
      } catch (e) {
        console.error(e);
      }
    }
  }, [queryMsv, user?.student_id]);

  const fetchSchedule = async (searchCode: string, forceRefresh = false) => {
    const code = searchCode.trim();
    if (!code) return;

    setLoading(true);
    setError(null);

    try {
      let resData: ScheduleLookupData | null = null;
      const refreshParam = forceRefresh ? "&refresh=1" : "";
      try {
        const localRes = await fetch(
          `/api/schedule?msv=${encodeURIComponent(code)}${refreshParam}`
        );
        const json = await localRes.json();
        if (json.success) {
          resData = json.data;
        } else {
          setError(json.message || "Không tìm thấy dữ liệu.");
        }
      } catch {
        // Fallback to Laravel backend API
        const { data: apiData } = await api.get(
          `/exam-schedule/lookup?msv=${encodeURIComponent(code)}${refreshParam}`
        );
        if (apiData.success) {
          resData = apiData.data;
        } else {
          setError(apiData.message || "Không tìm thấy dữ liệu.");
        }
      }

      if (resData) {
        setData(resData);
      }
    } catch (err) {
      console.error("Lỗi tra cứu lịch thi:", err);
      setError(
        "Không thể tra cứu lịch thi lúc này. Vui lòng kiểm tra lại kết nối mạng hoặc thử lại sau."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!msvInput.trim()) return;
    fetchSchedule(msvInput, true);
  };

  const handleSaveDefault = () => {
    if (!msvInput.trim()) return;
    localStorage.setItem("openquiz_saved_msv", msvInput.trim());
    setSavedMsv(msvInput.trim());
    alert(`Đã lưu "${msvInput.trim()}" làm Mã sinh viên mặc định của bạn!`);
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustom.subject.trim()) return;
    const item: CustomSchedule = {
      id: Date.now().toString(),
      subject: newCustom.subject.trim(),
      date: newCustom.date,
      time: newCustom.time,
      room: newCustom.room.trim(),
      note: newCustom.note.trim(),
    };
    const updated = [item, ...customSchedules];
    setCustomSchedules(updated);
    localStorage.setItem("openquiz_custom_schedules", JSON.stringify(updated));
    setShowAddModal(false);
    setNewCustom({ subject: "", date: "", time: "", room: "", note: "" });
  };

  const handleDeleteCustom = (id: string) => {
    const updated = customSchedules.filter((item) => item.id !== id);
    setCustomSchedules(updated);
    localStorage.setItem("openquiz_custom_schedules", JSON.stringify(updated));
  };

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Lịch thi ${data?.student?.fullName || msvInput}`,
          text: `Tra cứu lịch thi & điểm thi sinh viên trên OpenQuiz`,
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

  const getStatusBadge = (status: string, countdown: string) => {
    switch (status) {
      case "today":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 whitespace-nowrap">
            <Flame className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{countdown}</span>
          </span>
        );
      case "upcoming":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 whitespace-nowrap">
            <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{countdown}</span>
          </span>
        );
      case "passed":
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-secondary text-muted-foreground border border-border whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{countdown}</span>
          </span>
        );
    }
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
            <CalendarCheck className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
                Lịch thi &amp; Điểm thi
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono font-medium bg-secondary text-muted-foreground border border-border whitespace-nowrap">
                {data?.source ? data.source : "Khoa CNTT - HUBT"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
              Tra cứu trực tuyến lịch thi học kỳ, điểm kiểm tra điều kiện (KT) và thời gian thi từ Khoa CNTT - HUBT.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => fetchSchedule(msvInput || savedMsv || "2823231208", true)}
            disabled={loading}
            title="Đồng bộ lại lịch thi mới nhất từ Cổng Nhà trường"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium transition-colors duration-200 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCcw
              className={cn("w-3.5 h-3.5 text-primary shrink-0", loading && "animate-spin")}
              aria-hidden="true"
            />
            <span>{loading ? "Đang tải..." : "Làm mới"}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-medium transition-colors duration-200 cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <Check
                className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-300 shrink-0"
                aria-hidden="true"
              />
            ) : (
              <Share2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>{copied ? "Đã copy link" : "Chia sẻ"}</span>
          </button>

          <a
            href="https://fit.hubt.edu.vn/lichthi/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground text-xs font-medium transition-colors duration-200 border border-border whitespace-nowrap"
          >
            <span>Cổng Khoa CNTT HUBT</span>
            <ExternalLink
              className="w-3 h-3 text-muted-foreground shrink-0"
              aria-hidden="true"
            />
          </a>
        </div>
      </header>

      {/* Search Toolbar */}
      <section
        aria-label="Tra cứu lịch thi"
        className="bg-card border border-border rounded-2xl p-4 sm:p-5 space-y-3"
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
              aria-label="Nhập mã sinh viên hoặc tên lớp"
              placeholder="Nhập mã sinh viên (ví dụ: 2823231208) hoặc tên lớp..."
              className="w-full bg-background border border-border rounded-xl pl-10 pr-4 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={loading || !msvInput.trim()}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground px-5 py-2.5 rounded-xl font-semibold text-sm transition-colors duration-200 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {loading ? (
                <RefreshCcw className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>Tra cứu</span>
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
                fetchSchedule(savedMsv);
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
              fetchSchedule("2823231208");
            }}
            className="px-2.5 py-1 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors duration-200 cursor-pointer whitespace-nowrap font-mono tabular-nums"
          >
            Demo MSV: 2823231208
          </button>
          <button
            type="button"
            onClick={() => {
              setMsvInput("PM28.04");
              fetchSchedule("PM28.04");
            }}
            className="px-2.5 py-1 rounded-lg bg-secondary text-foreground hover:bg-secondary/80 border border-border transition-colors duration-200 cursor-pointer whitespace-nowrap font-mono"
          >
            Lớp: PM28.04
          </button>
        </div>
      </section>

      {/* Disclaimer */}
      <div className="p-3.5 rounded-xl bg-secondary/45 border border-border flex items-start gap-3 text-xs text-muted-foreground leading-relaxed">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <span className="font-semibold text-foreground">Lưu ý &amp; Nguồn dữ liệu: </span>
          Dữ liệu lịch thi và điểm điều kiện được trích xuất từ các cổng tra cứu công khai của Nhà trường nhằm hỗ trợ sinh viên quản lý thời gian ôn thi cá nhân. OpenQuiz không đại diện cho bất kỳ cơ sở giáo dục nào. Sinh viên vui lòng đối chiếu lại với lịch thi niêm yết chính thức từ phòng Đào tạo / Khoa. Xem thêm{" "}
          <Link
            href="/terms"
            target="_blank"
            className="text-primary underline hover:text-primary/80 font-medium"
          >
            Điều khoản sử dụng
          </Link>{" "}
          và{" "}
          <Link
            href="/privacy"
            target="_blank"
            className="text-primary underline hover:text-primary/80 font-medium"
          >
            Chính sách bảo mật
          </Link>
          .
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2">
        <div
          role="tablist"
          aria-label="Mục lịch thi và điểm thi"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "hubt"}
            onClick={() => setActiveTab("hubt")}
            className={cn(
              "px-4 py-2 rounded-xl text-sm font-semibold transition-colors duration-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === "hubt"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <Building2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Lịch thi học kỳ</span>
            {data?.schedules && (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-bold",
                  activeTab === "hubt"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-secondary text-foreground border border-border"
                )}
              >
                {data.schedules.length}
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "scores"}
            onClick={() => setActiveTab("scores")}
            className={cn(
              "px-4 py-2 rounded-xl text-sm font-semibold transition-colors duration-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === "scores"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Kết quả &amp; Điểm thi</span>
            {data?.scores && data.scores.length > 0 ? (
              <span
                className={cn(
                  "px-2 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-bold",
                  activeTab === "scores"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25"
                )}
              >
                {data.scores.length} môn
              </span>
            ) : (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-md text-[10px] font-semibold",
                  activeTab === "scores"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-primary/10 text-primary"
                )}
              >
                Mới
              </span>
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "custom"}
            onClick={() => setActiveTab("custom")}
            className={cn(
              "px-4 py-2 rounded-xl text-sm font-semibold transition-colors duration-200 inline-flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === "custom"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-secondary"
            )}
          >
            <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ghi chú riêng</span>
            {customSchedules.length > 0 && (
              <span
                className={cn(
                  "px-1.5 py-0.5 rounded-md text-[11px] font-mono tabular-nums font-bold",
                  activeTab === "custom"
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-secondary text-foreground border border-border"
                )}
              >
                {customSchedules.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeTab === "scores" && data?.scores && data.scores.length > 0 && (
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border bg-card hover:bg-secondary text-foreground text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>In bảng điểm</span>
            </button>
          )}

          {activeTab === "custom" && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors duration-200 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Thêm môn thi</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: HUBT ITC SCHEDULE */}
      {activeTab === "hubt" && (
        <div className="space-y-5" aria-busy={loading}>
          {loading ? (
            <div
              className="p-12 text-center bg-card border border-border rounded-2xl space-y-3"
              role="status"
            >
              <RefreshCcw
                className="w-7 h-7 animate-spin text-primary mx-auto"
                aria-hidden="true"
              />
              <p className="text-foreground font-semibold text-sm">
                Đang kết nối đến cổng Khoa CNTT - HUBT...
              </p>
              <p className="text-xs text-muted-foreground">
                Đang tải lịch thi chi tiết, phòng thi và điểm kiểm tra điều kiện
              </p>
            </div>
          ) : error ? (
            <div className="p-8 text-center bg-card border border-destructive/30 rounded-2xl space-y-3">
              <div
                className="w-12 h-12 rounded-xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto"
                aria-hidden="true"
              >
                <AlertCircle className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-foreground">Không tìm thấy thông tin</h2>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">{error}</p>
              <button
                type="button"
                onClick={() => fetchSchedule(savedMsv || "2823231208")}
                className="px-4 py-2 bg-secondary text-foreground border border-border text-xs font-semibold rounded-xl hover:bg-secondary/80 transition-colors duration-200 cursor-pointer"
              >
                Thử lại với MSV mẫu
              </button>
            </div>
          ) : data ? (
            <>
              {/* Student Info Passport Card */}
              {data.student && (
                <section className="relative overflow-hidden bg-card border border-border rounded-2xl p-5 sm:p-6 before:absolute before:top-0 before:left-0 before:right-0 before:h-1 before:bg-primary">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center font-bold text-lg shrink-0"
                        aria-hidden="true"
                      >
                        {data.student.fullName.charAt(0) || "SV"}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-lg sm:text-xl font-bold text-foreground tracking-tight truncate">
                            {data.student.fullName}
                          </h2>
                          <button
                            type="button"
                            onClick={() => {
                              if (data?.student?.msv) {
                                navigator.clipboard.writeText(data.student.msv);
                                setCopiedMsv(true);
                                setTimeout(() => setCopiedMsv(false), 2000);
                              }
                            }}
                            title="Click để sao chép MSV"
                            aria-label={`Sao chép mã sinh viên ${data.student.msv}`}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-mono tabular-nums font-bold bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-colors duration-200 cursor-pointer whitespace-nowrap"
                          >
                            <span>{data.student.msv}</span>
                            {copiedMsv ? (
                              <Check
                                className="w-3 h-3 text-emerald-700 dark:text-emerald-300 shrink-0"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy
                                className="w-3 h-3 text-muted-foreground shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground mt-1">
                          <span>
                            Lớp:{" "}
                            <strong className="text-foreground font-semibold">
                              {data.student.className}
                            </strong>
                          </span>
                          <span aria-hidden="true">•</span>
                          <span className="font-mono tabular-nums">
                            Ngày sinh:{" "}
                            <strong className="text-foreground font-semibold">
                              {data.student.dob}
                            </strong>
                          </span>
                          <span aria-hidden="true">•</span>
                          <span className="text-primary font-medium">{data.semester}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center shrink-0">
                      <div className="bg-secondary/50 px-4 py-2 rounded-xl border border-border text-right">
                        <span className="text-[11px] font-medium text-muted-foreground block">
                          Môn thi học kỳ
                        </span>
                        <span className="text-lg font-bold font-mono tabular-nums text-foreground">
                          {data.totalSubjects} môn
                        </span>
                      </div>

                      {data?.scores && data.scores.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveTab("scores")}
                          className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-colors duration-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          title="Bấm để xem ngay điểm thi trắc nghiệm và điểm học phần của bạn"
                        >
                          <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="font-mono tabular-nums">
                            Xem điểm thi ({data.scores.length} môn)
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Status Filter Bar & Section Header */}
              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileCheck2 className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <h3 className="text-base font-bold text-foreground tracking-tight truncate">
                      Lịch thi chi tiết ({data.schedules.length})
                    </h3>
                  </div>

                  {/* Filter Pills */}
                  <div
                    role="group"
                    aria-label="Lọc trạng thái ca thi"
                    className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
                  >
                    <button
                      type="button"
                      aria-pressed={filterStatus === "all"}
                      onClick={() => setFilterStatus("all")}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-medium transition-colors duration-200 shrink-0 inline-flex items-center gap-1.5 border cursor-pointer whitespace-nowrap",
                        filterStatus === "all"
                          ? "bg-primary text-primary-foreground border-primary font-semibold"
                          : "bg-card text-muted-foreground hover:text-foreground hover:bg-secondary border-border"
                      )}
                    >
                      <span>Tất cả</span>
                      <span className="text-[10px] font-mono opacity-85 tabular-nums">
                        ({scheduleCounts.all})
                      </span>
                    </button>

                    {scheduleCounts.today > 0 && (
                      <button
                        type="button"
                        aria-pressed={filterStatus === "today"}
                        onClick={() => setFilterStatus("today")}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-xs font-medium transition-colors duration-200 shrink-0 inline-flex items-center gap-1.5 border cursor-pointer whitespace-nowrap",
                          filterStatus === "today"
                            ? "bg-primary text-primary-foreground border-primary font-semibold"
                            : "bg-card text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 border-rose-500/30"
                        )}
                      >
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full shrink-0",
                            filterStatus === "today" ? "bg-primary-foreground" : "bg-rose-500"
                          )}
                          aria-hidden="true"
                        />
                        <span>Hôm nay</span>
                        <span className="text-[10px] font-mono opacity-85 tabular-nums">
                          ({scheduleCounts.today})
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      aria-pressed={filterStatus === "upcoming"}
                      onClick={() => setFilterStatus("upcoming")}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-medium transition-colors duration-200 shrink-0 inline-flex items-center gap-1.5 border cursor-pointer whitespace-nowrap",
                        filterStatus === "upcoming"
                          ? "bg-primary text-primary-foreground border-primary font-semibold"
                          : "bg-card text-muted-foreground hover:text-foreground hover:bg-secondary border-border"
                      )}
                    >
                      <span>Sắp thi</span>
                      <span className="text-[10px] font-mono opacity-85 tabular-nums">
                        ({scheduleCounts.upcoming})
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={filterStatus === "passed"}
                      onClick={() => setFilterStatus("passed")}
                      className={cn(
                        "px-3 py-1.5 rounded-xl text-xs font-medium transition-colors duration-200 shrink-0 inline-flex items-center gap-1.5 border cursor-pointer whitespace-nowrap",
                        filterStatus === "passed"
                          ? "bg-primary text-primary-foreground border-primary font-semibold"
                          : "bg-card text-muted-foreground hover:text-foreground hover:bg-secondary border-border"
                      )}
                    >
                      <span>Đã qua</span>
                      <span className="text-[10px] font-mono opacity-85 tabular-nums">
                        ({scheduleCounts.passed})
                      </span>
                    </button>
                  </div>
                </div>

                {/* Schedules Grid */}
                {filteredSchedules.length === 0 ? (
                  <div className="p-8 text-center bg-card border border-dashed border-border rounded-2xl space-y-2">
                    <p className="text-sm font-semibold text-foreground">
                      Không có ca thi nào trong mục này
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Chọn &ldquo;Tất cả&rdquo; để xem toàn bộ danh sách môn thi học kỳ.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {filteredSchedules.map((item, idx) => {
                      const dateParts = item.date ? item.date.split("/") : [];
                      const dayNumber = dateParts[0] || "--";
                      const monthNumber = dateParts[1] || "--";

                      return (
                        <article
                          key={idx}
                          className={cn(
                            "bg-card rounded-2xl border p-4 sm:p-5 transition-colors duration-200 flex flex-col justify-between gap-4 group min-w-0",
                            item.status === "today"
                              ? "border-rose-500/40 bg-rose-500/[0.03]"
                              : item.status === "upcoming"
                              ? "border-primary/30 hover:border-primary/60"
                              : "border-border opacity-90"
                          )}
                        >
                          {/* Header */}
                          <div className="flex items-start gap-3.5 min-w-0">
                            {/* Calendar Date Block */}
                            <div className="flex flex-col items-center justify-center w-14 h-14 rounded-xl bg-secondary/70 border border-border shrink-0 text-center">
                              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-primary">
                                Thg {monthNumber}
                              </span>
                              <span className="text-xl font-bold font-mono tabular-nums text-foreground leading-none mt-0.5">
                                {dayNumber}
                              </span>
                              <span className="text-[9px] text-muted-foreground font-semibold font-mono tabular-nums mt-0.5">
                                {item.time || "--:--"}
                              </span>
                            </div>

                            {/* Details */}
                            <div className="flex-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                                {getStatusBadge(item.status, item.countdownText)}
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-secondary text-foreground border border-border whitespace-nowrap">
                                  <MapPin
                                    className="w-3 h-3 text-primary shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Phòng {item.room}</span>
                                </span>
                              </div>

                              <h4 className="font-bold text-base text-foreground group-hover:text-primary transition-colors line-clamp-2 leading-snug">
                                {item.subject}
                              </h4>

                              {item.className && (
                                <p className="text-xs text-muted-foreground mt-1">
                                  Lớp:{" "}
                                  <span className="font-medium text-foreground">
                                    {item.className}
                                  </span>
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Score & Condition Chip */}
                          <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-secondary/40 border border-border/70 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <Award
                                className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0"
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <span className="text-muted-foreground block text-[10px] truncate">
                                  Điểm kiểm tra (KT)
                                </span>
                                <span
                                  className={cn(
                                    "text-xs font-bold font-mono tabular-nums",
                                    getScoreColor(item.testScore)
                                  )}
                                >
                                  {item.testScore !== null ? `${item.testScore}/10` : "Chưa có"}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 min-w-0">
                              {item.testScore !== null && item.testScore < 4.0 ? (
                                <AlertTriangle
                                  className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckCircle2
                                  className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0">
                                <span className="text-muted-foreground block text-[10px] truncate">
                                  Điều kiện dự thi
                                </span>
                                <span
                                  className={cn(
                                    "text-[11px] font-semibold truncate block",
                                    item.testScore === null
                                      ? "text-muted-foreground"
                                      : item.testScore >= 4.0
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : "text-rose-700 dark:text-rose-300"
                                  )}
                                >
                                  {item.testScore === null
                                    ? "Đang cập nhật"
                                    : item.testScore >= 8.5
                                    ? "Xuất sắc"
                                    : item.testScore >= 4.0
                                    ? "Đủ điều kiện"
                                    : "Cảnh báo"}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Action Footer */}
                          <div className="pt-2.5 border-t border-border/60 flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground font-mono tabular-nums whitespace-nowrap">
                              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span>{item.duration || "Trắc nghiệm máy iTest"}</span>
                            </span>

                            <Link
                              href={`/dashboard/quizzes?search=${encodeURIComponent(
                                item.searchKeyword || item.subject
                              )}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors duration-200 whitespace-nowrap"
                            >
                              <Play className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                              <span>Luyện đề môn này</span>
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Official Exam Result Status Box */}
              <section className="p-4 sm:p-5 rounded-2xl bg-card border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20 flex items-center justify-center shrink-0"
                    aria-hidden="true"
                  >
                    <GraduationCap className="w-5 h-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-foreground">
                      Lưu ý phòng thi &amp; Kết quả chính thức
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                      {data.examResultNote ||
                        "Sinh viên chú ý mang theo Thẻ sinh viên hoặc CCCD và có mặt trước giờ thi ít nhất 15 phút."}
                    </p>
                  </div>
                </div>

                <Link
                  href="/dashboard/history"
                  className="px-3.5 py-2 rounded-xl bg-secondary hover:bg-secondary/80 text-foreground border border-border text-xs font-semibold transition-colors duration-200 self-start sm:self-auto shrink-0 whitespace-nowrap"
                >
                  Xem lịch sử thi OpenQuiz
                </Link>
              </section>
            </>
          ) : null}
        </div>
      )}

      {/* TAB 2: KẾT QUẢ & ĐIỂM THI TRẮC NGHIỆM */}
      {activeTab === "scores" && (
        <div className="space-y-5" aria-busy={loading}>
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
                  trên cổng ITC HUBT. Điểm thi trắc nghiệm thường được cập nhật sau khi các ca thi hoàn tất.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => fetchSchedule(msvInput || savedMsv || "2823231208", true)}
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
                >
                  <RefreshCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Thử tải lại dữ liệu mới</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMsvInput("2823231208");
                    fetchSchedule("2823231208");
                  }}
                  className="px-4 py-2 rounded-xl bg-secondary text-secondary-foreground border border-border text-xs font-medium hover:bg-secondary/80 transition-colors duration-200 cursor-pointer"
                >
                  Xem dữ liệu mẫu (MSV 2823231208)
                </button>
              </div>
            </div>
          ) : (
            <>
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
                      <span className="px-2 py-0.5 rounded-md text-xs font-mono tabular-nums font-bold bg-primary/10 text-primary border border-primary/20 whitespace-nowrap">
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
                    <Printer
                      className="w-3.5 h-3.5 text-muted-foreground shrink-0"
                      aria-hidden="true"
                    />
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
                        <span className="text-emerald-700 dark:text-emerald-300">
                          Đã chép link
                        </span>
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

              {/* Toolbar */}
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
                    aria-label="Lọc môn học trong kết quả thi"
                    placeholder="Tìm tên môn học, xếp loại (A, B+...), ghi chú..."
                    className="w-full pl-10 pr-12 py-2 rounded-xl bg-card border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                  />
                  {scoreSearch && (
                    <button
                      type="button"
                      onClick={() => setScoreSearch("")}
                      aria-label="Xóa từ khóa lọc môn học"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      Xóa
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <span className="text-xs text-muted-foreground hidden sm:inline">
                    Chế độ xem:
                  </span>
                  <div
                    role="group"
                    aria-label="Chọn chế độ hiển thị điểm"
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

              {/* VIEW 1: BENTO CARDS */}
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

              {/* VIEW 2: FORMAL TABLE */}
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
                          <th className="py-3 px-3 text-center bg-secondary/80 font-bold">
                            Điểm KT
                          </th>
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
                            <td className="py-3.5 px-4 font-bold text-foreground">
                              {score.subject}
                            </td>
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

              {/* Informative Footer */}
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
            </>
          )}
        </div>
      )}

      {/* TAB 3: CUSTOM / PERSONAL SCHEDULE */}
      {activeTab === "custom" && (
        <div className="space-y-4">
          {customSchedules.length === 0 ? (
            <div className="p-12 text-center bg-card border border-dashed border-border rounded-2xl space-y-3">
              <Calendar
                className="w-10 h-10 text-muted-foreground/50 mx-auto"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-foreground">Chưa có lịch thi ghi chú</h2>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Bạn có thể thêm lịch thi của các môn khác (tự luận, đồ án, tiểu luận...) để theo dõi toàn bộ ngày thi tại một nơi.
              </p>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors duration-200 cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Thêm lịch thi ngay</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {customSchedules.map((item) => (
                <article
                  key={item.id}
                  className="bg-card rounded-2xl border border-border p-4 sm:p-5 flex flex-col justify-between gap-3 transition-colors duration-200 hover:border-primary/30"
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <h2 className="font-bold text-base text-foreground">{item.subject}</h2>
                      {item.note && (
                        <p className="text-xs text-muted-foreground mt-1">{item.note}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustom(item.id)}
                      className="p-1.5 text-muted-foreground hover:text-destructive rounded-lg hover:bg-destructive/10 transition-colors duration-200 cursor-pointer shrink-0"
                      title="Xóa lịch thi này"
                      aria-label={`Xóa lịch thi ${item.subject}`}
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-secondary/45 border border-border/70 text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Ngày</span>
                      <span className="font-mono tabular-nums font-semibold text-foreground">
                        {item.date || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Giờ</span>
                      <span className="font-mono tabular-nums font-semibold text-foreground">
                        {item.time || "—"}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Phòng</span>
                      <span className="font-semibold text-foreground">{item.room || "—"}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* MODAL: Thêm môn thi ghi chú */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-custom-schedule-title"
        >
          <div className="w-full max-w-md bg-card rounded-2xl border border-border shadow-2xl p-5 sm:p-6 space-y-4">
            <h2 id="add-custom-schedule-title" className="font-bold text-base text-foreground">
              Thêm lịch thi ghi chú
            </h2>

            <form onSubmit={handleAddCustom} className="space-y-3.5 text-xs">
              <div>
                <label
                  htmlFor="custom-subject"
                  className="font-semibold text-foreground block mb-1.5"
                >
                  Tên môn thi *
                </label>
                <input
                  id="custom-subject"
                  type="text"
                  required
                  placeholder="Ví dụ: Triết học Mác - Lênin, Đồ án chuyên ngành..."
                  value={newCustom.subject}
                  onChange={(e) => setNewCustom({ ...newCustom, subject: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-foreground placeholder:text-muted-foreground text-sm focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="custom-date"
                    className="font-semibold text-foreground block mb-1.5"
                  >
                    Ngày thi
                  </label>
                  <input
                    id="custom-date"
                    type="date"
                    value={newCustom.date}
                    onChange={(e) => setNewCustom({ ...newCustom, date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-background border border-border text-foreground text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="custom-time"
                    className="font-semibold text-foreground block mb-1.5"
                  >
                    Giờ thi
                  </label>
                  <input
                    id="custom-time"
                    type="time"
                    value={newCustom.time}
                    onChange={(e) => setNewCustom({ ...newCustom, time: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl bg-background border border-border text-foreground text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="custom-room"
                  className="font-semibold text-foreground block mb-1.5"
                >
                  Phòng thi / Giảng đường
                </label>
                <input
                  id="custom-room"
                  type="text"
                  placeholder="Ví dụ: B201, Hội trường lớn..."
                  value={newCustom.room}
                  onChange={(e) => setNewCustom({ ...newCustom, room: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-foreground placeholder:text-muted-foreground text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="custom-note"
                  className="font-semibold text-foreground block mb-1.5"
                >
                  Ghi chú thêm
                </label>
                <input
                  id="custom-note"
                  type="text"
                  placeholder="Ví dụ: Mang thẻ sinh viên, nộp báo cáo trước 1 ngày..."
                  value={newCustom.note}
                  onChange={(e) => setNewCustom({ ...newCustom, note: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-foreground placeholder:text-muted-foreground text-xs focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-colors"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl border border-border bg-secondary text-foreground hover:bg-secondary/80 font-semibold transition-colors duration-200 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-primary text-primary-foreground font-semibold hover:bg-primary/90 transition-colors duration-200 cursor-pointer"
                >
                  Lưu lịch thi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
