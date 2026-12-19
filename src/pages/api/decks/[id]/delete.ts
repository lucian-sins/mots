import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";

export const prerender = false;

/** POST /api/decks/[id]/delete */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const deckId = params.id ?? "";

  const { isJson } = await readBody(request);
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, deckId);
  if (!deck) return errorResponse("Deck not found.", 404);
  if (!(await repo.deleteDeck(email, deckId))) {
    return errorResponse("Only the deck owner can do that.", 403);
  }

  if (isJson) return json({ ok: true });
  return seeOther("/app?notice=deck-deleted");
};
