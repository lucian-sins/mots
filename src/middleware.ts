/**
 * Astro middleware: security headers, session checks for /app and /api, and
 * same-origin enforcement for state-changing API requests.
 */

import { defineMiddleware } from "astro:middleware";
import { IS_PROD, SESSION_COOKIE } from "./lib/config";
import { isSameOrigin } from "./lib/csrf";
import { hashSessionToken, parseCookies } from "./lib/session";
import { getStore } from "./lib/store";

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

// CSP only in production: Astro dev/HMR injects inline scripts that a strict
// policy would block.
const PROD_CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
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

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  const isApp = url.pathname.startsWith("/app");
  const isApi = url.pathname.startsWith("/api/") && url.pathname !== "/api/health";

  if (isApp || isApi) {
    const token = parseCookies(context.request.headers.get("cookie"))[SESSION_COOKIE];
    const session = token ? await getStore().getSession(hashSessionToken(token)) : null;
    if (!session || Date.parse(session.expiresAt) < Date.now()) {
      return isApi ? jsonError(401, "Not signed in.") : context.redirect("/login");
    }
    if (
      isApi &&
      !["GET", "HEAD"].includes(context.request.method) &&
      !isSameOrigin(context.request)
    ) {
      return jsonError(403, "Invalid request origin.");
    }
    context.locals.user = { email: session.userId, createdAt: session.createdAt };
  }

  const response = await next();
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value);
  }
  if (IS_PROD) {
    response.headers.set("Content-Security-Policy", PROD_CSP);
  }
  return response;
});
