#!/usr/bin/env node
/**
 * Mots admin — access list and accounts.
 *
 * Runs from your machine against the same database as the app:
 *   - local development: ./local.db by default (no configuration needed)
 *   - production: set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (from Turso)
 *
 *   node scripts/admin.mjs list-allowlist
 *   node scripts/admin.mjs allow you@example.com
 *   node scripts/admin.mjs disallow you@example.com
 *   node scripts/admin.mjs users
 *   node scripts/admin.mjs reset-password you@example.com
 *       (deletes the account; the next login creates a new password)
 */

import { existsSync } from "node:fs";
import { createClient } from "@libsql/client";

// Load .env if present (Node >= 20.12: process.loadEnvFile).
if (existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // ignore malformed .env — env vars from the shell still apply
  }
}

const url = process.env.TURSO_DATABASE_URL?.trim() || "file:local.db";
const authToken = process.env.TURSO_AUTH_TOKEN?.trim();
const db = createClient({ url, ...(authToken ? { authToken } : {}) });

// Keep in sync with SCHEMA_STATEMENTS in src/lib/db.ts.
const SCHEMA = [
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
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  )`,
];

for (const statement of SCHEMA) {
  await db.execute(statement);
}

function usage() {
  console.log(`Mots admin

Usage:
  node scripts/admin.mjs <command> [email]

Commands:
  list-allowlist            List every allowed email
  allow <email>             Add an email to the access list
  disallow <email>          Remove an email from the access list
  users                     List existing accounts
  reset-password <email>    Delete the account (next login creates a new password)

Environment:
  TURSO_DATABASE_URL   libsql://... (default: file:local.db)
  TURSO_AUTH_TOKEN     database token (not needed for the local file)`);
}

async function listAllowlist() {
  const { rows } = await db.execute(
    "SELECT email, created_at, added_by FROM allowed_emails ORDER BY email",
  );
  if (rows.length === 0) {
    console.log("The access list is empty.");
    return;
  }
  for (const row of rows) {
    console.log(`- ${row.email}  (added ${row.created_at} by ${row.added_by})`);
  }
}

async function allow(email) {
  await db.execute({
    sql: `INSERT INTO allowed_emails (email, created_at, added_by)
          VALUES (?, ?, ?)
          ON CONFLICT(email) DO NOTHING`,
    args: [email, new Date().toISOString(), process.env.USER ?? process.env.USERNAME ?? "cli"],
  });
  console.log(`Allowed: ${email}`);
}

async function disallow(email) {
  await db.execute({ sql: "DELETE FROM allowed_emails WHERE email = ?", args: [email] });
  console.log(`Removed from the access list: ${email}`);
}

async function users() {
  const { rows } = await db.execute(
    "SELECT email, role, created_at FROM users ORDER BY email",
  );
  if (rows.length === 0) {
    console.log("No accounts yet.");
    return;
  }
  for (const row of rows) {
    console.log(`- ${row.email}  (${row.role}, created ${row.created_at})`);
  }
}

async function resetPassword(email) {
  const result = await db.execute({
    sql: "DELETE FROM users WHERE email = ?",
    args: [email],
  });
  if (Number(result.rowsAffected) > 0) {
    console.log(`Account deleted for ${email}. The next login will create a new password.`);
  } else {
    console.log(`No account found for ${email} (nothing to do).`);
  }
}

const [command, email] = process.argv.slice(2);

async function main() {
  switch (command) {
    case "list-allowlist":
      await listAllowlist();
      break;
    case "allow":
      if (!email) { usage(); process.exitCode = 2; return; }
      await allow(email.trim().toLowerCase());
      break;
    case "disallow":
      if (!email) { usage(); process.exitCode = 2; return; }
      await disallow(email.trim().toLowerCase());
      break;
    case "users":
      await users();
      break;
    case "reset-password":
      if (!email) { usage(); process.exitCode = 2; return; }
      await resetPassword(email.trim().toLowerCase());
      break;
    default:
      usage();
      process.exitCode = 2;
  }
}

await main();
