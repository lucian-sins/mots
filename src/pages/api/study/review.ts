import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { PRODUCTION, RECOGNITION } from "../../../lib/games";
import { underRequestLimit } from "../../../lib/request-limit";
import { getStudy } from "../../../lib/study";
import { expectedUserMatches, idempotencyKey } from "../../../lib/user-key";
import { type Verdict, gradeFor, xpFor } from "../../../lib/xp";

export const prerender = false;

const VERDICTS: Verdict[] = ["correct", "almost", "gender", "wrong"];
/** Answers per minute and user. Generous: an offline session is replayed in one go. */
const MAX_REVIEWS_PER_MINUTE = 300;

/**
 * POST /api/study/review
 *   Classic:  { cardId, rating: 1..4, durationMs? }
 *   Games:    { cardId, game, verdict, durationMs, roundId, combo, rating? }
 * Games send a verdict; the server turns it into an FSRS grade and XP.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  // A replayed offline answer is only applied to the account it was recorded for.
  if (!expectedUserMatches(request, locals.userKey ?? "")) return errorResponse("This was saved for another account.", 409);
  if (!(await underRequestLimit(email, "review", MAX_REVIEWS_PER_MINUTE))) {
    return errorResponse("Too many requests. Wait a moment.", 429);
  }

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
    idemKey: idempotencyKey(request),
  });
  if (!result.ok) return errorResponse(result.error, result.status);
  return json({ ...result, rating, xp });
};
