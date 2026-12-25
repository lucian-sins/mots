import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { getDeckRepo, mayEdit } from "../../../../lib/decks";
import { retryDeckAudio } from "../../../../lib/enrich";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/**
 * POST /api/decks/[id]/audio → { processed, remaining, found, checked }
 * Looks up native recordings for a couple of cards that still lack one (Wiktionary, then
 * Lingua Libre on Wikimedia Commons). Without a body only cards not checked for 7 days are
 * taken (the quiet background run). `{ "before": "<ISO time>" }` is "Buscar audios que faltan":
 * every card not checked since that moment; the page sends its own click time and repeats the
 * call until `remaining` is 0.
 */
export const POST: APIRoute = async ({ locals, params, request }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "deck-audio", 60);
  if (limited) return limited;
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, params.id ?? "");
  if (!deck) return errorResponse("Deck not found.", 404);
  if (!mayEdit(deck.access)) return errorResponse("You can only view this deck.", 403);
  let before: string | undefined;
  // Capped body read; no body (or not JSON) means the 7-day window.
  const { data } = await readBody(request, 4_000);
  const time = typeof data.before === "string" ? Date.parse(data.before) : NaN;
  if (!Number.isNaN(time)) before = new Date(Math.min(time, Date.now())).toISOString();
  return json(await retryDeckAudio(deck, 2, before, repo));
};
