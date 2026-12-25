import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { SESSION_COOKIE } from "../../lib/config";
import { getDb } from "../../lib/db";
import { forgetDevice, notifyMyself, saveDevice, savePushPrefs } from "../../lib/notify";
import { limitRoute } from "../../lib/request-limit";
import { hashSessionToken, parseCookies } from "../../lib/session";
import { serverKeys } from "../../lib/web-push";

export const prerender = false;

/** GET /api/push → { key }: the public key a browser needs to turn notifications on. */
export const GET: APIRoute = async ({ locals }) => {
  if (!locals.user) return errorResponse("Not signed in.", 401);
  return json({ key: (await serverKeys(getDb())).publicKey });
};

/**
 * POST /api/push (JSON), always about the signed-in person:
 *   { op: "on", endpoint, p256dh, auth }   { op: "off", endpoint }
 *   { op: "prefs", classes?, live?, people?, daily?, hour? } → { ok, prefs }   { op: "check" } sends one to try (admin only)
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  const token = parseCookies(request.headers.get("cookie"))[SESSION_COOKIE];
  if (!email || !token) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "push", 30);
  if (limited) return limited;
  const { data } = await readBody(request, 10_000);
  switch (str(data.op)) {
    case "on": {
      const result = await saveDevice(email, hashSessionToken(token), { endpoint: data.endpoint, p256dh: data.p256dh, auth: data.auth }, locals.timeZone);
      return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
    }
    case "off":
      await forgetDevice(email, data.endpoint);
      return json({ ok: true });
    case "prefs":
      return json({ ok: true, prefs: await savePushPrefs(email, data) });
    case "check": {
      if (locals.user?.role !== "admin" && !locals.user?.isSuperuser) return errorResponse("Forbidden.", 403);
      const tooMany = await limitRoute(email, "push-check", 9);
      if (tooMany) return tooMany;
      const result = await notifyMyself(email);
      return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
    }
    default:
      return errorResponse("Unknown operation.", 400);
  }
};
