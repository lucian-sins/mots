import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../../lib/api";
import { getDeckRepo } from "../../../lib/decks";
import { isArticleMode, isMode } from "../../../lib/lang";
import { normalizeCell } from "../../../lib/tsv";

export const prerender = false;

/** POST /api/decks  (JSON or form)  { name, mode, articleMode } */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);

  const { isJson, data } = await readBody(request);
  const name = normalizeCell(str(data.name)).slice(0, 80);
  const mode = data.mode;
  const articleMode = data.articleMode ?? data.article_mode ?? "definite";

  if (!name) return errorResponse("Deck name is required.", 400);
  if (!isMode(mode)) return errorResponse("Choose a valid direction.", 400);
  if (!isArticleMode(articleMode)) return errorResponse("Choose a valid article mode.", 400);

  const deck = await getDeckRepo().createDeck(email, { name, mode, articleMode });
  if (isJson) return json({ id: deck.id }, 201);
  return seeOther(`/app/decks/${deck.id}`);
};
