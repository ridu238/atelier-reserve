import { BOOKING_STATUSES, CATEGORIES, type OperatingHours } from "./constants";

/**
 * Strip unsafe control characters and angle brackets to mitigate XSS/injection
 * while preserving readable punctuation.
 */
export function sanitizeText(input: unknown, maxLen = 500): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function sanitizeSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 80);
}

export function isValidCategory(cat: unknown): cat is (typeof CATEGORIES)[number] {
  return typeof cat === "string" && (CATEGORIES as readonly string[]).includes(cat);
}

export function isValidBookingStatus(
  status: unknown
): status is (typeof BOOKING_STATUSES)[number] {
  return (
    typeof status === "string" &&
    (BOOKING_STATUSES as readonly string[]).includes(status)
  );
}

export function isValidDateYMD(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function isValidTimeHM(value: unknown): value is string {
  if (typeof value !== "string") return false;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function isValidContact(contact: string): boolean {
  if (!contact) return true; // optional when guest uses alias
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact);
  const phoneOk = /^[+\d][\d\s()-]{6,20}$/.test(contact);
  return emailOk || phoneOk;
}

export function isValidOperatingHours(val: unknown): val is OperatingHours {
  if (!val || typeof val !== "object") return false;
  const keys = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
  const obj = val as Record<string, unknown>;
  for (const k of keys) {
    const entry = obj[k] as Record<string, unknown> | undefined;
    if (!entry || typeof entry !== "object") return false;
    if (typeof entry.closed !== "boolean") return false;
    if (!isValidTimeHM(entry.open) || !isValidTimeHM(entry.close)) return false;
  }
  return true;
}

export function isValidMediaUrl(url: unknown): boolean {
  if (typeof url !== "string" || !url.trim()) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith("/images/") ||
    trimmed.startsWith("/uploads/") ||
    trimmed.startsWith("/videos/") ||
    /^https:\/\/[^\s]+$/i.test(trimmed)
  );
}
