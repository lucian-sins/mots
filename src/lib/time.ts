/**
 * Time-zone aware day boundaries. Streaks, "today" counters and daily new-card
 * limits follow the user's local calendar day, not UTC midnight.
 */

export const DEFAULT_TIME_ZONE = "Europe/Madrid";
export const TZ_COOKIE = "tz";

const DAY_MS = 86_400_000;

export function isValidTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || value.length === 0 || value.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

function wallClock(date: Date, timeZone: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(date)) {
    if (part.type !== "literal") out[part.type] = Number(part.value);
  }
  return out;
}

/** Offset of `timeZone` from UTC at `date`, in milliseconds (e.g. +3_600_000 for CET). */
export function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const p = wallClock(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The local calendar day of `date` in `timeZone`, as YYYY-MM-DD. */
export function zonedDayKey(date: Date, timeZone: string): string {
  const p = wallClock(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** The instant local midnight began for the day containing `date` in `timeZone`. */
export function startOfZonedDay(date: Date, timeZone: string): Date {
  const p = wallClock(date, timeZone);
  const midnightAsUtc = Date.UTC(p.year, p.month - 1, p.day);
  // First guess with the current offset, then correct once for DST changes.
  let guess = midnightAsUtc - timeZoneOffsetMs(date, timeZone);
  guess = midnightAsUtc - timeZoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess);
}

/** Shift a YYYY-MM-DD key by whole days. */
export function addDaysToKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + days * DAY_MS).toISOString().slice(0, 10);
}
