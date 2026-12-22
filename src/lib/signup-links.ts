/**
 * Registration links: an admin-made URL that lets anyone WITHOUT an account register even when their
 * email is not on the access list (or sign-ups are closed), until the link expires, is revoked, or is
 * used up.
 *
 * Like password-reset tokens, only sha256(token) is stored; the full URL exists once, in the response
 * that creates the link. The visitor opens /register/<token>, which validates it and parks the token in
 * an HttpOnly cookie (so it leaves the address bar and Referer); the sign-in page then uses a scoped
 * `RegisterPass` built from that cookie. Registering consumes one use atomically.
 */

import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Client } from "@libsql/client";
import type { RegisterPass } from "./auth-flows";
import { bumpCounter } from "./cache";
import { APP_URL } from "./config";
import { ensureSchema } from "./db";
import { isEmail, normalizeEmail } from "./validate";

/** Cookie that carries the token from /register/<token> through the sign-in page. */
export const SIGNUP_COOKIE = "signup_link";
export const SIGNUP_COOKIE_MAX_AGE_S = 60 * 60;
/** Lookups of /register/<token> per IP and hour (defence in depth: tokens are 256-bit). */
export const SIGNUP_LINK_LOOKUPS_PER_HOUR = 30;
export const MAX_LINK_LABEL = 80;
export const MAX_LINK_HOURS = 24 * 365;
export const MAX_LINK_USES = 100_000;
/** Where a valid link sends the visitor: the clean sign-in page (the token stays in the cookie). */
export const REGISTER_LANDING = "/login";

const HOUR_MS = 3_600_000;
const TOKEN_SHAPE = /^[A-Za-z0-9_-]{43}$/;

export const hashLinkToken = (token: string): string => createHash("sha256").update(token).digest("hex");
/** 32 random bytes, base64url (43 characters). */
export const newLinkToken = (): string => randomBytes(32).toString("base64url");
/** The ONLY place the URL is built: from APP_URL, never from request headers. */
export const signupLinkUrl = (token: string): string => `${APP_URL}/register/${token}`;
/** True when `value` can be a token (so junk never reaches the database). */
export const looksLikeLinkToken = (value: unknown): value is string => typeof value === "string" && TOKEN_SHAPE.test(value);

export type LinkStatus = "active" | "expired" | "revoked" | "used-up";

export interface LinkRow {
  id: string;
  label: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  maxUses: number | null;
  uses: number;
  revokedAt: string | null;
  status: LinkStatus;
}

export function linkStatus(
  row: { expiresAt: string | null; maxUses: number | null; uses: number; revokedAt: string | null },
  now: Date = new Date(),
): LinkStatus {
  if (row.revokedAt) return "revoked";
  if (row.expiresAt !== null && row.expiresAt <= now.toISOString()) return "expired";
  if (row.maxUses !== null && row.uses >= row.maxUses) return "used-up";
  return "active";
}

function toRow(row: Record<string, unknown>, now: Date): LinkRow {
  const base = {
    id: String(row.id),
    label: String(row.label ?? ""),
    createdBy: String(row.created_by),
    createdAt: String(row.created_at),
    expiresAt: row.expires_at == null ? null : String(row.expires_at),
    maxUses: row.max_uses == null ? null : Number(row.max_uses),
    uses: Number(row.uses ?? 0),
    revokedAt: row.revoked_at == null ? null : String(row.revoked_at),
  };
  return { ...base, status: linkStatus(base, now) };
}

export interface NewLink {
  label: string;
  createdBy: string;
  /** ISO instant, or null for no expiry. */
  expiresAt: string | null;
  maxUses: number | null;
}

/** Create a link. Returns its row and the raw token (shown once, never stored). */
export async function createSignupLink(client: Client, input: NewLink, now: Date = new Date()): Promise<{ link: LinkRow; token: string }> {
  await ensureSchema(client);
  const token = newLinkToken();
  const id = randomUUID();
  await client.execute({
    sql: `INSERT INTO signup_links (id, token_hash, label, created_by, created_at, expires_at, max_uses)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [id, hashLinkToken(token), input.label.slice(0, MAX_LINK_LABEL), input.createdBy, now.toISOString(), input.expiresAt, input.maxUses],
  });
  const row = (await client.execute({ sql: "SELECT * FROM signup_links WHERE id = ?", args: [id] })).rows[0]!;
  return { link: toRow(row, now), token };
}

export async function listSignupLinks(client: Client, now: Date = new Date(), limit = 100): Promise<LinkRow[]> {
  await ensureSchema(client);
  const result = await client.execute({ sql: "SELECT * FROM signup_links ORDER BY created_at DESC, id LIMIT ?", args: [limit] });
  return result.rows.map((row) => toRow(row, now));
}

/** Expire a link now. Returns the row, or null when it does not exist; revoking twice keeps the first time. */
export async function revokeSignupLink(client: Client, id: string, now: Date = new Date()): Promise<LinkRow | null> {
  await ensureSchema(client);
  await client.execute({ sql: "UPDATE signup_links SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", args: [now.toISOString(), id] });
  const row = (await client.execute({ sql: "SELECT * FROM signup_links WHERE id = ?", args: [id] })).rows[0];
  return row ? toRow(row, now) : null;
}

/** The link a token names when it can be used right now (not revoked, not expired, not used up), else null. */
export async function findUsableLink(client: Client, token: unknown, now: Date = new Date()): Promise<LinkRow | null> {
  if (!looksLikeLinkToken(token)) return null;
  await ensureSchema(client);
  const result = await client.execute({ sql: "SELECT * FROM signup_links WHERE token_hash = ?", args: [hashLinkToken(token)] });
  const row = result.rows[0];
  if (!row) return null;
  const link = toRow(row, now);
  return link.status === "active" ? link : null;
}

/**
 * Take one use, atomically: the conditions and the increment are ONE statement, so two parallel
 * registrations on a link with one use left cannot both succeed.
 */
export async function consumeSignupLink(client: Client, token: unknown, now: Date = new Date()): Promise<boolean> {
  if (!looksLikeLinkToken(token)) return false;
  await ensureSchema(client);
  const result = await client.execute({
    sql: `UPDATE signup_links SET uses = uses + 1
          WHERE token_hash = ? AND revoked_at IS NULL
            AND (expires_at IS NULL OR expires_at > ?)
            AND (max_uses IS NULL OR uses < max_uses)`,
    args: [hashLinkToken(token), now.toISOString()],
  });
  return Number(result.rowsAffected) > 0;
}

/**
 * The scoped pass for the token in the visitor's cookie (see `AuthOptions.registerPass`). It only ever
 * applies to an email without an account (processAuth never asks otherwise).
 *  - allows: the link is usable right now.
 *  - rejected: a token was presented but is no longer usable (the attempt is recorded as `link-invalid`).
 *  - granted: take one use; false when that fails (the link ran out in between), which fails the registration.
 *    On success the email joins the access list so the person can sign in again later.
 */
export function signupLinkPass(client: Client, token: string, now: Date = new Date()): RegisterPass {
  return {
    allows: async (rawEmail) => isEmail(normalizeEmail(rawEmail)) && (await findUsableLink(client, token, now)) !== null,
    rejected: async () => (await findUsableLink(client, token, now)) === null,
    granted: async (rawEmail) => {
      if (!(await consumeSignupLink(client, token, now))) return false;
      await client.execute({
        sql: "INSERT OR IGNORE INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
        args: [normalizeEmail(rawEmail), now.toISOString(), "signup-link"],
      });
    },
  };
}

export type OpenLinkOutcome =
  | { kind: "ok"; cookie: { name: string; value: string; maxAge: number }; location: string }
  | { kind: "invalid" }
  | { kind: "limited" };

/**
 * GET /register/<token>: registers nothing. A usable link answers with the cookie to set and a clean
 * redirect target (no token in it); anything else is the same neutral "no longer valid" answer, and
 * nothing is recorded. Lookups are rate limited per IP.
 */
export async function openSignupLink(client: Client, rawToken: unknown, ip: string, now: Date = new Date()): Promise<OpenLinkOutcome> {
  if (ip !== "") {
    const used = await bumpCounter(`signup-link:ip:${ip}:${Math.floor(now.getTime() / HOUR_MS)}`, 3700, client);
    if (used > SIGNUP_LINK_LOOKUPS_PER_HOUR) return { kind: "limited" };
  }
  if (!(await findUsableLink(client, rawToken, now))) return { kind: "invalid" };
  return { kind: "ok", cookie: { name: SIGNUP_COOKIE, value: String(rawToken), maxAge: SIGNUP_COOKIE_MAX_AGE_S }, location: REGISTER_LANDING };
}
