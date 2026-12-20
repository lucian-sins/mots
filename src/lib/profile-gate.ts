/** Where a signed-in user must go before using the app (the "Tu perfil" step), or null. */

export const WELCOME_PATH = "/app/welcome";

/**
 * Only app *pages* are gated: /api/* is never redirected, and the welcome page
 * itself is exempt (otherwise it would loop).
 */
export function profileStepRedirect(pathname: string, profileDone: boolean): string | null {
  if (profileDone) return null;
  if (pathname !== "/app" && !pathname.startsWith("/app/")) return null;
  if (pathname === WELCOME_PATH || pathname === `${WELCOME_PATH}/`) return null;
  return WELCOME_PATH;
}
