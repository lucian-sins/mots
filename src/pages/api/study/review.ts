import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { PRODUCTION, RECOGNITION } from "../../../lib/games";
import { getStudy } from "../../../lib/study";
import { type Verdict, gradeFor, xpFor } from "../../../lib/xp";

export const prerender = false;

const VERDICTS: Verdict[] = ["correct", "almost", "gender", "wrong"];

/**
 * POST /api/study/review
 *   Classic:  { cardId, rating: 1..4, durationMs? }
 *   Games:    { cardId, game, verdict, durationMs, roundId, combo, rating? }
 * Games send a verdict; the server turns it into an FSRS grade and XP.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);

  const { data } = await readBody(request);
  const cardId = str(data.cardId);
  if (!cardId) return errorResponse("Missing cardId.", 400);
  const durationMs = Number(data.durationMs ?? 0);
  const game = str(data.game) || "flip";
  const verdict = VERDICTS.find((v) => v === data.verdict);
  const recognition = RECOGNITION.has(game);

  let rating = Number(data.rating);
  if (verdict) {
    const suggested = gradeFor(verdict, durationMs, recognition);
    // The learner may override ("I was right"), but recognition games never give Easy.
    rating = [1, 2, 3, 4].includes(rating) ? rating : suggested;
    if (recognition && rating === 4) rating = 3;
  }
  const correct = verdict ? verdict !== "wrong" : rating > 1;
  const xp = verdict
    ? xpFor(game, verdict, Math.max(0, Number(data.combo) || 0), PRODUCTION.has(game))
    : correct
      ? 10
      : 0;

  const result = await getStudy().submitReview(email, cardId, rating, durationMs, new Date(), {
    gameMode: game,
    roundId: str(data.roundId),
    correct,
    errorKind: verdict === "gender" ? "gender" : verdict === "almost" ? "spelling" : verdict === "wrong" ? "meaning" : "",
    xp,
  });
  if (!result.ok) return errorResponse(result.error, result.status);
  return json({ ...result, rating, xp });
};
