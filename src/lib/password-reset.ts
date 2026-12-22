/**
 * Password recovery by email: single-use tokens, request limits, and the reset itself.
 *
 * Only sha256(token) is stored. A request always ends with the same neutral answer, whether or not
 * the account exists, so nothing here may reveal that (see requestPasswordReset).
 */

import { createHash, randomBytes } from "node:crypto";
import type { Client } from "@libsql/client";
import { APP_URL } from "./config";
import { bumpCounter } from "./cache";
import { ensureSchema } from "./db";
import { mailConfigured, sendMail, type MailMessage } from "./mail";
import { getUserLocale } from "./prefs";
import { SqlAuthStore } from "./store";
import { type Locale, getDict } from "../i18n";
import { isEmail, normalizeEmail } from "./validate";

export const RESET_TTL_MS = 30 * 60 * 1000;
export const RESET_EMAIL_PER_HOUR = 3;
export const RESET_IP_PER_HOUR = 10;
export const RESET_GLOBAL_PER_DAY = 90;
/** Every request takes at least this long, so a sent email (slow) and a silent skip look alike. */
const MIN_RESPONSE_MS = 1_200;

export const hashResetToken = (token: string): string => createHash("sha256").update(token).digest("hex");

/** The ONLY place the link is built: from APP_URL, never from request headers (host-header injection). */
export function resetLink(token: string): string {
  return `${APP_URL}/reset?token=${encodeURIComponent(token)}`;
}

/** Create a token for a user and invalidate their older unused ones. Returns the raw token (emailed, never stored). */
export async function createResetToken(client: Client, email: string, nowMs: number = Date.now()): Promise<string> {
  await ensureSchema(client);
  const token = randomBytes(32).toString("base64url");
  // Opportunistic cleanup of expired and used rows (no cron).
  await client.execute({
    sql: "DELETE FROM password_resets WHERE expires_at < ? OR used_at IS NOT NULL",
    args: [new Date(nowMs).toISOString()],
  });
  await client.execute({ sql: "DELETE FROM password_resets WHERE user_id = ?", args: [email] });
  await client.execute({
    sql: "INSERT INTO password_resets (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
    args: [hashResetToken(token), email, new Date(nowMs).toISOString(), new Date(nowMs + RESET_TTL_MS).toISOString()],
  });
  return token;
}

/** The email a valid (existing, unused, unexpired) token belongs to, or null. Lookup is by hash. */
export async function verifyResetToken(client: Client, token: string, nowMs: number = Date.now()): Promise<string | null> {
  if (!token || token.length > 200) return null;
  await ensureSchema(client);
  const result = await client.execute({
    sql: `SELECT r.user_id FROM password_resets r JOIN users u ON u.email = r.user_id
          WHERE r.token_hash = ? AND r.used_at IS NULL AND r.expires_at > ? AND u.blocked_at IS NULL`,
    args: [hashResetToken(token), new Date(nowMs).toISOString()],
  });
  const row = result.rows[0];
  return row ? String(row.user_id) : null;
}

export type CompleteOutcome = "done" | "invalid" | { problems: string };

/**
 * Set a new password with a token. Validates the password first (the token stays usable on a typo),
 * then burns the token atomically (single use even under parallel posts), then applies the same steps
 * as the admin reset-password op: new hash, all sessions ended, failed-login counters cleared.
 */
export async function completePasswordReset(
  client: Client,
  token: string,
  password: string,
  confirm: string,
  nowMs: number = Date.now(),
): Promise<CompleteOutcome> {
  const email = await verifyResetToken(client, token, nowMs);
  if (!email) return "invalid";
  // Imported here so the middleware path does not load the Argon2 binary.
  const { hashPassword, passwordProblems } = await import("./password");
  const problems = passwordProblems(password);
  if (confirm !== password) problems.push("passwords must match");
  if (problems.length > 0) return { problems: `Password must be ${problems.join(", ")}.` };

  const passwordHash = await hashPassword(password);
  const tokenHash = hashResetToken(token);
  const burned = await client.execute({
    sql: "UPDATE password_resets SET used_at = ? WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?",
    args: [new Date(nowMs).toISOString(), tokenHash, new Date(nowMs).toISOString()],
  });
  if (Number(burned.rowsAffected) !== 1) return "invalid";

  await client.execute({ sql: "UPDATE users SET password_hash = ? WHERE email = ?", args: [passwordHash, email] });
  await client.execute({ sql: "DELETE FROM password_resets WHERE user_id = ? AND token_hash != ?", args: [email, tokenHash] });
  await client.execute({ sql: "DELETE FROM sessions WHERE user_id = ?", args: [email] });
  // Failed-login counters are keyed `<email>:<window start>`.
  await client.execute({
    sql: "DELETE FROM login_attempts WHERE substr(key, 1, ?) = ?",
    args: [email.length + 1, `${email}:`],
  });
  console.info("password reset completed");
  return "done";
}

/** Subject, text and HTML of the recovery email: plain, one link, no images or tracking. */
export function buildResetEmail(locale: Locale, link: string): Omit<MailMessage, "to"> {
  const m = getDict(locale).mail;
  const safe = link.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  return {
    subject: m.resetSubject,
    text: `${m.resetIntro}\n\n${link}\n\n${m.resetExpiry}\n${m.resetIgnore}\n`,
    html: `<!doctype html><html lang="${locale}"><body style="font-family:system-ui,sans-serif;line-height:1.5"><p>${m.resetIntro}</p><p><a href="${safe}">${m.resetButton}</a></p><p>${m.resetExpiry}</p><p>${m.resetIgnore}</p></body></html>`,
  };
}

export interface ResetRequestDeps {
  send?: (message: MailMessage) => Promise<boolean>;
  configured?: boolean;
  nowMs?: number;
  /** Floor for the response time (tests pass 0). */
  minMs?: number;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const keyPart = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);

/**
 * Handle "I forgot my password". Always returns normally and the caller always shows the same message.
 * No email is sent for: unknown address, blocked user, rate-limited, mail not configured. The work
 * (counters, lookup, token) is done in every branch and the response time has a floor, so timing does not
 * tell the branches apart.
 */
export async function requestPasswordReset(
  client: Client,
  input: { email: string; ip?: string; pageLocale: Locale },
  deps: ResetRequestDeps = {},
): Promise<void> {
  const started = Date.now();
  const nowMs = deps.nowMs ?? started;
  const send = deps.send ?? sendMail;
  const configured = deps.configured ?? mailConfigured();
  const email = normalizeEmail(input.email);
  try {
    if (configured && isEmail(email)) {
      const emailOk = (await bumpCounter(`pwreset:e:${keyPart(email)}`, 3600, client)) <= RESET_EMAIL_PER_HOUR;
      const ipOk = input.ip ? (await bumpCounter(`pwreset:i:${keyPart(input.ip)}`, 3600, client)) <= RESET_IP_PER_HOUR : true;
      const globalOk =
        emailOk && ipOk
          ? (await bumpCounter(`pwreset:g:${new Date(nowMs).toISOString().slice(0, 10)}`, 2 * 86_400, client)) <= RESET_GLOBAL_PER_DAY
          : false;
      const user = await new SqlAuthStore(client).getUser(email);
      // The same token work happens for a missing user (on a throwaway address) so the cost is alike.
      const eligible = Boolean(user && !user.blockedAt) && globalOk;
      const token = await createResetToken(client, eligible ? email : `unknown:${keyPart(email)}`, nowMs);
      if (eligible) {
        const locale = (await getUserLocale(email, client)) ?? input.pageLocale;
        await send({ to: email, ...buildResetEmail(locale, resetLink(token)) });
        console.info("password reset requested");
      } else {
        await client.execute({ sql: "DELETE FROM password_resets WHERE token_hash = ?", args: [hashResetToken(token)] });
      }
    }
  } catch {
    // Nothing may change the answer: a failure here looks like any other request.
  }
  const floor = deps.minMs ?? MIN_RESPONSE_MS;
  const left = floor - (Date.now() - started);
  if (left > 0) await sleep(left);
}
