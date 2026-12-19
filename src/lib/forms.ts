/** Helpers for HTML-form API routes: redirect back with a notice or an error. */

import { json, seeOther } from "./api";

/** Only same-site relative paths are accepted as return addresses. */
export function safeReturn(value: unknown, fallback: string): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    ? value
    : fallback;
}

function withParam(path: string, key: string, value: string): string {
  const url = new URL(path, "http://x");
  url.searchParams.set(key, value);
  return url.pathname + url.search;
}

/** Reply to a JSON or form request after a successful action. */
export function done(isJson: boolean, back: string, notice: string, data: object = {}): Response {
  return isJson ? json({ ok: true, ...data }) : seeOther(withParam(back, "notice", notice));
}

/** Reply to a JSON or form request after a failed action (message in English). */
export function failed(isJson: boolean, back: string, error: string, status: number): Response {
  return isJson ? json({ error }, status) : seeOther(withParam(back, "error", error));
}
