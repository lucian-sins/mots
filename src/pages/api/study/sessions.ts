import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getDeckRepo } from "../../../lib/decks";
import { underRequestLimit } from "../../../lib/request-limit";
import { cleanSessionInput, getStudySessions } from "../../../lib/study-sessions";
import { expectedUserMatches } from "../../../lib/user-key";

export const prerender = false;

/** Same ceiling as answers: a session is saved after each one. */
const MAX_SESSION_SAVES_PER_MINUTE = 300;

/**
 * POST /api/study/sessions
 *   { op: "save", id, deckIds, mode, size, cardIds, position, stats, startedAt }  after each answer
 *   { op: "finish", id }   the round is over
 *   { op: "discard", id }  drop it (the undo is a new "save")
 * Every operation only reaches the signed-in user's own sessions.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  if (!expectedUserMatches(request, locals.userKey ?? "")) return errorResponse("This was saved for another account.", 409);
  if (!(await underRequestLimit(email, "session", MAX_SESSION_SAVES_PER_MINUTE))) {
    return errorResponse("Too many requests. Wait a moment.", 429);
  }
  const { data } = await readBody(request);
  const op = str(data.op);
  const sessions = getStudySessions();

  if (op === "finish" || op === "discard") {
    const id = str(data.id).slice(0, 64);
    if (op === "finish") await sessions.finish(email, id);
    else await sessions.discard(email, id);
    return json({ ok: true });
  }
  if (op !== "save") return errorResponse("Unknown action.", 400);

  const input = cleanSessionInput(data, new Date());
  if (!input) return errorResponse("Unknown action.", 400);
  // The deck must be one this user can see.
  for (const deckId of input.deckIds) {
    if (!(await getDeckRepo().getDeck(email, deckId))) return errorResponse("Deck not found.", 404);
  }
  if (!(await sessions.save(email, input))) return errorResponse("Unknown action.", 409);
  return json({ ok: true });
};
