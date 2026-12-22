import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../lib/api";
import { getClassAccess } from "../../../lib/class-access";

export const prerender = false;

/**
 * POST /api/classes/leave (JSON; session + same-origin are checked by the middleware)
 *   { classId } → 200 { ok: true } | 4xx { error }   (teachers cannot leave their class)
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const result = await getClassAccess().leaveClass(email, data.classId);
  return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
};
