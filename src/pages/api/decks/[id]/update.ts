import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { isArticleMode } from "../../../../lib/lang";
import { normalizeCell } from "../../../../lib/tsv";

export const prerender = false;

/** POST /api/decks/[id]/update  { name?, articleMode? } */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const deckId = params.id ?? "";

  const { isJson, data } = await readBody(request);
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, deckId);
  if (!deck) return errorResponse("Deck not found.", 404);

  const patch: { name?: string; articleMode?: "none" | "definite" | "indefinite" } = {};
  if (data.name !== undefined) {
    const name = normalizeCell(str(data.name)).slice(0, 80);
    if (!name) return errorResponse("Deck name is required.", 400);
    patch.name = name;
  }
  const articleMode = data.articleMode ?? data.article_mode;
  if (articleMode !== undefined) {
    if (!isArticleMode(articleMode)) return errorResponse("Choose a valid article mode.", 400);
    patch.articleMode = articleMode;
  }

  await repo.updateDeck(email, deckId, patch);
  if (isJson) return json({ ok: true });
  return seeOther(`/app/decks/${deckId}?notice=deck-updated`);
};
