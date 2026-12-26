import type { APIRoute } from "astro";
import { aiAvailable, enrichWithAi, underDailyLimit } from "../../../../lib/ai";
import { errorResponse, json } from "../../../../lib/api";
import { getDeckRepo, mayEditCard } from "../../../../lib/decks";
import { sides } from "../../../../lib/enrich";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/** POST /api/cards/[id]/example → a new AI example sentence for the card. */
export const POST: APIRoute = async ({ locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "example", 20);
  if (limited) return limited;
  const repo = getDeckRepo();
  const card = await repo.getCard(email, params.id ?? "");
  if (!card) return errorResponse("Card not found.", 404);
  const deck = await repo.getDeck(email, card.deckId);
  if (!deck || !mayEditCard(deck.access, card.userId, email)) return errorResponse("You can only view this deck.", 403);
  if (!aiAvailable()) return errorResponse("AI is not configured.", 503);
  if (!(await underDailyLimit(email))) return errorResponse("Daily AI limit reached. Try again tomorrow.", 429);
  const side = sides(card, deck);
  const ai = await enrichWithAi(side.fr, side.es, side.other, side.learnt);
  if (!ai?.exampleFr || !ai.exampleEs) return errorResponse("The AI did not answer. Try again later.", 502);
  await repo.applyEnrichment(card.id, { exampleFr: ai.exampleFr, exampleEs: ai.exampleEs }, ["exampleFr", "exampleEs"]);
  return json({ exampleFr: ai.exampleFr, exampleEs: ai.exampleEs });
};
