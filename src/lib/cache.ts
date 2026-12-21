/** Small key/value cache and daily counters on the `cache` table. */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";

export async function cacheGet<T>(key: string, client: Client = getDb()): Promise<T | null> {
  await ensureSchema(client);
  const result = await client.execute({ sql: "SELECT value, expires_at FROM cache WHERE key = ?", args: [key] });
  const row = result.rows[0];
  if (!row) return null;
  if (Number(row.expires_at) < Math.floor(Date.now() / 1000)) return null;
  try {
    return JSON.parse(String(row.value)) as T;
  } catch {
    return null;
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number, client: Client = getDb()): Promise<void> {
  await ensureSchema(client);
  await client.execute({
    sql: "INSERT OR REPLACE INTO cache (key, value, expires_at) VALUES (?, ?, ?)",
    args: [key, JSON.stringify(value), Math.floor(Date.now() / 1000) + ttlSeconds],
  });
  void maybePruneExpired(client);
}

const PRUNE_EVERY_MS = 10 * 60_000;
const PRUNE_BATCH = 500;
const lastPrune = new WeakMap<Client, number>();

/**
 * Delete expired rows (they only ever expire on read otherwise). At most once per process and
 * client every ten minutes, a limited batch at a time; an expired row reads as missing either way,
 * so this changes nothing a caller can see. Failures are ignored: it is housekeeping.
 */
export async function maybePruneExpired(client: Client, nowMs: number = Date.now()): Promise<number> {
  if (nowMs - (lastPrune.get(client) ?? 0) < PRUNE_EVERY_MS) return 0;
  lastPrune.set(client, nowMs);
  try {
    const result = await client.execute({
      sql: "DELETE FROM cache WHERE key IN (SELECT key FROM cache WHERE expires_at < ? LIMIT ?)",
      args: [Math.floor(nowMs / 1000), PRUNE_BATCH],
    });
    return Number(result.rowsAffected ?? 0);
  } catch {
    return 0;
  }
}

/**
 * Increment a counter that resets after `ttlSeconds`; returns the new value.
 * One atomic upsert (no read-then-write), so concurrent requests cannot lose increments.
 * An expired counter restarts at 1.
 */
export async function bumpCounter(key: string, ttlSeconds: number, client: Client = getDb()): Promise<number> {
  await ensureSchema(client);
  const now = Math.floor(Date.now() / 1000);
  const result = await client.execute({
    sql: `INSERT INTO cache (key, value, expires_at) VALUES (?, '1', ?)
          ON CONFLICT(key) DO UPDATE SET
            value = CASE WHEN cache.expires_at < ? THEN '1' ELSE CAST(CAST(cache.value AS INTEGER) + 1 AS TEXT) END,
            expires_at = excluded.expires_at
          RETURNING value`,
    args: [key, now + ttlSeconds, now],
  });
  return Number(result.rows[0]?.value ?? 1);
}
