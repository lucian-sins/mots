/**
 * Astro middleware: security headers, session checks for /app and /api, and
 * same-origin enforcement for state-changing API requests.
 */

import { defineMiddleware } from "astro:middleware";
import { IS_PROD, SESSION_COOKIE } from "./lib/config";
import { actorFor, canManage } from "./lib/admin";
import { inlineScriptHashes } from "./lib/csp-hashes";
import { isSameOrigin } from "./lib/csrf";
import { profileStepRedirect } from "./lib/profile-gate";
import { hashSessionToken, parseCookies } from "./lib/session";
import { getStore } from "./lib/store";
import { BodyTooLargeError } from "./lib/api";
import { watched } from "./lib/problems";
import { USER_KEY_HEADER, userKey } from "./lib/user-key";
import { DEFAULT_LOCALE, LOCALE_COOKIE, getDict, isLocale, translateMessage } from "./i18n";
import { DEFAULT_TIME_ZONE, TZ_COOKIE, isValidTimeZone } from "./lib/time";

/** Routes under /api that work without a session (still same-origin checked). */
const PUBLIC_API = new Set(["/api/health", "/api/locale"]);

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

// CSP only in production: Astro dev/HMR injects inline scripts that a strict
// policy would block.
const cspFor = (scriptHashes: string[]) => [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  ["script-src 'self'", ...scriptHashes.map((h) => `'sha256-${h}'`)].join(" "),
  // Recorded words are fetched, to cut their silence (lib/word-clip.ts): the same single origin as media-src.
  "connect-src 'self' https://upload.wikimedia.org",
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

/** The /app/admin* page for someone who is not an admin: a plain 403, never a redirect (no loops). */
function forbiddenPage(locale: import("./i18n").Locale): Response {
  const t = getDict(locale).admin;
  const html = `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${t.forbiddenTitle} — Mots</title></head><body style="font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1.25rem;line-height:1.5"><h1>${t.forbiddenTitle}</h1><p>${t.forbiddenBody}</p><p><a href="/app">${t.forbiddenBack}</a></p></body></html>`;
  return new Response(html, {
    status: 403,
    headers: { ...SECURITY_HEADERS, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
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

// `watched` only writes down what breaks (lib/problems.ts); every check and every answer stays as it is here.
export const onRequest = defineMiddleware(watched(async (context, next) => {
  const url = new URL(context.request.url);
  const isApp = url.pathname.startsWith("/app");
  const isApi = url.pathname.startsWith("/api/") && !PUBLIC_API.has(url.pathname);
  const cookies = parseCookies(context.request.headers.get("cookie"));

  const lang = cookies[LOCALE_COOKIE];
  context.locals.locale = isLocale(lang) ? lang : DEFAULT_LOCALE;
  // parseCookies already decoded it; decoding twice threw on a malformed value.
  const tz = cookies[TZ_COOKIE] ?? "";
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
    const profileDone = session.profileDone === true;
    // Role comes from the database on every request; the superuser from the environment (never stored).
    const actor = actorFor(session.userId, session.role ?? "member");
    context.locals.user = {
      email: session.userId,
      createdAt: session.createdAt,
      profileDone,
      role: actor.role,
      isSuperuser: actor.superuser,
      teacher: session.teacher === true,
      learning: session.learning ?? ["fr"],
    };
    context.locals.userKey = userKey(session.userId);
    // The admin panel and its API: admins and the superuser only.
    const adminArea = url.pathname.startsWith("/app/admin") || url.pathname === "/api/admin" || url.pathname.startsWith("/api/admin/");
    if (adminArea && !canManage(actor)) {
      return isApi ? jsonError(403, translateMessage("Forbidden.", context.locals.locale)) : forbiddenPage(context.locals.locale);
    }
    // First visit after sign-up (or for pre-existing users): "Tu perfil" step.
    const gate = profileStepRedirect(url.pathname, profileDone);
    if (gate) return context.redirect(gate);
  }

  let response: Response;
  try {
    response = await next();
  } catch (error) {
    // readBody refuses oversized request bodies; every other error keeps its normal handling.
    if (!(error instanceof BodyTooLargeError)) throw error;
    response = jsonError(413, translateMessage("Request body too large.", context.locals.locale));
  }
  response = await localizeApiError(response, context.locals.locale, url.pathname);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    // /reset carries a one-time token: its page sets its own Referrer-Policy, keep it.
    if (name === "Referrer-Policy" && response.headers.has(name)) continue;
    response.headers.set(name, value);
  }
  // Tells the service worker whose private data this response belongs to (see lib/user-key.ts).
  if (context.locals.userKey) response.headers.set(USER_KEY_HEADER, context.locals.userKey);
  if (IS_PROD || process.env.FORCE_CSP === "1") {
    let hashes: string[] = [];
    if ((response.headers.get("content-type") ?? "").includes("text/html")) {
      const html = await response.text();
      hashes = await inlineScriptHashes(html);
      response = new Response(html, { status: response.status, headers: response.headers });
    }
    response.headers.set("Content-Security-Policy", cspFor(hashes));
  }
  return response;
}));
