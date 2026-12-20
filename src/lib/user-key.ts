/**
 * A short opaque id of the signed-in user, sent to that user's own browser.
 *
 * The service worker uses it to know whose private data (cached pages, study
 * queue, audio, queued answers) it holds, and to throw that data away when a
 * different account signs in on the same device. It is a one-way hash of the
 * email, never the email itself.
 */

import { createHash } from "node:crypto";

/** Response header carrying the key on every authenticated response. */
export const USER_KEY_HEADER = "X-Mots-Uid";
/** Request header the service worker adds to replayed offline requests. */
export const EXPECT_USER_HEADER = "X-Mots-Expect-Uid";
/** Request header that makes a review POST safe to repeat. */
export const IDEMPOTENCY_HEADER = "Idempotency-Key";

export function userKey(email: string): string {
  return createHash("sha256").update(`mots-uid:${email}`).digest("hex").slice(0, 24);
}

/**
 * A replayed offline request names the account it was recorded for. When the
 * current session belongs to someone else it must not be applied.
 */
export function expectedUserMatches(request: Request, currentKey: string): boolean {
  const expected = request.headers.get(EXPECT_USER_HEADER);
  return !expected || expected === currentKey;
}

const IDEM_RE = /^[0-9a-f-]{16,64}$/i;

/** The idempotency key of a request, or "" when absent or malformed. */
export function idempotencyKey(request: Request): string {
  const value = request.headers.get(IDEMPOTENCY_HEADER) ?? "";
  return IDEM_RE.test(value) ? value.toLowerCase() : "";
}
