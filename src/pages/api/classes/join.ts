import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../lib/api";
import { getClassAccess } from "../../../lib/class-access";

export const prerender = false;

/**
 * POST /api/classes/join (JSON; session + same-origin are checked by the middleware)
 *   { code }  — with or without the dash, any case
 *   → 200 { ok: true, classId, already }   (already: true when the user was a member of that class)
 *   → 4xx { error }   (404 unknown/invalid code, 400 expired / turned off / used up / archived / full,
 *                      403 blocked or "only listed people", 429 too many attempts)
 */
export const POST: APIRoute = async ({ request, locals, clientAddress }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  let ip = "";
  try {
    ip = clientAddress;
  } catch {
    ip = "";
  }
  const result = await getClassAccess().joinWithCode(email, data.code, ip);
  return result.ok ? json({ ok: true, classId: result.value.classId, already: result.value.already }) : errorResponse(result.error, result.status);
};
