import type { APIRoute } from "astro";
import { errorResponse, readFormData } from "../../../../lib/api";
import { getDeckRepo, mayEdit } from "../../../../lib/decks";
import { done, failed } from "../../../../lib/forms";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/**
 * POST /api/decks/[id]/better  (form)  card=<id>&card=<id>…
 * The dictionary offers better translations for some cards of the deck (betterAnswer in enrich.ts). The ticked cards
 * take them over, and the page completes these cards like new ones; with ?keep=1 none does. None is offered again.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "better", 20);
  if (limited) return limited;
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, params.id ?? "");
  if (!deck) return failed(false, "/app", "Deck not found.", 404);
  const back = `/app/decks/${deck.id}`;
  if (!mayEdit(deck.access)) return failed(false, back, "You can only view this deck.", 403);
  const keep = new URL(request.url).searchParams.has("keep");
  const ticked = keep ? [] : (await readFormData(request)).getAll("card").map(String);
  const changed = await repo.takeBetter(email, deck.id, new Set(ticked));
  return done(false, back, changed > 0 ? "translations-changed" : "translations-kept");
};
