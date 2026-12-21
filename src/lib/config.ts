/**
 * Runtime configuration.
 *
 * Everything comes from environment variables so the GitHub repository never
 * contains environment-specific values. In production, Vercel injects these
 * from the project settings. The database settings live in db.ts
 * (TURSO_DATABASE_URL, TURSO_AUTH_TOKEN).
 */

export const APP_URL = (process.env.APP_URL ?? "http://localhost:4321").replace(/\/+$/, "");

export const IS_PROD = process.env.NODE_ENV === "production";

// A missing APP_URL in production makes every same-origin check fail (403) and cookies non-secure:
// say so in the server log instead of failing silently (not fatal, so a build without it still works).
if (IS_PROD && !process.env.APP_URL && process.env.VERCEL) {
  console.warn("APP_URL is not set: it defaults to http://localhost:4321, so form posts will be rejected. Set it in the Vercel project settings.");
}

export const SESSION_COOKIE = "sid";

export const SESSION_MAX_AGE_DAYS = Number(process.env.SESSION_MAX_AGE_DAYS ?? 30);

/** Secure cookies whenever the app URL is https (always true in production). */
export const COOKIE_SECURE =
  process.env.COOKIE_SECURE === undefined
    ? APP_URL.startsWith("https://")
    : process.env.COOKIE_SECURE === "true";
