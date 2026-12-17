/**
 * Login rate limiting with fixed 15-minute windows, counters in DynamoDB
 * (shared across all Lambda instances), cleaned up automatically by TTL.
 */

import { rateKey } from "./schema";
import type { AuthStore } from "./store";

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_ATTEMPTS = 5;

function windowStart(nowMs: number): number {
  return Math.floor(nowMs / LOGIN_WINDOW_MS) * LOGIN_WINDOW_MS;
}

/** Milliseconds to wait before trying again, or null when the attempt may proceed. */
export async function loginBlocked(
  store: AuthStore,
  email: string,
  nowMs: number = Date.now(),
): Promise<number | null> {
  const start = windowStart(nowMs);
  const attempts = await store.getLoginAttempts(rateKey(email, start));
  if (attempts >= LOGIN_MAX_ATTEMPTS) return start + LOGIN_WINDOW_MS - nowMs;
  return null;
}

export async function recordLoginFailure(
  store: AuthStore,
  email: string,
  nowMs: number = Date.now(),
): Promise<void> {
  const start = windowStart(nowMs);
  const ttl = Math.ceil((start + LOGIN_WINDOW_MS) / 1000) + 60;
  await store.incrementLoginAttempts(rateKey(email, start), ttl);
}

export async function clearLoginFailures(
  store: AuthStore,
  email: string,
  nowMs: number = Date.now(),
): Promise<void> {
  await store.clearLoginAttempts(rateKey(email, windowStart(nowMs)));
}
