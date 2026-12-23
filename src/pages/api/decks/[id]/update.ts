import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../../../lib/api";
import { normalizeDeckIdentity } from "../../../../lib/deck-colors";
import { parseCoverChoice } from "../../../../lib/deck-covers";
import { getDeckRepo, type DeckPatch } from "../../../../lib/decks";
import { flipMode, isArticleMode } from "../../../../lib/lang";
import { normalizeCell } from "../../../../lib/tsv";

export const prerender = false;

function toInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? Math.trunc(value) : Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * POST /api/decks/[id]/update
 *   { name?, mode?, articleMode?, newPerDay?, reviewsPerDay?, typingMode?, cover?, emoji?, color?, description? }
 * `cover` is a cover key or "random" (a least-used one); blank leaves the cover as it is.
 * `mode` can only be the deck's direction or its flip (the languages of a deck never change); owner only.
 * Identity fields (cover, emoji, color, description) only change when present; the owner is the only one they apply to.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const deckId = params.id ?? "";

  const { isJson, data } = await readBody(request);
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, deckId);
  if (!deck) return errorResponse("Deck not found.", 404);

  const patch: DeckPatch = {};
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
  if (data.mode !== undefined && data.mode !== deck.mode) {
    if (deck.access !== "owner") return errorResponse("Only the deck owner can do that.", 403);
    if (data.mode !== flipMode(deck.mode)) return errorResponse("Choose a valid direction.", 400);
    patch.mode = flipMode(deck.mode);
  }
  if (data.newPerDay !== undefined) {
    patch.newPerDay = toInt(data.newPerDay, deck.newPerDay, 0, 9999);
  }
  if (data.reviewsPerDay !== undefined) {
    patch.reviewsPerDay = toInt(data.reviewsPerDay, deck.reviewsPerDay, 0, 9999);
  }
  const identity = normalizeDeckIdentity({
    emoji: data.emoji,
    color: data.color,
    description: data.description,
  });
  if (identity.error) return errorResponse("Choose a single emoji.", 400);
  const cover = parseCoverChoice(data.cover);
  if (!cover.ok) return errorResponse("Unknown cover.", 400);
  Object.assign(patch, identity.value);
  if (cover.value !== "") patch.cover = cover.value;
  if (isJson) {
    if (data.typingMode !== undefined) {
      patch.typingMode =
        data.typingMode === true ||
        data.typingMode === "on" ||
        data.typingMode === "true" ||
        data.typingMode === "1";
    }
  } else {
    // Form checkbox: present ("on") when checked, absent when unchecked.
    patch.typingMode = data.typingMode === "on" || data.typingMode === "true";
  }

  await repo.updateDeck(email, deckId, patch);
  if (isJson) return json({ ok: true });
  return seeOther(`/app/decks/${deckId}?notice=deck-updated`);
};
