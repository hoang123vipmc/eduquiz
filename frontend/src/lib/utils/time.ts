export function formatQuizDuration(milliseconds: number, formatType: 'colon' | 'text' = 'colon'): string {
  const safeMs = Math.abs(milliseconds);
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (formatType === 'text') {
    if (minutes === 0) return `${seconds} seconds`;
    return `${minutes} minutes ${seconds} seconds`;
  }

  const formattedMinutes = minutes.toString().padStart(2, '0');
  const formattedSeconds = seconds.toString().padStart(2, '0');

  return `${formattedMinutes}:${formattedSeconds}`;
}

export function formatQuizUploadDate(
  iso?: string | null,
  nowMs: number = Date.now()
): { short: string; full: string } | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;

  const pad = (n: number) => n.toString().padStart(2, '0');
  const dd = pad(date.getDate());
  const mmMonth = pad(date.getMonth() + 1);
  const yyyy = date.getFullYear();
  const hh = pad(date.getHours());
  const mm = pad(date.getMinutes());
  const full = `${hh}:${mm} • ${dd}/${mmMonth}/${yyyy}`;

  const diffMs = Math.max(0, nowMs - date.getTime());
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  let short: string;
  if (diffMs < 60_000) {
    short = 'Vừa xong';
  } else if (diffMins < 60) {
    short = `${diffMins} phút trước`;
  } else if (diffHours < 24) {
    short = `${diffHours} giờ trước`;
  } else if (diffDays === 1) {
    short = 'Hôm qua';
  } else if (diffDays < 7) {
    short = `${diffDays} ngày trước`;
  } else {
    short = `${dd}/${mmMonth}/${yyyy}`;
  }

  return { short, full };
}
