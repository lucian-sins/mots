import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { enricherFor, enrichDeck } from "../../../../lib/enrich";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/**
 * POST /api/decks/[id]/enrich → { processed, remaining }
 * Completes a few pending cards per call (Wiktionary, Tatoeba, optional AI).
 * The deck page calls it repeatedly in the background until remaining is 0.
 */
export const POST: APIRoute = async ({ locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "enrich", 90);
  if (limited) return limited;
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, params.id ?? "");
  if (!deck) return errorResponse("Deck not found.", 404);
  // Enrichment writes to the shared cards: owner or edit access only.
  if (deck.access === "view") return errorResponse("You can only view this deck.", 403);
  return json(await enrichDeck(deck, 3, repo, enricherFor(email)));
};
