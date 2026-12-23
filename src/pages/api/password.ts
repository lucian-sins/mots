import type { APIRoute } from "astro";
import { errorResponse, readBody } from "../../lib/api";
import { SESSION_COOKIE } from "../../lib/config";
import { getDb } from "../../lib/db";
import { done, failed } from "../../lib/forms";
import { hashSessionToken, parseCookies } from "../../lib/session";
import { getStore } from "../../lib/store";

export const prerender = false;

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** POST /api/password  { current, password, confirm } (form or JSON) → new password; other devices are signed out. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const { changePassword } = await import("../../lib/change-password");
  const outcome = await changePassword(getDb(), getStore(), {
    email,
    current: text(data.current),
    next: text(data.password),
    confirm: text(data.confirm),
    keepTokenHash: hashSessionToken(parseCookies(request.headers.get("cookie"))[SESSION_COOKIE] ?? ""),
  });
  return outcome.ok
    ? done(isJson, "/app/profile", "password-changed")
    : failed(isJson, "/app/profile", outcome.error, outcome.status);
};
