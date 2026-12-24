"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  Clock,
  EyeOff,
  MapPin,
  Power,
  Settings2,
  StickyNote,
  Timer,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { soundManager } from "@/lib/soundEffects";
import {
  ALERT_MINUTE_PRESETS,
  DEFAULT_EXAM_COUNTDOWN_CONFIG,
  EXAM_COUNTDOWN_EVENT,
  EXAM_COUNTDOWN_STORAGE_KEY,
  ExamCountdownConfig,
  ResolvedExamTarget,
  ScheduleLikeItem,
  clearDismissedAlertKey,
  formatCountdown,
  parseLocalDateTimeInput,
  pickNearestUpcomingExam,
  readDismissedAlertKey,
  readExamCountdownConfig,
  saveDismissedAlertKey,
  saveExamCountdownConfig,
  shouldTriggerExamAlert,
} from "@/lib/examCountdown";

interface ExamClockCountdownProps {
  variant?: "topbar" | "floating";
}

const SCHEDULE_CACHE_TTL_MS = 15 * 60_000;

function readCustomSchedules(): ScheduleLikeItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem("openquiz_custom_schedules");
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScheduleLikeItem[]) : [];
  } catch {
    return [];
  }
}

function readCachedHubtSchedules(msv: string): ScheduleLikeItem[] | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(`openquiz_schedule_cache_v1_${msv}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; schedules?: ScheduleLikeItem[] };
    if (
      typeof parsed.savedAt === "number" &&
      Date.now() - parsed.savedAt < SCHEDULE_CACHE_TTL_MS &&
      Array.isArray(parsed.schedules)
    ) {
      return parsed.schedules;
    }
  } catch {
    // Ignore malformed cache snapshot.
  }
  return null;
}

function writeCachedHubtSchedules(msv: string, schedules: ScheduleLikeItem[]): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(
      `openquiz_schedule_cache_v1_${msv}`,
      JSON.stringify({ savedAt: Date.now(), schedules })
    );
  } catch {
    // Ignore storage quota errors.
  }
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatTargetDisplay(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleString("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ExamClockCountdown({ variant = "topbar" }: ExamClockCountdownProps) {
  const { user } = useAuthStore();
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState<ExamCountdownConfig>(DEFAULT_EXAM_COUNTDOWN_CONFIG);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [open, setOpen] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [draft, setDraft] = useState<ExamCountdownConfig>(DEFAULT_EXAM_COUNTDOWN_CONFIG);
  const [hubtSchedules, setHubtSchedules] = useState<ScheduleLikeItem[]>([]);
  const [customSchedules, setCustomSchedules] = useState<ScheduleLikeItem[]>([]);
  const [alertOpen, setAlertOpen] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const soundPlayedKeyRef = useRef<string | null>(null);
  const savedTimerRef = useRef<number | null>(null);

  const syncFromStorage = useCallback(() => {
    const next = readExamCountdownConfig();
    setConfig(next);
    setCustomSchedules(readCustomSchedules());
  }, []);

  useEffect(() => {
    setMounted(true);
    setNowMs(Date.now());
    syncFromStorage();

    const onConfigEvent = () => syncFromStorage();
    const onStorage = (e: StorageEvent) => {
      if (e.key === EXAM_COUNTDOWN_STORAGE_KEY || e.key === "openquiz_custom_schedules") {
        syncFromStorage();
      }
    };
    window.addEventListener(EXAM_COUNTDOWN_EVENT, onConfigEvent);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EXAM_COUNTDOWN_EVENT, onConfigEvent);
      window.removeEventListener("storage", onStorage);
      if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    };
  }, [syncFromStorage]);

  // Only tick while enabled (zero background work when disabled).
  useEffect(() => {
    if (!mounted || !config.enabled) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [mounted, config.enabled]);

  // Only load HUBT schedule when enabled and in auto mode.
  useEffect(() => {
    if (!mounted || !config.enabled || config.source !== "auto") return;
    const msv =
      user?.student_id ||
      (typeof window !== "undefined" ? localStorage.getItem("openquiz_saved_msv") || "" : "");
    if (!msv.trim()) return;

    const cached = readCachedHubtSchedules(msv);
    if (cached) {
      setHubtSchedules(cached);
      return;
    }

    let active = true;
    fetch(`/api/schedule?msv=${encodeURIComponent(msv)}`)
      .then((res) => res.json())
      .then((json) => {
        if (!active || !json?.success || !Array.isArray(json?.data?.schedules)) return;
        const list = json.data.schedules as ScheduleLikeItem[];
        setHubtSchedules(list);
        writeCachedHubtSchedules(msv, list);
      })
      .catch(() => {
        // Silently ignore schedule fetch errors for optional widget.
      });
    return () => {
      active = false;
    };
  }, [mounted, config.enabled, config.source, user?.student_id]);

  // Close popover on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const target: ResolvedExamTarget | null = useMemo(() => {
    if (!config.enabled) return null;
    if (config.source === "custom") {
      const targetMs = parseLocalDateTimeInput(config.targetIso);
      if (targetMs === null) return null;
      return {
        id: `manual:${config.subject}:${targetMs}`,
        subject: config.subject.trim() || "Môn thi sắp tới",
        targetMs,
        sourceLabel: "Tự đặt giờ thi",
      };
    }
    return pickNearestUpcomingExam(hubtSchedules, customSchedules, nowMs);
  }, [config.enabled, config.source, config.subject, config.targetIso, hubtSchedules, customSchedules, nowMs]);

  const diffMs = target ? target.targetMs - nowMs : null;
  const countdown = diffMs !== null ? formatCountdown(diffMs) : null;
  const alertKey = target ? `${target.id}:${config.alertMinutes}` : "";
  const isUrgent = Boolean(
    target &&
      diffMs !== null &&
      diffMs > 0 &&
      config.alertMinutes > 0 &&
      diffMs <= config.alertMinutes * 60_000
  );

  // Trigger pre-exam alert banner (+ optional chime) once per target/threshold.
  useEffect(() => {
    if (!mounted || !config.enabled || !target || diffMs === null) {
      setAlertOpen(false);
      return;
    }
    const dismissedKey = readDismissedAlertKey();
    const shouldShow = shouldTriggerExamAlert(diffMs, config.alertMinutes, dismissedKey, alertKey);
    if (shouldShow) {
      setAlertOpen(true);
      if (config.soundAlert && soundPlayedKeyRef.current !== alertKey) {
        soundPlayedKeyRef.current = alertKey;
        soundManager.playFinish();
      }
    } else if (!isUrgent) {
      setAlertOpen(false);
    }
  }, [mounted, config.enabled, target, diffMs, config.alertMinutes, config.soundAlert, alertKey, isUrgent]);

  const handleToggleOpen = () => {
    if (!open) {
      setDraft(config);
      setSavedFeedback(false);
    }
    setOpen((v) => !v);
  };

  const handleSetHidden = (hidden: boolean) => {
    const next: ExamCountdownConfig = { ...config, hidden };
    setConfig(next);
    saveExamCountdownConfig(next);
    if (hidden) setOpen(false);
  };

  const handleDisable = () => {
    const next: ExamCountdownConfig = { ...config, enabled: false };
    setConfig(next);
    saveExamCountdownConfig(next);
    setOpen(false);
    setAlertOpen(false);
  };

  const handleSaveDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedAlert = Math.min(1440, Math.max(0, Math.round(Number(draft.alertMinutes) || 0)));
    const next: ExamCountdownConfig = {
      ...draft,
      enabled: true,
      subject: draft.subject.trim(),
      note: draft.note.trim(),
      alertMinutes: normalizedAlert,
    };
    const thresholdOrTargetChanged =
      next.source !== config.source ||
      next.targetIso !== config.targetIso ||
      next.alertMinutes !== config.alertMinutes;
    if (thresholdOrTargetChanged) {
      clearDismissedAlertKey();
      soundPlayedKeyRef.current = null;
    }
    setConfig(next);
    setDraft(next);
    saveExamCountdownConfig(next);
    setSavedFeedback(true);
    if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    savedTimerRef.current = window.setTimeout(() => setSavedFeedback(false), 2000);
  };

  const handleDismissAlert = () => {
    if (alertKey) saveDismissedAlertKey(alertKey);
    setAlertOpen(false);
  };

  if (!mounted || !config.enabled) return null;

  const nowDate = new Date(nowMs);
  const liveClockText = `${pad2(nowDate.getHours())}:${pad2(nowDate.getMinutes())}:${pad2(nowDate.getSeconds())}`;
  const liveDateLabel = nowDate.toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const combinedNote = config.note.trim() || target?.scheduleNote || "";

  const isFloating = variant === "floating";

  return (
    <div
      ref={containerRef}
      className={cn(
        "print:hidden",
        isFloating ? "fixed bottom-20 lg:bottom-4 right-4 z-[60]" : "relative shrink-0"
      )}
    >
      {/* Hidden Compact State */}
      {config.hidden ? (
        <button
          type="button"
          onClick={() => handleSetHidden(false)}
          aria-label="Hiện đồng hồ và đếm ngược giờ thi"
          title="Hiện đồng hồ & đếm ngược giờ thi"
          className={cn(
            "relative flex items-center justify-center transition-colors duration-200 cursor-pointer",
            isFloating
              ? "liquid-glass-surface w-10 h-10 rounded-full text-foreground hover:brightness-105"
              : "w-9 h-9 rounded-xl text-muted-foreground hover:text-foreground hover:bg-secondary"
          )}
        >
          <Clock className={cn("w-4 h-4", isUrgent && "text-amber-600 dark:text-amber-400")} aria-hidden="true" />
          {isUrgent && (
            <span
              className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-500 animate-pulse motion-reduce:animate-none"
              aria-hidden="true"
            />
          )}
        </button>
      ) : (
        /* Visible Live Clock + Countdown Pill */
        <button
          type="button"
          onClick={handleToggleOpen}
          aria-expanded={open}
          aria-label="Mở đồng hồ và đếm ngược giờ thi"
          title={
            target && countdown
              ? `${target.subject} • ${countdown.fullText}${combinedNote ? ` • ${combinedNote}` : ""}`
              : "Đồng hồ thời gian thực • Bấm để đặt giờ thi & ghi chú"
          }
          className={cn(
            "inline-flex items-center gap-2 transition-colors duration-200 cursor-pointer whitespace-nowrap",
            isFloating
              ? cn(
                  "liquid-glass-surface h-10 px-3 rounded-full text-xs",
                  isUrgent && "ring-1 ring-amber-500/60"
                )
              : cn(
                  "h-9 px-2.5 sm:px-3 rounded-xl border text-xs",
                  isUrgent
                    ? "bg-amber-500/10 border-amber-500/40 text-amber-800 dark:text-amber-300 hover:bg-amber-500/15"
                    : "bg-secondary/60 hover:bg-secondary border-border text-foreground"
                )
          )}
        >
          <Clock
            className={cn(
              "w-3.5 h-3.5 shrink-0",
              isUrgent ? "text-amber-600 dark:text-amber-400" : "text-primary"
            )}
            aria-hidden="true"
          />
          <span className="font-mono font-semibold tabular-nums text-[11px] sm:text-xs">
            {liveClockText}
          </span>
          <span className="hidden sm:inline-block h-3.5 w-px bg-border" aria-hidden="true" />
          <span
            className={cn(
              "hidden sm:inline-flex items-center gap-1 font-mono tabular-nums text-[11px]",
              isUrgent
                ? "font-bold text-amber-700 dark:text-amber-300"
                : countdown?.isPast
                ? "font-semibold text-rose-600 dark:text-rose-400"
                : "text-muted-foreground"
            )}
          >
            <Timer className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>{countdown ? countdown.compactText : "Đặt giờ thi"}</span>
          </span>
        </button>
      )}

      {/* Interactive Popover */}
      {open && !config.hidden && (
        <div
          role="dialog"
          aria-label="Đồng hồ và đếm ngược giờ thi"
          className={cn(
            "w-[330px] max-w-[calc(100vw-24px)] max-h-[min(82dvh,560px)] overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl p-4 space-y-3.5 z-[70]",
            isFloating ? "fixed bottom-32 lg:bottom-16 right-4" : "fixed sm:absolute top-14 sm:top-full right-3 sm:right-0 sm:mt-2"
          )}
        >
          {/* Popover Header */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border/70">
            <div className="flex items-center gap-2 min-w-0">
              <Clock className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span className="text-xs font-bold text-foreground truncate">
                Đồng hồ &amp; Đếm ngược thi
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleSetHidden(true)}
                title="Ẩn gọn thành biểu tượng"
                aria-label="Ẩn gọn đồng hồ"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleDisable}
                title="Tắt hẳn (bật lại trong Cài đặt → Giao diện)"
                aria-label="Tắt hẳn đồng hồ và đếm ngược"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer"
              >
                <Power className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Đóng bảng đồng hồ"
                className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Real-time Clock */}
          <div className="rounded-xl bg-secondary/45 border border-border/70 px-3.5 py-2.5 text-center">
            <p className="font-mono font-bold tabular-nums text-2xl tracking-tight text-foreground leading-none">
              {liveClockText}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1 capitalize">{liveDateLabel}</p>
          </div>

          {/* Active Exam Countdown */}
          {target && countdown ? (
            <div
              className={cn(
                "rounded-xl border p-3 space-y-2.5",
                isUrgent
                  ? "bg-amber-500/10 border-amber-500/35"
                  : countdown.isPast
                  ? "bg-rose-500/10 border-rose-500/30"
                  : "bg-primary/[0.04] border-primary/20"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-muted-foreground">
                    {target.sourceLabel}
                  </span>
                  <p className="text-sm font-bold text-foreground leading-snug line-clamp-2">
                    {target.subject}
                  </p>
                </div>
                {isUrgent && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold whitespace-nowrap shrink-0">
                    <Bell className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Còn {countdown.remainingMinutes}p</span>
                  </span>
                )}
              </div>

              {countdown.isPast ? (
                <p className="text-center text-sm font-bold text-rose-600 dark:text-rose-400 py-1">
                  Đã đến giờ thi!
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {[
                    { label: "Ngày", value: pad2(countdown.days) },
                    { label: "Giờ", value: pad2(countdown.hours) },
                    { label: "Phút", value: pad2(countdown.minutes) },
                    { label: "Giây", value: pad2(countdown.seconds) },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="rounded-lg bg-card border border-border/80 py-1.5"
                    >
                      <span className="block font-mono font-bold tabular-nums text-base text-foreground leading-none">
                        {unit.value}
                      </span>
                      <span className="block text-[10px] text-muted-foreground mt-0.5">
                        {unit.label}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                  <Timer className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{formatTargetDisplay(target.targetMs)}</span>
                </span>
                {target.room && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>{target.room}</span>
                  </span>
                )}
              </div>

              {combinedNote && (
                <div className="rounded-lg bg-card/85 border border-border/80 px-2.5 py-2 text-xs text-foreground flex items-start gap-2">
                  <StickyNote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed break-words">{combinedNote}</p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-secondary/25 p-3 text-center space-y-1">
              <p className="text-xs font-semibold text-foreground">Chưa có lịch thi sắp tới</p>
              <p className="text-[11px] text-muted-foreground">
                Bấm &ldquo;Tùy chỉnh &amp; Ghi chú&rdquo; bên dưới để tự đặt giờ thi và nhắc nhở.
              </p>
              {combinedNote && (
                <p className="text-xs text-foreground pt-1 flex items-center justify-center gap-1.5">
                  <StickyNote className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{combinedNote}</span>
                </p>
              )}
            </div>
          )}

          {/* Toggle Inline Editor */}
          <button
            type="button"
            onClick={() => {
              if (!showEditor) setDraft(config);
              setShowEditor((v) => !v);
            }}
            className="w-full h-8 rounded-xl border border-border bg-secondary/50 hover:bg-secondary text-xs font-semibold text-foreground inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
            <span>{showEditor ? "Ẩn tùy chỉnh" : "Tùy chỉnh & Ghi chú"}</span>
          </button>

          {showEditor && (
            <form onSubmit={handleSaveDraft} className="space-y-3 pt-1 border-t border-border/70">
              {/* Source Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-secondary border border-border/70">
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, source: "auto" }))}
                  aria-pressed={draft.source === "auto"}
                  className={cn(
                    "py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer",
                    draft.source === "auto"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Tự động (Lịch thi)
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, source: "custom" }))}
                  aria-pressed={draft.source === "custom"}
                  className={cn(
                    "py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer",
                    draft.source === "custom"
                      ? "bg-card text-foreground shadow-2xs"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  Tự đặt giờ thi
                </button>
              </div>

              {draft.source === "custom" && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Tên môn thi / Sự kiện
                    </label>
                    <input
                      type="text"
                      value={draft.subject}
                      onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))}
                      placeholder="VD: Java Di Động - Ca 2"
                      className="w-full h-8 rounded-lg bg-background border border-border px-2.5 text-xs text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Ngày &amp; giờ thi
                    </label>
                    <input
                      type="datetime-local"
                      value={draft.targetIso}
                      onChange={(e) => setDraft((d) => ({ ...d, targetIso: e.target.value }))}
                      className="w-full h-8 rounded-lg bg-background border border-border px-2.5 text-xs font-mono text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                  Ghi chú nhắc nhở
                </label>
                <textarea
                  rows={2}
                  value={draft.note}
                  onChange={(e) => setDraft((d) => ({ ...d, note: e.target.value }))}
                  placeholder="VD: Phòng A302 - Mang thẻ SV, đến sớm 15p"
                  className="w-full rounded-lg bg-background border border-border px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:border-primary resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-muted-foreground">
                  Báo trước giờ thi (phút)
                </label>
                <div className="flex flex-wrap items-center gap-1">
                  {ALERT_MINUTE_PRESETS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, alertMinutes: m }))}
                      aria-pressed={draft.alertMinutes === m}
                      className={cn(
                        "px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer",
                        draft.alertMinutes === m
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-background text-muted-foreground border-border hover:text-foreground"
                      )}
                    >
                      {m === 0 ? "Tắt" : `${m}p`}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={0}
                    max={1440}
                    value={draft.alertMinutes}
                    onChange={(e) =>
                      setDraft((d) => ({
                        ...d,
                        alertMinutes: Math.min(1440, Math.max(0, Number(e.target.value) || 0)),
                      }))
                    }
                    aria-label="Số phút báo trước giờ thi"
                    className="w-16 h-7 rounded-lg bg-background border border-border px-2 text-xs font-mono tabular-nums text-foreground focus:outline-none focus:border-primary ml-auto"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs text-foreground">
                  {draft.soundAlert ? (
                    <Volume2 className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  )}
                  <span>Âm thanh cảnh báo</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draft.soundAlert}
                  aria-label="Bật hoặc tắt âm thanh cảnh báo giờ thi"
                  onClick={() => setDraft((d) => ({ ...d, soundAlert: !d.soundAlert }))}
                  className={cn(
                    "w-9 h-5 rounded-full transition-colors relative cursor-pointer shrink-0",
                    draft.soundAlert ? "bg-primary" : "bg-border"
                  )}
                >
                  <span
                    className={cn(
                      "block w-4 h-4 rounded-full bg-white shadow-xs absolute top-0.5 left-0.5 transition-transform",
                      draft.soundAlert ? "translate-x-4" : "translate-x-0"
                    )}
                  />
                </button>
              </div>

              <button
                type="submit"
                className="w-full h-8 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer"
              >
                {savedFeedback ? "Đã lưu cài đặt!" : "Lưu cài đặt"}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Pre-exam Alert Banner */}
      {alertOpen && target && countdown && !countdown.isPast && (
        <div
          role="alert"
          className="fixed top-16 right-4 z-[70] w-[340px] max-w-[calc(100vw-24px)] rounded-2xl border border-amber-500/50 bg-card shadow-2xl p-3.5 space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-bold text-xs">
              <Bell className="w-4 h-4 shrink-0 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
              <span>Còn {countdown.remainingMinutes} phút nữa đến giờ thi!</span>
            </div>
            <button
              type="button"
              onClick={handleDismissAlert}
              aria-label="Đóng thông báo nhắc giờ thi"
              className="p-0.5 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="text-sm font-semibold text-foreground leading-snug">{target.subject}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="font-mono tabular-nums">{formatTargetDisplay(target.targetMs)}</span>
            {target.room && <span>Phòng: {target.room}</span>}
          </div>
          {combinedNote && (
            <p className="text-xs text-foreground bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5 leading-relaxed">
              {combinedNote}
            </p>
          )}
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                setDraft(config);
                setShowEditor(true);
                setOpen(true);
                if (config.hidden) handleSetHidden(false);
              }}
              className="px-2.5 py-1 rounded-lg border border-border text-xs font-medium text-foreground hover:bg-secondary cursor-pointer"
            >
              Cài đặt
            </button>
            <button
              type="button"
              onClick={handleDismissAlert}
              className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
