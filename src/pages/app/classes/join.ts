import type { APIRoute } from "astro";
import { readBody, seeOther } from "../../../lib/api";
import { getClassAccess } from "../../../lib/class-access";
import { isSameOrigin } from "../../../lib/csrf";
import { normalizeClassCode } from "../../../lib/class-ui";
import { getDict, translateMessage } from "../../../i18n";

export const prerender = false;

/**
 * No-JS handler for the "Join a class" form (not under /api, so the origin is checked here). Joins through
 * the same library call as POST /api/classes/join, then goes to the class page or back with ?error=.
 */
export const POST: APIRoute = async ({ request, locals, clientAddress }) => {
  const t = getDict(locals.locale);
  const email = locals.user?.email;
  if (!email) return seeOther("/login");
  if (!isSameOrigin(request)) return new Response("Invalid request origin.", { status: 403 });

  const { data } = await readBody(request);
  const code = normalizeClassCode(data.code);
  if (!code) return seeOther(`/app/classes?error=${encodeURIComponent(t.classes.invalidCode)}#join`);

  let ip = "";
  try {
    ip = clientAddress;
  } catch {
    ip = "";
  }
  const result = await getClassAccess().joinWithCode(email, code, ip);
  if (result.ok) return seeOther(`/app/groups/${encodeURIComponent(result.value.classId)}?notice=class-joined`);
  return seeOther(`/app/classes?error=${encodeURIComponent(translateMessage(result.error, locals.locale))}#join`);
};
