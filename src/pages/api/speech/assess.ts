import type { APIRoute } from "astro";
import { errorResponse } from "../../../lib/api";
import { handleAssessRequest } from "../../../lib/stt";

export const prerender = false;

/**
 * POST /api/speech/assess?ref=…  body: 16 kHz mono WAV  -> recognised text + pronunciation scores
 * GET  /api/speech/assess?probe=1                      -> 204 if available, else 404
 * Signed-in users only; the middleware also guards every /api/* route and checks the origin
 * of POSTs. The audio is never stored.
 */
export const GET: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return errorResponse("Not signed in.", 401);
  return handleAssessRequest(request, locals.user.email);
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return errorResponse("Not signed in.", 401);
  return handleAssessRequest(request, locals.user.email);
};
