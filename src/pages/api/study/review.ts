import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getStudy } from "../../../lib/study";

export const prerender = false;

/** POST /api/study/review  { cardId, rating: 1..4, durationMs? } */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);

  const { data } = await readBody(request);
  const cardId = str(data.cardId);
  const rating = Number(data.rating);
  const durationMs = Number(data.durationMs ?? 0);
  if (!cardId) return errorResponse("Missing cardId.", 400);

  const result = await getStudy().submitReview(email, cardId, rating, durationMs);
  if (!result.ok) return errorResponse(result.error, result.status);
  return json(result);
};
