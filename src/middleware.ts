/**
 * Astro middleware: security headers on every response, session checks for
 * everything under /app.
 */

import { defineMiddleware } from "astro:middleware";
import { IS_PROD, SESSION_COOKIE } from "./lib/config";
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

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);

  if (url.pathname.startsWith("/app")) {
    const token = parseCookies(context.request.headers.get("cookie"))[SESSION_COOKIE];
    if (!token) return context.redirect("/login");
    const session = await getStore().getSession(hashSessionToken(token));
    if (!session || Date.parse(session.expiresAt) < Date.now()) {
      return context.redirect("/login");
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
