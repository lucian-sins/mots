import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../lib/api";
import { getStudy } from "../../../lib/study";

export const prerender = false;

/** GET /api/study/queue?deck=<id>  -> { cards: StudyCard[], deck: { id, name } | null } */
export const GET: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);

  const url = new URL(request.url);
  const deckId = url.searchParams.get("deck") || null;
  const { cards, deck } = await getStudy().buildQueue(email, deckId);
  if (deckId && !deck) return errorResponse("Deck not found.", 404);
  return json({ cards, deck: deck ? { id: deck.id, name: deck.name } : null });
};
