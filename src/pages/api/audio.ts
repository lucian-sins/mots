import type { APIRoute } from "astro";
import { errorResponse } from "../../lib/api";
import { handleAudioRequest } from "../../lib/tts";

export const prerender = false;

/**
 * GET /api/audio?lang=fr&text=…[&kind=sentence]  -> audio/mpeg (neural voice, generated once)
 * GET /api/audio?probe=1                         -> 204 if a voice is configured, else 404
 * Signed-in users only (the middleware also guards every /api/* route).
 */
export const GET: APIRoute = async ({ url, locals }) => {
  if (!locals.user) return errorResponse("Not signed in.", 401);
  return handleAudioRequest(url.searchParams, locals.user.email);
};
