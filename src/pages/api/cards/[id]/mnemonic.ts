import type { APIRoute } from "astro";
import { errorResponse, readBody, str } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { done, failed } from "../../../../lib/forms";

export const prerender = false;

/** POST /api/cards/[id]/mnemonic  { mnemonic } — the user's own memory trick (empty removes it). */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const cardId = params.id ?? "";
  const { isJson, data } = await readBody(request);
  const repo = getDeckRepo();
  const card = await repo.getCard(email, cardId);
  if (!card) return failed(isJson, "/app", "Card not found.", 404);
  await repo.setMnemonic(email, cardId, str(data.mnemonic));
  return done(isJson, `/app/decks/${card.deckId}#card-${card.id}`, "mnemonic-saved");
};
