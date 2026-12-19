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
}

/**
 * Increment a counter that resets after `ttlSeconds`; returns the new value.
 * Used for per-user daily AI limits.
 */
export async function bumpCounter(key: string, ttlSeconds: number, client: Client = getDb()): Promise<number> {
  const current = (await cacheGet<number>(key, client)) ?? 0;
  const next = current + 1;
  await cacheSet(key, next, ttlSeconds, client);
  return next;
}
