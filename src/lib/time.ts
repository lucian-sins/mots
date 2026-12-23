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

/** The local hour (0–23) of `date` in `timeZone`. */
export const zonedHour = (date: Date, timeZone: string): number => wallClock(date, timeZone).hour!;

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

/**
 * SQL expression bucketing an ISO `reviewed_at` into UTC quarter-hours ("2026-12-10T18:45"). Every
 * real UTC offset is a multiple of 15 minutes (+05:30, +05:45, -03:30 ...), so a quarter-hour bucket
 * always falls inside one local day; hour buckets did not.
 */
export const QUARTER_HOUR_BUCKET_SQL = `substr(reviewed_at, 1, 13) || ':' || CASE CAST(substr(reviewed_at, 15, 2) AS INTEGER) / 15
  WHEN 0 THEN '00' WHEN 1 THEN '15' WHEN 2 THEN '30' ELSE '45' END`;

/** The instant a quarter-hour bucket from QUARTER_HOUR_BUCKET_SQL starts. */
export function quarterHourBucketStart(bucket: string): Date {
  return new Date(`${bucket}:00.000Z`);
}

/**
 * A wall-clock time typed in a `datetime-local` input ("2026-12-31T18:00") read in `timeZone`, as the
 * instant it names. Null when the text is not a real date and time. In the hour a DST change repeats
 * or skips, the result is the nearest valid instant.
 */
export function zonedLocalToDate(local: string, timeZone: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!match || !isValidTimeZone(timeZone)) return null;
  const [y, mo, d, h, mi] = match.slice(1).map(Number) as [number, number, number, number, number];
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  const probe = new Date(asUtc);
  // Reject 2026-02-31 and the like (Date.UTC rolls them over).
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d || h > 23 || mi > 59) return null;
  let guess = asUtc - timeZoneOffsetMs(new Date(asUtc), timeZone);
  guess = asUtc - timeZoneOffsetMs(new Date(guess), timeZone);
  return new Date(guess);
}
