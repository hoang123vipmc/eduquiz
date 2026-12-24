export const EXAM_COUNTDOWN_STORAGE_KEY = "openquiz_exam_countdown_v1";
export const EXAM_COUNTDOWN_EVENT = "openquiz:exam-countdown-changed";
export const EXAM_ALERT_DISMISSED_KEY = "openquiz_exam_alert_dismissed_v1";
export const ALERT_MINUTE_PRESETS = [0, 5, 15, 30, 60] as const;

export interface ExamCountdownConfig {
  enabled: boolean;
  hidden: boolean;
  source: "auto" | "custom";
  subject: string;
  targetIso: string; // "YYYY-MM-DDTHH:mm" (local time)
  note: string;
  alertMinutes: number; // 0 disables pre-exam alert
  soundAlert: boolean;
}

export interface ScheduleLikeItem {
  subject: string;
  date?: string;
  time?: string;
  room?: string;
  note?: string;
}

export interface ResolvedExamTarget {
  id: string;
  subject: string;
  targetMs: number;
  room?: string;
  scheduleNote?: string;
  sourceLabel: "Lịch thi HUBT" | "Lịch tự thêm" | "Tự đặt giờ thi";
}

export interface CountdownParts {
  isPast: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  remainingMinutes: number;
  compactText: string;
  fullText: string;
}

export const DEFAULT_EXAM_COUNTDOWN_CONFIG: ExamCountdownConfig = {
  enabled: true,
  hidden: false,
  source: "auto",
  subject: "",
  targetIso: "",
  note: "",
  alertMinutes: 30,
  soundAlert: true,
};

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, "0");
}

function parseTimeParts(timeStr?: string): { hours: number; minutes: number } {
  if (!timeStr) return { hours: 8, minutes: 0 };
  const cleaned = timeStr.trim().toLowerCase().replace("h", ":");
  const match = cleaned.match(/^(\d{1,2})(?::(\d{1,2}))?/);
  if (!match) return { hours: 8, minutes: 0 };
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (!Number.isInteger(hours) || hours < 0 || hours > 23) return { hours: 8, minutes: 0 };
  if (!Number.isInteger(minutes) || minutes < 0 || minutes > 59) return { hours: 8, minutes: 0 };
  return { hours, minutes };
}

/**
 * Parses Vietnamese DD/MM/YYYY or HTML YYYY-MM-DD with optional HHhMM / HH:MM
 * into a UTC timestamp assuming Vietnam timezone (UTC+7).
 */
export function parseVietnameseExamDate(dateStr?: string, timeStr?: string): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  let year: number;
  let month: number;
  let day: number;

  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const ymd = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (dmy) {
    day = Number(dmy[1]);
    month = Number(dmy[2]);
    year = Number(dmy[3]);
  } else if (ymd) {
    year = Number(ymd[1]);
    month = Number(ymd[2]);
    day = Number(ymd[3]);
  } else {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) {
    return null;
  }

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return null;
  }

  const { hours, minutes } = parseTimeParts(timeStr);
  return Date.UTC(year, month - 1, day, hours, minutes) - 7 * 3600 * 1000;
}

/**
 * Parses an HTML <input type="datetime-local"> value ("YYYY-MM-DDTHH:mm") as local time.
 */
export function parseLocalDateTimeInput(targetIso?: string): number | null {
  if (!targetIso) return null;
  const trimmed = targetIso.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hours = Number(match[4]);
    const minutes = Number(match[5]);
    const d = new Date(year, month - 1, day, hours, minutes, 0, 0);
    if (
      d.getFullYear() === year &&
      d.getMonth() === month - 1 &&
      d.getDate() === day &&
      d.getHours() === hours &&
      d.getMinutes() === minutes
    ) {
      return d.getTime();
    }
    return null;
  }
  const fallback = Date.parse(trimmed);
  return Number.isFinite(fallback) ? fallback : null;
}

export function pickNearestUpcomingExam(
  hubtSchedules: ScheduleLikeItem[],
  customSchedules: ScheduleLikeItem[],
  nowMs: number = Date.now()
): ResolvedExamTarget | null {
  const candidates: ResolvedExamTarget[] = [];
  const graceMs = 15 * 60_000;

  for (const item of hubtSchedules) {
    if (!item?.subject) continue;
    const targetMs = parseVietnameseExamDate(item.date, item.time);
    if (targetMs === null || targetMs <= nowMs - graceMs) continue;
    candidates.push({
      id: `hubt:${item.subject}:${targetMs}`,
      subject: item.subject.trim(),
      targetMs,
      room: item.room?.trim() || undefined,
      scheduleNote: item.note?.trim() || undefined,
      sourceLabel: "Lịch thi HUBT",
    });
  }

  for (const item of customSchedules) {
    if (!item?.subject) continue;
    const targetMs = parseVietnameseExamDate(item.date, item.time);
    if (targetMs === null || targetMs <= nowMs - graceMs) continue;
    candidates.push({
      id: `custom:${item.subject}:${targetMs}`,
      subject: item.subject.trim(),
      targetMs,
      room: item.room?.trim() || undefined,
      scheduleNote: item.note?.trim() || undefined,
      sourceLabel: "Lịch tự thêm",
    });
  }

  if (candidates.length === 0) return null;

  const upcoming = candidates
    .filter((c) => c.targetMs > nowMs)
    .sort((a, b) => a.targetMs - b.targetMs);
  if (upcoming.length > 0) return upcoming[0];

  candidates.sort((a, b) => b.targetMs - a.targetMs);
  return candidates[0];
}

export function formatCountdown(diffMs: number): CountdownParts {
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      isPast: true,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      remainingMinutes: 0,
      compactText: "Đã đến giờ thi",
      fullText: "Đã đến giờ thi",
    };
  }

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const remainingMinutes = Math.ceil(diffMs / 60_000);

  let compactText: string;
  let fullText: string;

  if (days > 0) {
    compactText = `${days}n ${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
    fullText = `${days} ngày ${hours} giờ ${minutes} phút`;
  } else if (hours > 0) {
    compactText = `${pad2(hours)}:${pad2(minutes)}:${pad2(seconds)}`;
    fullText = `${hours} giờ ${minutes} phút ${seconds} giây`;
  } else {
    compactText = `${pad2(minutes)}p ${pad2(seconds)}s`;
    fullText = `${minutes} phút ${seconds} giây`;
  }

  return {
    isPast: false,
    days,
    hours,
    minutes,
    seconds,
    remainingMinutes,
    compactText,
    fullText,
  };
}

export function shouldTriggerExamAlert(
  diffMs: number,
  alertMinutes: number,
  dismissedKey: string | null,
  currentKey: string
): boolean {
  return (
    alertMinutes > 0 &&
    Number.isFinite(diffMs) &&
    diffMs > 0 &&
    diffMs <= alertMinutes * 60_000 &&
    dismissedKey !== currentKey
  );
}

export function readExamCountdownConfig(): ExamCountdownConfig {
  if (typeof window === "undefined") return { ...DEFAULT_EXAM_COUNTDOWN_CONFIG };
  try {
    const raw = localStorage.getItem(EXAM_COUNTDOWN_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_EXAM_COUNTDOWN_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ExamCountdownConfig>;
    const alertMinutes =
      typeof parsed.alertMinutes === "number" && Number.isFinite(parsed.alertMinutes)
        ? Math.min(1440, Math.max(0, Math.round(parsed.alertMinutes)))
        : DEFAULT_EXAM_COUNTDOWN_CONFIG.alertMinutes;
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      hidden: typeof parsed.hidden === "boolean" ? parsed.hidden : false,
      source: parsed.source === "custom" ? "custom" : "auto",
      subject: typeof parsed.subject === "string" ? parsed.subject : "",
      targetIso: typeof parsed.targetIso === "string" ? parsed.targetIso : "",
      note: typeof parsed.note === "string" ? parsed.note : "",
      alertMinutes,
      soundAlert: typeof parsed.soundAlert === "boolean" ? parsed.soundAlert : true,
    };
  } catch {
    return { ...DEFAULT_EXAM_COUNTDOWN_CONFIG };
  }
}

export function saveExamCountdownConfig(config: ExamCountdownConfig): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(EXAM_COUNTDOWN_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors.
  }
  window.dispatchEvent(new Event(EXAM_COUNTDOWN_EVENT));
}

export function readDismissedAlertKey(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(EXAM_ALERT_DISMISSED_KEY);
  } catch {
    return null;
  }
}

export function saveDismissedAlertKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(EXAM_ALERT_DISMISSED_KEY, key);
  } catch {
    // Ignore storage quota errors.
  }
}

export function clearDismissedAlertKey(): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(EXAM_ALERT_DISMISSED_KEY);
  } catch {
    // Ignore storage errors.
  }
}
