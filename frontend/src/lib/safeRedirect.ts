/**
 * Validate redirect targets so login / OAuth callback only navigate to safe
 * same-origin relative paths (prevents Open Redirect attacks like //evil.com).
 */
export function getSafeRedirectPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//")) return fallback;
  if (trimmed.includes("\\") || /[\r\n]/.test(trimmed)) return fallback;
  return trimmed;
}
