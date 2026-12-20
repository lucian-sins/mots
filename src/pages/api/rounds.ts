import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { getChallenges } from "../../lib/challenges";
import { getDeckRepo } from "../../lib/decks";
import { getProgress } from "../../lib/progress";
import { underRequestLimit } from "../../lib/request-limit";
import { cleanGameMode, cleanStartedAt } from "../../lib/round-rules";
import { expectedUserMatches } from "../../lib/user-key";

export const prerender = false;

const int = (value: unknown, max = 1000) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));
const MAX_ROUNDS_PER_MINUTE = 30;

/** POST /api/rounds — save a finished round; returns XP, level, streak and daily goal. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  // A replayed offline round is only applied to the account it was recorded for.
  if (!expectedUserMatches(request, locals.userKey ?? "")) return errorResponse("This was saved for another account.", 409);
  if (!(await underRequestLimit(email, "round", MAX_ROUNDS_PER_MINUTE))) {
    return errorResponse("Too many requests. Wait a moment.", 429);
  }
  const { data } = await readBody(request);
  const id = str(data.id);
  if (!/^[0-9a-f-]{16,64}$/i.test(id)) return errorResponse("Unknown action.", 400);

  // The deck and the challenge must be ones this user can see (own, shared with them, their group's).
  const deckId = str(data.deckId).slice(0, 64);
  if (deckId && !(await getDeckRepo().getDeck(email, deckId))) return errorResponse("Deck not found.", 404);
  const challengeId = str(data.challengeId).slice(0, 64);
  if (challengeId && !(await getChallenges().get(email, challengeId))) return errorResponse("Challenge not found.", 404);

  const now = new Date();
  const result = await getProgress().saveRound(
    email,
    {
      id,
      deckId,
      gameMode: cleanGameMode(str(data.gameMode)),
      challengeId,
      startedAt: cleanStartedAt(str(data.startedAt), now),
      cards: int(data.cards),
      correct: int(data.correct),
      bestCombo: int(data.bestCombo),
      newLearned: int(data.newLearned),
      genderErrors: int(data.genderErrors),
    },
    now,
    locals.timeZone,
  );
  return json(result);
};
