import type { APIRoute } from "astro";
import { aiAvailable, underDailyLimit } from "../../lib/ai";
import { errorResponse, readBody } from "../../lib/api";
import { done, failed } from "../../lib/forms";
import { getReadings, isReadingFocus, isReadingLevel } from "../../lib/readings";
import { readingsHref } from "../../lib/reading-ui";

export const prerender = false;

/**
 * POST /api/readings  { deckId, focus?, level? }  (form or JSON) → generates a mini reading from one
 * deck the learner studies (AI, per-user daily limit). A missing or inaccessible deck answers 404;
 * an unknown `focus` or `level` falls back to the default (mix / A2) instead of failing.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  if (!aiAvailable()) return failed(isJson, "/app/read", "AI is not configured.", 503);
  const deckId = typeof data.deckId === "string" ? data.deckId.trim() : "";
  if (!deckId) return failed(isJson, "/app/read", "Deck not found.", 404);
  const focus = isReadingFocus(data.focus) ? data.focus : "mix";
  const level = isReadingLevel(data.level) ? data.level : "A2";
  // Created from a deck page: errors go back to that deck, the new reading opens with a way back to it.
  const deckPage = `/app/decks/${encodeURIComponent(deckId)}`;
  if (!(await underDailyLimit(email))) return failed(isJson, deckPage, "Daily AI limit reached. Try again tomorrow.", 429);
  const result = await getReadings().create(email, { deckId, focus, level });
  if (result === "no-deck") return failed(isJson, "/app/read", "Deck not found.", 404);
  if (result === "no-words") return failed(isJson, deckPage, "Study a few words of this deck first.", 400);
  if (!result) return failed(isJson, deckPage, "The AI did not answer. Try again later.", 502);
  return done(isJson, readingsHref(deckId), "reading-created", { id: result.id });
};
