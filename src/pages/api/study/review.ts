import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { underRequestLimit } from "../../../lib/request-limit";
import { getStudy } from "../../../lib/study";
import { expectedUserMatches, idempotencyKey } from "../../../lib/user-key";
import type { Verdict } from "../../../lib/xp";

export const prerender = false;

const VERDICTS: Verdict[] = ["correct", "almost", "gender", "wrong"];
/** Answers per minute and user. Generous: an offline session is replayed in one go. */
const MAX_REVIEWS_PER_MINUTE = 300;

/**
 * POST /api/study/review
 *   Classic:  { cardId, rating: 1..4, durationMs? }
 *   Games:    { cardId, game, verdict, typed?, durationMs, roundId, combo, rating? }
 * Games send a verdict (and the typed text); the server checks it, then turns it into an FSRS grade and XP.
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
  const verdict = VERDICTS.find((v) => v === data.verdict);

  // The server grades typed games itself and clamps combo, duration and XP; see StudyService.submitAnswer.
  const result = await getStudy().submitAnswer(
    email,
    {
      cardId,
      game: str(data.game) || "flip",
      verdict,
      typed: typeof data.typed === "string" ? data.typed : undefined,
      override: data.override === true,
      rating: Number(data.rating),
      durationMs: Number(data.durationMs ?? 0),
      combo: Number(data.combo),
      roundId: str(data.roundId),
      idemKey: idempotencyKey(request),
      timeZone: locals.timeZone,
    },
    new Date(),
  );
  if (!result.ok) return errorResponse(result.error, result.status);
  return json(result);
};
