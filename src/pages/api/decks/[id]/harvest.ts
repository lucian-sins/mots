import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { type NewCard, getDeckRepo } from "../../../../lib/decks";
import { getGroups } from "../../../../lib/groups";
import { getKaikki } from "../../../../lib/kaikki";
import { MODE_LANGS, otherLang } from "../../../../lib/lang";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

const MAX_WORDS = 15;

/**
 * POST /api/decks/[id]/harvest  { words: string[] }  (words in the deck's source language)
 * Adds one card per word with its first Wiktionary meaning. Words without a
 * meaning are returned in `missing` so the user can add them by hand.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "harvest", 20);
  if (limited) return limited;
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, params.id ?? "");
  if (!deck) return errorResponse("Deck not found.", 404);
  if (deck.access === "view") return errorResponse("You can only view this deck.", 403);
  const { data } = await readBody(request);
  const words = (Array.isArray(data.words) ? data.words : [])
    .filter((w): w is string => typeof w === "string")
    .map((w) => w.trim().slice(0, 60))
    .filter(Boolean)
    .slice(0, MAX_WORDS);
  if (words.length === 0) return errorResponse("Nothing to add.", 400);

  const frenchIsSource = MODE_LANGS[deck.mode].source === "fr";
  const englishDeck = otherLang(deck.mode) === "en";
  const kaikki = getKaikki();
  const items: NewCard[] = [];
  const missing: string[] = [];
  for (const word of words) {
    try {
      const mode = englishDeck ? deck.mode : otherLang(deck.mode) === "en" ? "fren" : "fres";
      const [meaning] = await kaikki.meanings(word, mode);
      if (!meaning) {
        missing.push(word);
        continue;
      }
      // French↔English harvests the deck's source language (English→French or French→English);
      // Spanish↔French keeps its French-text harvest in both directions.
      items.push(englishDeck || frenchIsSource ? { text: word, answer: meaning.term } : { text: meaning.term, answer: word });
    } catch {
      missing.push(word);
    }
  }
  const result = await repo.addCards(email, deck.id, items);
  if (result.added > 0) {
    await getGroups().addDeckActivity(deck.id, email, "cards_added", `${result.added}|${deck.name}`);
  }
  return json({ added: result.added, skipped: result.skipped, missing });
};
