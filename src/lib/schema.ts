/**
 * Shared record types.
 *
 * These map 1:1 to the SQL tables created in src/lib/db.ts:
 *
 *   allowed_emails  (email PK, created_at, added_by)
 *   users           (email PK, password_hash, role, created_at)
 *   sessions        (token_hash PK, user_id, created_at, expires_at)
 *   login_attempts  (key PK, count, expires_at)   — fixed-window counters
 *
 * P1 will add decks, cards, review_logs and cache tables.
 */

import type { LearntLang } from "./lang";

export type Role = "member" | "admin";

export interface UserRecord {
  email: string;
  /** Argon2id PHC string — never logged, never rendered. */
  passwordHash: string;
  role: Role;
  createdAt: string; // ISO-8601
  /** ISO time the user was blocked by an admin; absent/null = active. */
  blockedAt?: string | null;
}

export interface AllowRecord {
  email: string;
  createdAt: string;
  addedBy: string;
}

export interface SessionRecord {
  /** SHA-256 of the cookie token — the raw token is never stored. */
  tokenHash: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  /** False while the user has not completed the "Tu perfil" step (set by getSession). */
  profileDone?: boolean;
  /** The account's role at lookup time (set by getSession; a missing account counts as member). */
  role?: Role;
  /** The teacher flag at lookup time: shows the teacher tab (every teacher page and route checks it again). */
  teacher?: boolean;
  /** The languages they learn, the one on screen first (set by getSession). */
  learning?: LearntLang[];
}

/** Key for a login rate-limit window: one counter per email per 15-minute window. */
export function rateKey(email: string, windowStartMs: number): string {
  return `${email}:${windowStartMs}`;
}
