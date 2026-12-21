/** Per-user request caps for write routes, on the shared counters of the `cache` table. */

import type { Client } from "@libsql/client";
import { errorResponse } from "./api";
import { bumpCounter } from "./cache";

/**
 * True while `userId` has made at most `max` requests of this `scope` in the current minute.
 * Same counter store (and fixed-window approach) as the chat limit.
 */
export async function underRequestLimit(userId: string, scope: string, max: number, nowMs: number = Date.now(), client?: Client): Promise<boolean> {
  const minute = Math.floor(nowMs / 60_000);
  return (await bumpCounter(`req:${scope}:${userId}:${minute}`, 120, client)) <= max;
}

/**
 * Route guard: a 429 response when `userId` is over `max` requests of this `scope` in the current
 * minute, otherwise null. Limits are generous (a learner working normally never reaches them) and
 * only stop scripts and runaway loops from fanning out to external services or whole-table scans.
 */
export async function limitRoute(userId: string, scope: string, max: number): Promise<Response | null> {
  return (await underRequestLimit(userId, scope, max)) ? null : errorResponse("Too many requests. Wait a moment.", 429);
}
