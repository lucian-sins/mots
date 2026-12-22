/**
 * Blocked sign-up attempts: somebody WITHOUT an account tried an email that was refused. Written by
 * the sign-in page through `AuthOptions.onBlocked`; read by the admin panel. Emails that have an
 * account never land here (a wrong password is not a sign-up attempt).
 *
 * Flood protection: at most one row per email+reason per 10 minutes, at most 500 rows per rolling day,
 * rows older than 90 days are deleted when a row is written. The IP is stored only as a salted SHA-256.
 */

import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";
import type { BlockedReason } from "./auth-flows";
import { ensureSchema } from "./db";
import { isEmail, normalizeEmail } from "./validate";

export type { BlockedReason };
export const BLOCKED_REASONS: readonly BlockedReason[] = ["not-allowed", "signups-closed", "link-invalid"];

export const ATTEMPT_DEDUPE_MS = 10 * 60_000;
export const ATTEMPTS_PER_DAY = 500;
export const ATTEMPT_RETENTION_DAYS = 90;
export const ATTEMPT_VIEW_DAYS = 30;
export const ATTEMPT_VIEW_ROWS = 200;
export const MAX_USER_AGENT = 160;

const DAY_MS = 86_400_000;

/**
 * Salted SHA-256 of an IP. The salt is SIGNUP_ATTEMPT_SALT when set; no secret is otherwise used for
 * hashing in this app, so without it a fixed salt applies (it only keeps the stored value from being a
 * plain hash of the address; set the variable for a real secret).
 */
export function hashIp(ip: string, env: Record<string, string | undefined> = process.env): string {
  if (!ip) return "";
  const salt = env.SIGNUP_ATTEMPT_SALT?.trim() || "mots-signup-attempts-v1";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export interface AttemptInput {
  email: string;
  reason: BlockedReason;
  ip?: string;
  userAgent?: string;
}

/** Record one attempt unless it is a repeat within 10 minutes or today's cap is reached. True when a row was written. */
export async function recordSignupAttempt(client: Client, input: AttemptInput, now: Date = new Date()): Promise<boolean> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email) || !BLOCKED_REASONS.includes(input.reason)) return false;
  await ensureSchema(client);
  const nowIso = now.toISOString();
  // One statement, so parallel requests cannot both pass the dedupe or the cap check.
  const result = await client.execute({
    sql: `INSERT INTO signup_attempts (email, reason, ip_hash, user_agent, created_at)
          SELECT ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM signup_attempts WHERE email = ? AND reason = ? AND created_at > ?)
            AND (SELECT COUNT(*) FROM signup_attempts WHERE created_at > ?) < ?`,
    args: [
      email,
      input.reason,
      hashIp(input.ip ?? ""),
      (input.userAgent ?? "").slice(0, MAX_USER_AGENT),
      nowIso,
      email,
      input.reason,
      new Date(now.getTime() - ATTEMPT_DEDUPE_MS).toISOString(),
      new Date(now.getTime() - DAY_MS).toISOString(),
      ATTEMPTS_PER_DAY,
    ],
  });
  if (Number(result.rowsAffected) === 0) return false;
  // Opportunistic cleanup, only after a real write (so at most a few times per 10 minutes per email).
  await client.execute({
    sql: "DELETE FROM signup_attempts WHERE created_at < ?",
    args: [new Date(now.getTime() - ATTEMPT_RETENTION_DAYS * DAY_MS).toISOString()],
  });
  return true;
}

export interface AttemptGroup {
  email: string;
  reasons: BlockedReason[];
  count: number;
  firstAt: string;
  lastAt: string;
  /** The email is on the access list now (so the one-click add is not needed). */
  allowed: boolean;
  /** An account exists for it now. */
  registered: boolean;
}

export interface AttemptSummary {
  groups: AttemptGroup[];
  last24h: number;
  last7d: number;
}

/** The last 30 days grouped by email, newest first (max 200 emails), plus the 24 h and 7 day totals. */
export async function listSignupAttempts(client: Client, now: Date = new Date()): Promise<AttemptSummary> {
  await ensureSchema(client);
  const since = (days: number) => new Date(now.getTime() - days * DAY_MS).toISOString();
  const [groups, totals] = await Promise.all([
    client.execute({
      sql: `SELECT a.email, GROUP_CONCAT(DISTINCT a.reason) AS reasons, COUNT(*) AS n,
                   MIN(a.created_at) AS first_at, MAX(a.created_at) AS last_at,
                   EXISTS (SELECT 1 FROM allowed_emails l WHERE l.email = a.email) AS allowed,
                   EXISTS (SELECT 1 FROM users u WHERE u.email = a.email) AS registered
            FROM signup_attempts a WHERE a.created_at > ?
            GROUP BY a.email ORDER BY last_at DESC, a.email LIMIT ?`,
      args: [since(ATTEMPT_VIEW_DAYS), ATTEMPT_VIEW_ROWS],
    }),
    client.execute({
      sql: `SELECT COALESCE(SUM(created_at > ?), 0) AS d1, COALESCE(SUM(created_at > ?), 0) AS d7
            FROM signup_attempts WHERE created_at > ?`,
      args: [since(1), since(7), since(7)],
    }),
  ]);
  return {
    groups: groups.rows.map((row) => ({
      email: String(row.email),
      reasons: String(row.reasons).split(",").filter((r): r is BlockedReason => BLOCKED_REASONS.includes(r as BlockedReason)),
      count: Number(row.n),
      firstAt: String(row.first_at),
      lastAt: String(row.last_at),
      allowed: Number(row.allowed) === 1,
      registered: Number(row.registered) === 1,
    })),
    last24h: Number(totals.rows[0]?.d1 ?? 0),
    last7d: Number(totals.rows[0]?.d7 ?? 0),
  };
}
