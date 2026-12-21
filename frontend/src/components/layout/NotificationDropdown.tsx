"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import Link from "next/link";
import { Bell, Sparkles, Megaphone, Zap, Calendar, PlusCircle, Check } from "lucide-react";
import api from "@/lib/axios";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";

export interface NotificationItem {
  id: number | string;
  type: "feature" | "update" | "system" | string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
  link?: string;
}

interface ApiNotification {
  id: number | string;
  type: string;
  title: string;
  message: string;
  is_read?: boolean;
  created_at: string;
  link?: string;
}

const SYSTEM_FEATURE_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "feat-scores",
    type: "feature",
    title: "Tra cứu Bảng điểm thi trắc nghiệm HUBT",
    message:
      "Xem điểm thi trắc nghiệm, điểm điều kiện KT, điểm học phần HP và GPA quy đổi thang điểm 4 trực tiếp từ hệ thống ITC với giao diện bảng điểm chuẩn trường.",
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 30).toISOString(),
    link: "/dashboard/scores",
  },
  {
    id: "feat-ai",
    type: "feature",
    title: "Trợ lý AI Gemini thông minh",
    message:
      "Tích hợp trực tiếp khi làm bài thi: bấm 'Hỏi AI' để được giải thích chi tiết, phản biện đáp án và gợi ý mẹo nhớ siêu tốc.",
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString(),
    link: "/dashboard/quizzes",
  },
  {
    id: "feat-auto-next",
    type: "update",
    title: "Tùy chỉnh tốc độ nhảy câu (Auto-Next)",
    message:
      "Chọn đáp án là tự động chuyển câu. Bạn có thể chọn tốc độ tức thì (0s), 0.5s, 1s, 2s hoặc tắt theo ý muốn kèm âm thanh phản hồi.",
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
    link: "/dashboard/quizzes",
  },
  {
    id: "feat-schedule",
    type: "system",
    title: "Tự động đồng bộ Lịch thi ITC HUBT",
    message:
      "Tra cứu phòng thi, ca thi, đếm ngược ngày thi và hệ thống tự động ưu tiên đề thi của các môn thi diễn ra hôm nay.",
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    link: "/dashboard/schedule",
  },
  {
    id: "feat-bookmarks",
    type: "feature",
    title: "Sổ tay lưu câu hỏi khó (Bookmarks)",
    message:
      "Lưu lại bất kỳ câu hỏi nào cần lưu ý bằng cách bấm biểu tượng Bookmark để mở sổ tay ôn luyện riêng biệt bất cứ lúc nào.",
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    link: "/dashboard/bookmarks",
  },
  {
    id: "feat-itest",
    type: "update",
    title: "Chế độ thi iTest Chuẩn Phòng Máy HUBT",
    message:
      "Mô phỏng 100% giao diện phần mềm thi tin học của trường: thẻ sinh viên, lưới câu hỏi và thanh điều hướng thực tế.",
    is_read: false,
    created_at: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    link: "/dashboard/quizzes",
  },
];

const STORAGE_KEY = "openquiz_read_notifications";

export function NotificationDropdown() {
  const { user } = useAuthStore();
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isOwnerOrAdmin = useMemo(() => user?.role === "admin", [user]);

  const getReadIds = (): string[] => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  };

  const saveReadIds = (ids: (string | number)[]) => {
    if (typeof window === "undefined") return;
    try {
      const current = getReadIds();
      const next = Array.from(new Set([...current, ...ids.map(String)]));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (e) {
      console.error(e);
    }
  };

  const fetchNotifications = async () => {
    const readIds = new Set(getReadIds());

    const baseList: NotificationItem[] = SYSTEM_FEATURE_NOTIFICATIONS.map((item) => ({
      ...item,
      is_read: readIds.has(String(item.id)),
    }));

    try {
      const { data } = await api.get("/notifications");
      if (data?.success && Array.isArray(data.data?.notifications)) {
        const backendItems: NotificationItem[] = (
          data.data.notifications as ApiNotification[]
        ).map((n) => ({
          ...n,
          is_read: Boolean(n.is_read) || readIds.has(String(n.id)),
        }));

        const merged = [...backendItems, ...baseList];
        setNotifications(merged);
        return;
      }
    } catch {
      // Fallback to local notifications
    }

    setNotifications(baseList);
  };

  useEffect(() => {
    fetchNotifications();

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.is_read).length,
    [notifications]
  );

  const markAsRead = async (id?: string | number) => {
    if (id !== undefined) {
      saveReadIds([id]);
      setNotifications((prev) =>
        prev.map((n) => (String(n.id) === String(id) ? { ...n, is_read: true } : n))
      );
      if (typeof id === "number") {
        try {
          await api.post("/notifications/read", { notification_id: id });
        } catch {}
      }
    } else {
      const allIds = notifications.map((n) => n.id);
      saveReadIds(allIds);
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      try {
        await api.post("/notifications/read", {});
      } catch {}
    }
  };

  const getTimeAgo = (dateStr: string) => {
    const diff = Math.floor((new Date().getTime() - new Date(dateStr).getTime()) / 1000);
    if (isNaN(diff) || diff < 60) return "Vừa xong";
    if (diff < 3600) return `${Math.floor(diff / 60)} phút trước`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} giờ trước`;
    return `${Math.floor(diff / 86400)} ngày trước`;
  };

  const getIcon = (type: string) => {
    switch (type) {
      case "feature":
        return <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />;
      case "update":
        return (
          <Zap className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        );
      case "system":
        return (
          <Calendar
            className="w-4 h-4 text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          />
        );
      default:
        return <Megaphone className="w-4 h-4 text-primary" aria-hidden="true" />;
    }
  };

  const displayedList = useMemo(() => {
    if (filter === "unread") {
      return notifications.filter((n) => !n.is_read);
    }
    return notifications;
  }, [notifications, filter]);

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? `Thông báo hệ thống (${unreadCount} chưa đọc)`
            : "Thông báo hệ thống"
        }
        className={cn(
          "relative p-2 transition-colors duration-200 rounded-xl cursor-pointer",
          isOpen
            ? "bg-secondary text-foreground"
            : "text-muted-foreground hover:text-foreground hover:bg-secondary"
        )}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 flex h-2 w-2 items-center justify-center rounded-full bg-primary ring-2 ring-background"
          />
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Thông báo hệ thống"
          className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 max-h-[85vh] flex flex-col bg-card border border-border rounded-2xl shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150 origin-top-right"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border bg-secondary/30">
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-foreground text-xs sm:text-sm flex items-center gap-2 min-w-0">
                <span className="truncate">Thông báo</span>
                {unreadCount > 0 && (
                  <span className="bg-primary/10 text-primary text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded-md border border-primary/20 tabular-nums whitespace-nowrap shrink-0">
                    {unreadCount} mới
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => markAsRead()}
                    className="text-[11px] text-muted-foreground hover:text-foreground transition-colors duration-200 font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Đã đọc hết</span>
                  </button>
                )}
                {isOwnerOrAdmin && (
                  <Link
                    href="/dashboard/admin/notifications"
                    onClick={() => setIsOpen(false)}
                    className="text-[11px] bg-primary/10 hover:bg-primary/15 text-primary border border-primary/20 px-2 py-0.5 rounded-lg font-medium flex items-center gap-1 transition-colors duration-200 whitespace-nowrap"
                  >
                    <PlusCircle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Phát tin</span>
                  </Link>
                )}
              </div>
            </div>

            {/* Filter tabs */}
            <div
              className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-border text-xs"
              role="group"
              aria-label="Lọc thông báo"
            >
              <button
                type="button"
                onClick={() => setFilter("all")}
                aria-pressed={filter === "all"}
                className={cn(
                  "px-2.5 py-1 rounded-lg font-medium transition-colors duration-200 text-xs cursor-pointer font-mono tabular-nums whitespace-nowrap",
                  filter === "all"
                    ? "bg-card text-foreground border border-border shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Tất cả ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("unread")}
                aria-pressed={filter === "unread"}
                className={cn(
                  "px-2.5 py-1 rounded-lg font-medium transition-colors duration-200 text-xs cursor-pointer font-mono tabular-nums whitespace-nowrap",
                  filter === "unread"
                    ? "bg-card text-foreground border border-border shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                Chưa đọc ({unreadCount})
              </button>
            </div>
          </div>

          {/* List */}
          <div className="overflow-y-auto overscroll-contain flex-1 divide-y divide-border">
            {displayedList.length === 0 ? (
              <div className="px-4 py-10 text-center flex flex-col items-center justify-center">
                <Bell
                  className="w-8 h-8 text-muted-foreground/40 mb-2.5"
                  aria-hidden="true"
                />
                <p className="text-xs font-medium text-foreground">Không có thông báo nào</p>
                <p className="text-[11px] text-muted-foreground mt-1">
                  {filter === "unread"
                    ? "Bạn đã đọc tất cả thông báo mới."
                    : "Chưa có thông báo nào được tạo."}
                </p>
              </div>
            ) : (
              displayedList.map((n) => (
                <article
                  key={n.id}
                  className={cn(
                    "p-3.5 transition-colors duration-200 hover:bg-secondary/50 relative group",
                    !n.is_read ? "bg-primary/[0.03]" : ""
                  )}
                >
                  <button
                    type="button"
                    onClick={() => markAsRead(n.id)}
                    className="flex items-start gap-3 w-full text-left cursor-pointer"
                  >
                    <div className="p-2 rounded-lg shrink-0 border border-border bg-secondary/50">
                      {getIcon(n.type)}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={cn(
                            "text-xs font-semibold leading-snug line-clamp-2",
                            !n.is_read ? "text-foreground" : "text-muted-foreground"
                          )}
                        >
                          {n.title}
                        </p>
                        {!n.is_read && (
                          <span
                            aria-label="Chưa đọc"
                            className="w-1.5 h-1.5 rounded-full bg-primary shrink-0 mt-1.5"
                          />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
                        {n.message}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-1.5 pl-11">
                    <span className="text-[10px] font-mono text-muted-foreground tabular-nums">
                      {getTimeAgo(n.created_at)}
                    </span>
                    {n.link && (
                      <Link
                        href={n.link}
                        onClick={() => {
                          markAsRead(n.id);
                          setIsOpen(false);
                        }}
                        className="text-[11px] font-medium text-primary hover:underline whitespace-nowrap"
                      >
                        Xem chi tiết &rarr;
                      </Link>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="p-2.5 border-t border-border bg-secondary/30 flex items-center justify-between gap-2 text-[11px] text-muted-foreground px-4">
            <span className="truncate">Hệ thống thông báo OpenQuiz</span>
            {isOwnerOrAdmin ? (
              <Link
                href="/dashboard/admin/notifications"
                onClick={() => setIsOpen(false)}
                className="font-medium text-primary hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Quản trị</span> &rarr;
              </Link>
            ) : (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap shrink-0">
                Trực tuyến
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
