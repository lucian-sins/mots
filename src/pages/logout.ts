import type { APIRoute } from "astro";
import { SESSION_COOKIE } from "../lib/config";
import { isSameOrigin } from "../lib/csrf";
import { hashSessionToken, parseCookies } from "../lib/session";
import { getStore } from "../lib/store";

export const prerender = false;

const redirectTo = (path: string, status: number) =>
  new Response(null, { status, headers: { Location: path } });

export const GET: APIRoute = () => redirectTo("/app", 302);

export const POST: APIRoute = async ({ request, cookies }) => {
  if (isSameOrigin(request)) {
    const token = parseCookies(request.headers.get("cookie"))[SESSION_COOKIE];
    if (token) await getStore().deleteSession(hashSessionToken(token));
    cookies.delete(SESSION_COOKIE, { path: "/" });
  }
  // Remove cached app pages and offline data from this device (service worker caches).
  return new Response(null, {
    status: 303,
    headers: { Location: "/login", "Clear-Site-Data": '"cache"' },
  });
};
