/**
 * Persistence for auth data, behind a small interface so the logic is unit
 * testable without Turso (the tests use MemoryAuthStore or an in-memory
 * libSQL database).
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { parseLearning } from "./learning";
import type { SessionRecord, UserRecord } from "./schema";

export interface AuthStore {
  isAllowed(email: string): Promise<boolean>;
  getUser(email: string): Promise<UserRecord | null>;
  /** Atomic create: returns "exists" when another request won the race. */
  createUser(record: UserRecord): Promise<"created" | "exists">;
  deleteUser(email: string): Promise<void>;

  createSession(record: SessionRecord): Promise<void>;
  getSession(tokenHash: string): Promise<SessionRecord | null>;
  deleteSession(tokenHash: string): Promise<void>;

  getLoginAttempts(key: string): Promise<number>;
  incrementLoginAttempts(key: string, expiresAtEpochSec: number): Promise<number>;
  clearLoginAttempts(key: string): Promise<void>;
}

// ---------------------------------------------------------------------------
// Turso / libSQL implementation
// ---------------------------------------------------------------------------

export class SqlAuthStore implements AuthStore {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  private async ready(): Promise<void> {
    await this.schema;
  }

  async isAllowed(email: string): Promise<boolean> {
    await this.ready();
    const result = await this.client.execute({
      sql: "SELECT 1 FROM allowed_emails WHERE email = ?",
      args: [email],
    });
    return result.rows.length > 0;
  }

  async getUser(email: string): Promise<UserRecord | null> {
    await this.ready();
    const result = await this.client.execute({
      sql: "SELECT email, password_hash, role, created_at, blocked_at FROM users WHERE email = ?",
      args: [email],
    });
    const row = result.rows[0];
    if (!row) return null;
    return {
      email: String(row.email),
      passwordHash: String(row.password_hash),
      role: row.role === "admin" ? "admin" : "member",
      createdAt: String(row.created_at),
      blockedAt: row.blocked_at == null || String(row.blocked_at) === "" ? null : String(row.blocked_at),
    };
  }

  async createUser(record: UserRecord): Promise<"created" | "exists"> {
    await this.ready();
    // INSERT OR IGNORE makes the create race-safe: exactly one caller inserts.
    const result = await this.client.execute({
      sql: `INSERT OR IGNORE INTO users (email, password_hash, role, created_at)
            VALUES (?, ?, ?, ?)`,
      args: [record.email, record.passwordHash, record.role, record.createdAt],
    });
    return Number(result.rowsAffected) > 0 ? "created" : "exists";
  }

  async deleteUser(email: string): Promise<void> {
    await this.ready();
    await this.client.execute({ sql: "DELETE FROM users WHERE email = ?", args: [email] });
  }

  async createSession(record: SessionRecord): Promise<void> {
    await this.ready();
    await this.client.execute({
      sql: `INSERT OR REPLACE INTO sessions (token_hash, user_id, created_at, expires_at)
            VALUES (?, ?, ?, ?)`,
      args: [record.tokenHash, record.userId, record.createdAt, record.expiresAt],
    });
    await this.pruneExpired();
  }

  /** Housekeeping after a sign-in: sessions and login counters past their date are useless rows. Never fails the sign-in. */
  private async pruneExpired(nowMs: number = Date.now()): Promise<void> {
    try {
      await this.client.batch(
        [
          { sql: "DELETE FROM sessions WHERE expires_at < ?", args: [new Date(nowMs).toISOString()] },
          { sql: "DELETE FROM login_attempts WHERE expires_at < ?", args: [Math.floor(nowMs / 1000)] },
        ],
        "write",
      );
    } catch {
      // The next sign-in tries again.
    }
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    await this.ready();
    const result = await this.client.execute({
      // LEFT JOIN: the profile-step flag rides on the lookup the middleware already does.
      sql: `SELECT s.token_hash, s.user_id, s.created_at, s.expires_at, u.profile_done_at, u.role, u.blocked_at, u.teacher, u.learning
            FROM sessions s LEFT JOIN users u ON u.email = s.user_id
            WHERE s.token_hash = ?`,
      args: [tokenHash],
    });
    const row = result.rows[0];
    if (!row) return null;
    const session: SessionRecord = {
      tokenHash: String(row.token_hash),
      userId: String(row.user_id),
      createdAt: String(row.created_at),
      expiresAt: String(row.expires_at),
      profileDone: row.profile_done_at != null && String(row.profile_done_at) !== "",
      role: row.role === "admin" ? "admin" : "member",
      teacher: Number(row.teacher ?? 0) === 1,
      learning: parseLearning(row.learning),
    };
    // An expired session, or one of a blocked account, is rejected (and forgotten).
    const blocked = row.blocked_at != null && String(row.blocked_at) !== "";
    if (blocked || Date.parse(session.expiresAt) < Date.now()) {
      await this.deleteSession(tokenHash);
      return null;
    }
    return session;
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.ready();
    await this.client.execute({
      sql: "DELETE FROM sessions WHERE token_hash = ?",
      args: [tokenHash],
    });
  }

  async getLoginAttempts(key: string): Promise<number> {
    await this.ready();
    const result = await this.client.execute({
      sql: "SELECT count, expires_at FROM login_attempts WHERE key = ?",
      args: [key],
    });
    const row = result.rows[0];
    if (!row) return 0;
    if (Number(row.expires_at) <= Math.floor(Date.now() / 1000)) {
      await this.clearLoginAttempts(key);
      return 0;
    }
    return Number(row.count);
  }

  async incrementLoginAttempts(key: string, expiresAtEpochSec: number): Promise<number> {
    await this.ready();
    const result = await this.client.execute({
      sql: `INSERT INTO login_attempts (key, count, expires_at) VALUES (?, 1, ?)
            ON CONFLICT(key) DO UPDATE SET count = count + 1, expires_at = excluded.expires_at
            RETURNING count`,
      args: [key, expiresAtEpochSec],
    });
    return Number(result.rows[0]?.count ?? 1);
  }

  async clearLoginAttempts(key: string): Promise<void> {
    await this.ready();
    await this.client.execute({ sql: "DELETE FROM login_attempts WHERE key = ?", args: [key] });
  }
}

// ---------------------------------------------------------------------------
// In-memory implementation (unit tests)
// ---------------------------------------------------------------------------

export class MemoryAuthStore implements AuthStore {
  private readonly users = new Map<string, UserRecord>();
  private readonly allow = new Set<string>();
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly attempts = new Map<string, number>();
  private readonly profileDone = new Set<string>();

  /** Test helper: mark the "Tu perfil" step as completed for a user. */
  markProfileDone(email: string): void {
    this.profileDone.add(email);
  }

  /** Test helper: grant access to an email. */
  addAllowed(email: string): void {
    this.allow.add(email);
  }

  async isAllowed(email: string): Promise<boolean> {
    return this.allow.has(email);
  }

  async getUser(email: string): Promise<UserRecord | null> {
    return this.users.get(email) ?? null;
  }

  async createUser(record: UserRecord): Promise<"created" | "exists"> {
    if (this.users.has(record.email)) return "exists";
    this.users.set(record.email, record);
    return "created";
  }

  async deleteUser(email: string): Promise<void> {
    this.users.delete(email);
  }

  async createSession(record: SessionRecord): Promise<void> {
    this.sessions.set(record.tokenHash, record);
  }

  async getSession(tokenHash: string): Promise<SessionRecord | null> {
    const session = this.sessions.get(tokenHash) ?? null;
    if (session && Date.parse(session.expiresAt) < Date.now()) {
      this.sessions.delete(tokenHash);
      return null;
    }
    if (!session) return null;
    const user = this.users.get(session.userId);
    if (user?.blockedAt) {
      this.sessions.delete(tokenHash);
      return null;
    }
    return { ...session, profileDone: this.profileDone.has(session.userId), role: user?.role ?? "member" };
  }

  async deleteSession(tokenHash: string): Promise<void> {
    this.sessions.delete(tokenHash);
  }

  async getLoginAttempts(key: string): Promise<number> {
    return this.attempts.get(key) ?? 0;
  }

  async incrementLoginAttempts(key: string): Promise<number> {
    const next = (this.attempts.get(key) ?? 0) + 1;
    this.attempts.set(key, next);
    return next;
  }

  async clearLoginAttempts(key: string): Promise<void> {
    this.attempts.delete(key);
  }
}

// ---------------------------------------------------------------------------
// Singleton used by the app pages
// ---------------------------------------------------------------------------

let singleton: AuthStore | null = null;

export function getStore(): AuthStore {
  singleton ??= new SqlAuthStore();
  return singleton;
}
