import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { enrichDeck } from "../../../../lib/enrich";

export const prerender = false;

/**
 * POST /api/decks/[id]/enrich → { processed, remaining }
 * Completes a few pending cards per call (Wiktionary, Tatoeba, optional AI).
 * The deck page calls it repeatedly in the background until remaining is 0.
 */
export const POST: APIRoute = async ({ locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const deck = await getDeckRepo().getDeck(email, params.id ?? "");
  if (!deck) return errorResponse("Deck not found.", 404);
  return json(await enrichDeck(deck, 3));
};
