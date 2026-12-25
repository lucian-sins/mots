import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther } from "../../../../lib/api";
import { getDeckRepo, refusedChange } from "../../../../lib/decks";

export const prerender = false;

/** POST /api/cards/[id]/delete */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const cardId = params.id ?? "";

  const { isJson } = await readBody(request);
  const repo = getDeckRepo();
  if (!(await repo.getCard(email, cardId))) return errorResponse("Card not found.", 404);
  const card = await repo.deleteCard(email, cardId);
  if (!card) return errorResponse(refusedChange(await repo.cardAccess(email, cardId)), 403);

  if (isJson) return json({ ok: true });
  return seeOther(`/app/decks/${card.deckId}?notice=card-deleted`);
};
