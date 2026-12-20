import type { APIRoute } from "astro";
import { LOCALE_COOKIE, isLocale } from "../../i18n";
import { readBody, str } from "../../lib/api";
import { COOKIE_SECURE, SESSION_COOKIE } from "../../lib/config";
import { setUserLocale } from "../../lib/prefs";
import { safeLocalPath } from "../../lib/safe-path";
import { hashSessionToken, parseCookies } from "../../lib/session";
import { getStore } from "../../lib/store";

export const prerender = false;

/** Only same-site relative paths are accepted as the return address. */
function safeRedirect(value: string): string {
  return safeLocalPath(value, "/");
}

/** Switch the UI language: sets the `lang` cookie and remembers it on the account. */
export const POST: APIRoute = async ({ request, cookies }) => {
  const { data } = await readBody(request);
  const locale = str(data.locale);
  const back = safeRedirect(str(data.redirect));
  if (isLocale(locale)) {
    cookies.set(LOCALE_COOKIE, locale, {
      path: "/",
      maxAge: 365 * 86_400,
      sameSite: "lax",
      secure: COOKIE_SECURE,
      httpOnly: false,
    });
    const token = parseCookies(request.headers.get("cookie"))[SESSION_COOKIE];
    if (token) {
      const session = await getStore().getSession(hashSessionToken(token));
      if (session) await setUserLocale(session.userId, locale);
    }
  }
  return new Response(null, { status: 303, headers: { Location: back } });
};
