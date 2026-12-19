/**
 * Database access — Turso (libSQL), a SQLite-compatible database.
 *
 * Local development needs no account: TURSO_DATABASE_URL defaults to
 * `file:local.db` (a plain SQLite file, git-ignored).
 * Production: set TURSO_DATABASE_URL (libsql://...) and TURSO_AUTH_TOKEN in
 * the Vercel project settings.
 *
 * Schema changes are applied with CREATE TABLE IF NOT EXISTS plus additive
 * ALTER TABLE ... ADD COLUMN migrations (duplicates ignored), so existing
 * databases upgrade in place on the next cold start.
 */

import { createClient, type Client } from "@libsql/client";

export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS allowed_emails (
    email TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    added_by TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS decks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    mode TEXT NOT NULL,
    article_mode TEXT NOT NULL DEFAULT 'definite',
    new_per_day INTEGER NOT NULL DEFAULT 20,
    reviews_per_day INTEGER NOT NULL DEFAULT 200,
    typing_mode INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_decks_user ON decks (user_id)`,
  `CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    deck_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    text TEXT NOT NULL,
    answer TEXT NOT NULL,
    source_gender TEXT NOT NULL DEFAULT '',
    target_gender TEXT NOT NULL DEFAULT '',
    ipa TEXT NOT NULL DEFAULT '',
    fsrs TEXT NOT NULL DEFAULT '',
    due TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_unique ON cards (deck_id, text, answer)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_deck ON cards (deck_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_user ON cards (user_id)`,
  `CREATE TABLE IF NOT EXISTS review_logs (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    deck_id TEXT NOT NULL,
    rating INTEGER NOT NULL,
    state INTEGER NOT NULL DEFAULT 0,
    was_new INTEGER NOT NULL DEFAULT 0,
    reviewed_at TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_logs_user ON review_logs (user_id, reviewed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_review_logs_deck ON review_logs (deck_id, reviewed_at)`,
];

/** Additive migrations for databases created by earlier versions. */
const COLUMN_MIGRATIONS: readonly string[] = [
  "ALTER TABLE decks ADD COLUMN new_per_day INTEGER NOT NULL DEFAULT 20",
  "ALTER TABLE decks ADD COLUMN reviews_per_day INTEGER NOT NULL DEFAULT 200",
  "ALTER TABLE decks ADD COLUMN typing_mode INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN fsrs TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN due TEXT NOT NULL DEFAULT ''",
];

/** Indexes that reference migrated columns must be created after the ALTERs. */
const POST_MIGRATION_STATEMENTS: readonly string[] = [
  "CREATE INDEX IF NOT EXISTS idx_cards_due ON cards (user_id, due)",
  "CREATE INDEX IF NOT EXISTS idx_cards_deck_due ON cards (deck_id, due)",
];

export function createDb(): Client {
  const url = process.env.TURSO_DATABASE_URL?.trim() || "file:local.db";
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL) {
    throw new Error("TURSO_DATABASE_URL is not set in the Vercel project settings");
  }

  return createClient({ url, ...(authToken ? { authToken } : {}) });
}

let singleton: Client | null = null;

/** Shared libSQL client (created lazily on first use). */
export function getDb(): Client {
  singleton ??= createDb();
  return singleton;
}

const schemaPromises = new WeakMap<Client, Promise<void>>();

async function applySchema(client: Client): Promise<void> {
  for (const statement of SCHEMA_STATEMENTS) {
    await client.execute(statement);
  }
  for (const migration of COLUMN_MIGRATIONS) {
    try {
      await client.execute(migration);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/duplicate column name/i.test(message)) throw error;
    }
  }
  for (const statement of POST_MIGRATION_STATEMENTS) {
    await client.execute(statement);
  }
}

/** Ensure the schema exists on this client (once per client instance). */
export function ensureSchema(client: Client = getDb()): Promise<void> {
  let promise = schemaPromises.get(client);
  if (!promise) {
    promise = applySchema(client);
    schemaPromises.set(client, promise);
  }
  return promise;
}
