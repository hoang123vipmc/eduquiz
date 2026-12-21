"use client";

import React, { useState, useEffect } from "react";
import api from "@/lib/axios";
import { useAuthStore } from "@/store/authStore";
import { Loader2, Megaphone, CheckCircle2, AlertCircle, Send } from "lucide-react";
import { cn } from "@/lib/utils";

interface NotificationHistoryItem {
  type: string;
  title: string;
  message: string;
  created_at: string;
}

export default function AdminNotificationsPage() {
  const { user: authUser } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<NotificationHistoryItem[]>([]);

  const [form, setForm] = useState({
    title: "",
    message: "",
    type: "feature",
  });

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isSuperAdmin = authUser?.role === "admin";

  useEffect(() => {
    if (isSuperAdmin) {
      fetchHistory();
    }
  }, [isSuperAdmin]);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3000);
  };

  const fetchHistory = async () => {
    try {
      const { data } = await api.get("/admin/notifications");
      if (data.success) {
        setHistory(data.data);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.message.trim()) {
      showToast("error", "Vui lòng nhập đầy đủ thông tin.");
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post("/admin/notifications", form);
      if (data.success) {
        showToast("success", data.message);
        setForm({ title: "", message: "", type: "feature" });
        fetchHistory();
      }
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Có lỗi xảy ra.";
      showToast("error", message);
    } finally {
      setLoading(false);
    }
  };

  if (!authUser) {
    return (
      <div className="flex justify-center py-20" aria-busy="true" role="status">
        <Loader2 className="w-7 h-7 animate-spin text-primary" aria-hidden="true" />
      </div>
    );
  }

  if (!isSuperAdmin) return null;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "fixed top-5 right-5 z-[100] flex items-center gap-2.5 px-4 py-3 rounded-xl text-sm font-medium shadow-lg border bg-card",
            toast.type === "success"
              ? "text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
              : "text-rose-700 dark:text-rose-300 border-rose-500/30"
          )}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      <header className="flex items-center gap-3.5 pb-4 border-b border-border">
        <span
          className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0"
          aria-hidden="true"
        >
          <Megaphone className="w-5 h-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground truncate">
            Phát thông báo hệ thống
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-0.5">
            Tạo thông báo về tính năng mới, cập nhật cho toàn bộ người dùng.
          </p>
        </div>
      </header>

      <div className="grid md:grid-cols-2 gap-5">
        <section className="bg-card border border-border rounded-2xl p-5 sm:p-6 h-fit">
          <h2 className="text-base font-bold text-foreground mb-4 pb-3 border-b border-border/70">
            Tạo thông báo mới
          </h2>
          <form onSubmit={handleSend} className="space-y-4">
            <div>
              <label
                htmlFor="notif-type"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Loại thông báo
              </label>
              <select
                id="notif-type"
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value })}
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors cursor-pointer"
              >
                <option value="feature">Tính năng mới</option>
                <option value="update">Cập nhật nội dung</option>
                <option value="system">Bảo trì / Hệ thống</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="notif-title"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Tiêu đề
              </label>
              <input
                id="notif-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="VD: Tính năng thi thử iTest..."
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="notif-message"
                className="block text-xs font-semibold text-foreground mb-1.5"
              >
                Nội dung chi tiết
              </label>
              <textarea
                id="notif-message"
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="Nội dung thông báo tới người dùng..."
                rows={4}
                className="w-full bg-background border border-border rounded-xl px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm py-2.5 px-4 rounded-xl transition-colors duration-200 disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span>Phát thông báo cho TẤT CẢ</span>
            </button>
          </form>
        </section>

        <section className="bg-card border border-border rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4 pb-3 border-b border-border/70">
            <h2 className="text-base font-bold text-foreground">Lịch sử đã phát</h2>
            <span className="text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md bg-secondary text-muted-foreground border border-border whitespace-nowrap">
              {history.length}
            </span>
          </div>
          {history.length === 0 ? (
            <div className="text-center py-12 px-4 rounded-xl border border-dashed border-border bg-secondary/30">
              <p className="text-sm text-muted-foreground">Chưa có thông báo nào.</p>
            </div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-1">
              {history.map((n, i) => (
                <article
                  key={i}
                  className="p-4 rounded-xl border border-border bg-secondary/30 transition-colors duration-200 hover:border-primary/30"
                >
                  <div className="flex flex-wrap gap-2 items-center justify-between mb-2">
                    <span
                      className={cn(
                        "px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border whitespace-nowrap",
                        n.type === "feature"
                          ? "bg-primary/10 text-primary border-primary/20"
                          : n.type === "update"
                          ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                          : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                      )}
                    >
                      {n.type}
                    </span>
                    <time className="text-xs font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                      {new Date(n.created_at).toLocaleDateString("vi-VN")}
                    </time>
                  </div>
                  <h3 className="font-semibold text-sm text-foreground">{n.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                    {n.message}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
