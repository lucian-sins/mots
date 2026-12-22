import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { enricherFor, enrichDeck } from "../../../../lib/enrich";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/**
 * POST /api/decks/[id]/verify → { processed, remaining }
 * Checks a few cards of the deck against the dictionary (part of speech, gender, h aspiré…) for
 * anyone who can see the deck, so members who only study it get verified articles too. Only cards
 * that were already completed are touched, no AI is asked, and nothing but dictionary facts is written.
 * (Completing new cards stays with /enrich, which needs edit access.)
 */
export const POST: APIRoute = async ({ locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "verify", 90);
  if (limited) return limited;
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, params.id ?? "");
  if (!deck) return errorResponse("Deck not found.", 404);
  return json(await enrichDeck(deck, 4, repo, { ...enricherFor(email), ai: async () => null }, true));
};
