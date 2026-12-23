/**
 * Login rate limiting with fixed 15-minute windows, counters stored in the
 * database (shared across all serverless instances), cleaned up on access.
 */

import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";
import { bumpCounter } from "./cache";
import { rateKey } from "./schema";
import type { AuthStore } from "./store";

export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_ATTEMPTS = 5;
/** Sign-in posts per IP and window. High on purpose: a whole class can share one school address. */
export const LOGIN_IP_MAX_POSTS = 300;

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

/**
 * Reserve one password attempt BEFORE the slow verification, with a single atomic increment.
 * Returns the wait in ms when the reservation exceeds the limit, otherwise null. A success
 * clears the counter (clearLoginFailures), so only failed attempts stay counted. This closes the
 * race where a burst of parallel guesses all pass the loginBlocked pre-check.
 */
export async function reserveLoginAttempt(
  store: AuthStore,
  email: string,
  nowMs: number = Date.now(),
): Promise<number | null> {
  const start = windowStart(nowMs);
  const expiresAtEpochSec = Math.ceil((start + LOGIN_WINDOW_MS) / 1000) + 60;
  const used = await store.incrementLoginAttempts(rateKey(email, start), expiresAtEpochSec);
  return used > LOGIN_MAX_ATTEMPTS ? start + LOGIN_WINDOW_MS - nowMs : null;
}

export async function recordLoginFailure(
  store: AuthStore,
  email: string,
  nowMs: number = Date.now(),
): Promise<void> {
  const start = windowStart(nowMs);
  const expiresAtEpochSec = Math.ceil((start + LOGIN_WINDOW_MS) / 1000) + 60;
  await store.incrementLoginAttempts(rateKey(email, start), expiresAtEpochSec);
}

export async function clearLoginFailures(
  store: AuthStore,
  email: string,
  nowMs: number = Date.now(),
): Promise<void> {
  await store.clearLoginAttempts(rateKey(email, windowStart(nowMs)));
}

/**
 * Second limit, per IP, on top of the per-email one: it stops one machine trying many emails (each
 * post can cost an Argon2 hash). Returns the wait in ms when over the limit, otherwise null; an
 * unknown IP is not limited here.
 */
export async function loginIpBlocked(client: Client, ip: string, nowMs: number = Date.now()): Promise<number | null> {
  if (!ip) return null;
  const start = windowStart(nowMs);
  const key = createHash("sha256").update(ip).digest("hex").slice(0, 24);
  const used = await bumpCounter(`login:ip:${key}:${start}`, LOGIN_WINDOW_MS / 1000 + 60, client);
  return used > LOGIN_IP_MAX_POSTS ? start + LOGIN_WINDOW_MS - nowMs : null;
}
