/** Return addresses: same-origin paths only. */

import { APP_URL } from "./config";

// Backslashes (browsers read `\` as `/`, so `/\evil.com` is `//evil.com`) and control characters
// (tab/newline are stripped by URL parsers) never belong in a local path.
const UNSAFE = /[\\\u0000-\u001f\u007f]/;

/**
 * `value` when it is a path on this site (`/app/decks?x=1`), else `fallback`.
 * The value is parsed against APP_URL and must stay on the same origin.
 */
export function safeLocalPath(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || UNSAFE.test(value)) {
    return fallback;
  }
  try {
    const base = new URL(APP_URL);
    const url = new URL(value, base);
    if (url.origin !== base.origin) return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
