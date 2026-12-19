/**
 * Astro middleware: security headers, session checks for /app and /api, and
 * same-origin enforcement for state-changing API requests.
 */

import { defineMiddleware } from "astro:middleware";
import { IS_PROD, SESSION_COOKIE } from "./lib/config";
import { isSameOrigin } from "./lib/csrf";
import { hashSessionToken, parseCookies } from "./lib/session";
import { getStore } from "./lib/store";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, translateMessage } from "./i18n";
import { DEFAULT_TIME_ZONE, TZ_COOKIE, isValidTimeZone } from "./lib/time";

/** Routes under /api that work without a session (still same-origin checked). */
const PUBLIC_API = new Set(["/api/health", "/api/locale"]);

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(self), geolocation=()",
};

// CSP only in production: Astro dev/HMR injects inline scripts that a strict
// policy would block.
const PROD_CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "media-src 'self' https://upload.wikimedia.org",
  "manifest-src 'self'",
  "worker-src 'self'",
  "font-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

function jsonError(status: number, error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** Translate `{ error }` bodies of failed API responses into the UI language. */
async function localizeApiError(
  response: Response,
  locale: import("./i18n").Locale,
  pathname: string,
): Promise<Response> {
  if (locale === "en" || !pathname.startsWith("/api/") || response.status < 400) return response;
  if (!(response.headers.get("content-type") ?? "").includes("application/json")) return response;
  try {
    const body = (await response.clone().json()) as { error?: unknown };
    if (typeof body.error !== "string") return response;
    const translated = translateMessage(body.error, locale);
    if (translated === body.error) return response;
    return new Response(JSON.stringify({ ...body, error: translated }), {
      status: response.status,
      headers: response.headers,
    });
  } catch {
    return response;
  }
}

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  const isApp = url.pathname.startsWith("/app");
  const isApi = url.pathname.startsWith("/api/") && !PUBLIC_API.has(url.pathname);
  const cookies = parseCookies(context.request.headers.get("cookie"));

  const lang = cookies[LOCALE_COOKIE];
  context.locals.locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
  const tz = cookies[TZ_COOKIE] ? decodeURIComponent(cookies[TZ_COOKIE]) : "";
  context.locals.timeZone = isValidTimeZone(tz) ? tz : DEFAULT_TIME_ZONE;

  if (
    url.pathname.startsWith("/api/") &&
    !["GET", "HEAD"].includes(context.request.method) &&
    !isSameOrigin(context.request)
  ) {
    return jsonError(403, translateMessage("Invalid request origin.", context.locals.locale));
  }

  if (isApp || isApi) {
    const token = cookies[SESSION_COOKIE];
    const session = token ? await getStore().getSession(hashSessionToken(token)) : null;
    if (!session || Date.parse(session.expiresAt) < Date.now()) {
      return isApi
        ? jsonError(401, translateMessage("Not signed in.", context.locals.locale))
        : context.redirect("/login");
    }
    context.locals.user = { email: session.userId, createdAt: session.createdAt };
  }

  let response = await next();
  response = await localizeApiError(response, context.locals.locale, url.pathname);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value);
  }
  if (IS_PROD) {
    response.headers.set("Content-Security-Policy", PROD_CSP);
  }
  return response;
});
