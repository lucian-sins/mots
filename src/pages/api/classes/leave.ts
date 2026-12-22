import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther } from "../../../lib/api";
import { translateMessage } from "../../../i18n";
import { getClassAccess } from "../../../lib/class-access";

export const prerender = false;

/**
 * POST /api/classes/leave (JSON; session + same-origin are checked by the middleware)
 *   { classId } → 200 { ok: true } | 4xx { error }   (teachers cannot leave their class)
 * A plain form post (no JS) is answered with a redirect: /app/classes, or back to the class with ?error=.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data, isJson } = await readBody(request);
  const result = await getClassAccess().leaveClass(email, data.classId);
  if (!isJson) {
    if (result.ok) return seeOther("/app/classes?notice=class-left");
    const back = typeof data.classId === "string" ? `/app/groups/${encodeURIComponent(data.classId)}` : "/app/classes";
    return seeOther(`${back}?error=${encodeURIComponent(translateMessage(result.error, locals.locale))}`);
  }
  return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
};
