/**
 * Pure presentation helpers for the teacher tools on the group page:
 * due-date comparison in the viewer's time zone, accuracy and progress percentages.
 */

/** YYYY-MM-DD for `now` in an IANA time zone (e.g. "Europe/Madrid"). */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** A YYYY-MM-DD due date is past when it is before today's local date (due today is not past). */
export function isPastDue(dueAt: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueAt) || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return false;
  return dueAt < today;
}

/** Percentage for a 0..1 accuracy, or "—" when there are no reviews. */
export function accuracyPercent(accuracy: number | null): string {
  if (accuracy === null || !Number.isFinite(accuracy)) return "—";
  return `${Math.round(Math.min(1, Math.max(0, accuracy)) * 100)}%`;
}

/** The nickname to show beside a real name; "" when the name already says it ("Ana" beside "Ana Gil"). */
export function extraNickname(fullName: string, nickname: string): string {
  const nick = nickname.trim();
  const full = fullName.trim().toLowerCase();
  if (!full || !nick) return "";
  return full === nick.toLowerCase() || full.split(/\s+/).includes(nick.toLowerCase()) ? "" : nick;
}

/** 0..100 width for a started/total progress bar. */
export function progressPercent(started: number, total: number): number {
  if (!Number.isFinite(started) || !Number.isFinite(total) || total <= 0 || started <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((started / total) * 100)));
}
