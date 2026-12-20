/** Per-user request caps for write routes, on the shared counters of the `cache` table. */

import { bumpCounter } from "./cache";

/**
 * True while `userId` has made at most `max` requests of this `scope` in the current minute.
 * Same counter store (and fixed-window approach) as the chat limit.
 */
export async function underRequestLimit(userId: string, scope: string, max: number, nowMs: number = Date.now()): Promise<boolean> {
  const minute = Math.floor(nowMs / 60_000);
  return (await bumpCounter(`req:${scope}:${userId}:${minute}`, 120)) <= max;
}
