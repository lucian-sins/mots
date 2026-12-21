/** Reviews per local day over the last ~400 days (shared by the stats page's two views). */

import type { Client } from "@libsql/client";
import { QUARTER_HOUR_BUCKET_SQL, quarterHourBucketStart, zonedDayKey } from "./time";

const DAY_MS = 86_400_000;

/**
 * Reviews per UTC quarter hour, re-bucketed into local days of `timeZone`.
 * (Quarter-hour buckets keep the query small and are exact for every real UTC offset.)
 */
export async function loadActivityDays(
  client: Client,
  userId: string,
  now: Date,
  timeZone: string,
): Promise<Map<string, number>> {
  const since = new Date(now.getTime() - 400 * DAY_MS).toISOString();
  const result = await client.execute({
    sql: `SELECT ${QUARTER_HOUR_BUCKET_SQL} AS hour, COUNT(*) AS n FROM review_logs
          WHERE user_id = ? AND reviewed_at >= ? GROUP BY hour`,
    args: [userId, since],
  });
  const days = new Map<string, number>();
  for (const row of result.rows) {
    const date = quarterHourBucketStart(String(row.hour));
    if (Number.isNaN(date.getTime())) continue;
    const key = zonedDayKey(date, timeZone);
    days.set(key, (days.get(key) ?? 0) + Number(row.n ?? 0));
  }
  return days;
}
