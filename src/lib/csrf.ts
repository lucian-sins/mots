/**
 * CSRF protection for state-changing requests.
 *
 * Mutating requests must carry an Origin (or Referer) header matching the app
 * URL. Together with SameSite=Lax session cookies this blocks cross-site form
 * posts; a non-browser client without an Origin header still needs the session
 * cookie to do anything.
 */

import { APP_URL } from "./config";

function isAppOrigin(value: string): boolean {
  try {
    return new URL(value).origin === new URL(APP_URL).origin;
  } catch {
    return false;
  }
}

export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin) return isAppOrigin(origin);

  const referer = request.headers.get("referer");
  if (referer) return isAppOrigin(referer);

  // No Origin and no Referer: non-browser client. Allow it; the session cookie
  // (SameSite=Lax, HttpOnly) is still required for anything protected.
  return true;
}
