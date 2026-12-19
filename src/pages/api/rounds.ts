import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { getProgress } from "../../lib/progress";

export const prerender = false;

const int = (value: unknown, max = 1000) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));

/** POST /api/rounds — save a finished round; returns XP, level, streak and daily goal. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const id = str(data.id);
  if (!/^[0-9a-f-]{16,64}$/i.test(id)) return errorResponse("Unknown action.", 400);
  const result = await getProgress().saveRound(
    email,
    {
      id,
      deckId: str(data.deckId).slice(0, 64),
      gameMode: str(data.gameMode).slice(0, 20) || "mix",
      challengeId: str(data.challengeId).slice(0, 64),
      startedAt: str(data.startedAt) || new Date().toISOString(),
      cards: int(data.cards),
      correct: int(data.correct),
      bestCombo: int(data.bestCombo),
      newLearned: int(data.newLearned),
      genderErrors: int(data.genderErrors),
    },
    new Date(),
    locals.timeZone,
  );
  return json(result);
};
