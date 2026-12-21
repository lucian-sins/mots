import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../../../lib/api";
import { editFailureUrl } from "../../../../lib/card-edit";
import { getDeckRepo, type CardPatch } from "../../../../lib/decks";
import { parseGender } from "../../../../lib/lang";
import { normalizeCell } from "../../../../lib/tsv";

export const prerender = false;

/** POST /api/cards/[id]/update  { text?, answer?, sourceGender?, targetGender?, ipa? } */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const cardId = params.id ?? "";

  const repo = getDeckRepo();
  const card = await repo.getCard(email, cardId);
  if (!card) return errorResponse("Card not found.", 404);

  const { isJson, data } = await readBody(request);
  const patch: CardPatch = {};
  // JSON callers get the error object; form posts go back to the deck page with the error and their typed values.
  const fail = (message: string, status: number) =>
    isJson ? errorResponse(message, status) : seeOther(editFailureUrl(card.deckId, cardId, message, data));

  if (data.text !== undefined) {
    const text = normalizeCell(str(data.text)).slice(0, 200);
    if (!text) return fail("Text cannot be empty.", 400);
    patch.text = text;
  }
  if (data.answer !== undefined) {
    const answer = normalizeCell(str(data.answer)).slice(0, 200);
    if (!answer) return fail("Answer cannot be empty.", 400);
    patch.answer = answer;
  }
  if (data.sourceGender !== undefined) {
    const sg = parseGender(data.sourceGender);
    if (sg === null) return fail("Invalid gender value.", 400);
    patch.sourceGender = sg;
  }
  if (data.targetGender !== undefined) {
    const tg = parseGender(data.targetGender);
    if (tg === null) return fail("Invalid gender value.", 400);
    patch.targetGender = tg;
  }
  for (const key of ["exampleFr", "exampleEs", "note", "plural", "femForm"] as const) {
    if (data[key] !== undefined) patch[key] = normalizeCell(str(data[key])).slice(0, 300);
  }
  if (!isJson) patch.falseFriend = data.falseFriend === "on";
  else if (data.falseFriend !== undefined) patch.falseFriend = data.falseFriend === true;
  if (data.ipa !== undefined) {
    patch.ipa = normalizeCell(str(data.ipa)).slice(0, 160);
  }

  const updated = await repo.updateCard(email, cardId, patch);
  if (!updated) return fail("You can only view this deck.", 403);
  if (isJson) return json({ ok: true });
  return seeOther(`/app/decks/${card.deckId}?notice=card-updated`);
};
