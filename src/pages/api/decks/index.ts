import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../../lib/api";
import { normalizeDeckIdentity } from "../../../lib/deck-colors";
import { RANDOM_COVER, parseCoverChoice } from "../../../lib/deck-covers";
import { getDeckRepo } from "../../../lib/decks";
import { defaultArticles, isArticleMode, isMode } from "../../../lib/lang";
import { normalizeCell } from "../../../lib/tsv";

export const prerender = false;

/**
 * POST /api/decks  (JSON or form)  { name, mode, articleMode, cover?, emoji?, color?, description? }
 * `cover` is a cover key or "random"; when it is missing or blank the server picks one anyway
 * (the user's least-used cover), so every new deck gets an illustrated cover.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);

  const { isJson, data } = await readBody(request);
  const name = normalizeCell(str(data.name)).slice(0, 80);
  const mode = data.mode;

  if (!name) return errorResponse("Deck name is required.", 400);
  if (!isMode(mode)) return errorResponse("Choose a valid direction.", 400);
  const articleMode = data.articleMode ?? data.article_mode ?? defaultArticles(mode);
  if (!isArticleMode(articleMode)) return errorResponse("Choose a valid article mode.", 400);

  const identity = normalizeDeckIdentity({
    emoji: data.emoji,
    color: data.color,
    description: data.description,
  });
  if (identity.error) return errorResponse("Choose a single emoji.", 400);
  const cover = parseCoverChoice(data.cover);
  if (!cover.ok) return errorResponse("Unknown cover.", 400);

  const deck = await getDeckRepo().createDeck(email, {
    name,
    mode,
    articleMode,
    ...identity.value,
    cover: cover.value || RANDOM_COVER,
  });
  if (isJson) return json({ id: deck.id }, 201);
  return seeOther(`/app/decks/${deck.id}`);
};
