import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { type NewCard, getDeckRepo } from "../../../../lib/decks";
import { getGroups } from "../../../../lib/groups";
import { getKaikki } from "../../../../lib/kaikki";
import { normalizeEntry, screenHeadwords } from "../../../../lib/headword";
import { learntIsSource, learntLang, modeOf, otherLang } from "../../../../lib/lang";
import { mapPool } from "../../../../lib/pool";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

const MAX_WORDS = 15;

/**
 * POST /api/decks/[id]/harvest  { words: string[] }  (words in the language of harvestLang)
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

  const frenchIsSource = learntIsSource(deck.mode);
  const englishDeck = otherLang(deck.mode) === "en";
  const kaikki = getKaikki();
  const items: NewCard[] = [];
  const missing: string[] = [];
  // Three words at a time; results are collected in the order the words came in.
  const found = await mapPool(words, 3, async (word): Promise<NewCard | null> => {
    try {
      const mode = englishDeck ? deck.mode : modeOf(learntLang(deck.mode), "es");
      let entry = await kaikki.lookup(word, mode);
      // "mangeait" in a text is the verb manger, and that is what its card is about.
      if (entry.meanings.length === 0 && entry.suggestions?.length === 1) entry = await kaikki.lookup(entry.suggestions[0]!, mode);
      const meaning = entry.meanings[0];
      if (!meaning) return null;
      // French↔English harvests the deck's source language (English→French or French→English);
      // Decks with Spanish take texts in the language being learnt, in both directions.
      return englishDeck || frenchIsSource ? { text: entry.word, answer: meaning.term } : { text: meaning.term, answer: entry.word };
    } catch {
      return null;
    }
  });
  found.forEach((item, i) => {
    if (item) items.push(item);
    else missing.push(words[i]);
  });
  // Same rules as every other way in: no article, a short answer, single words (or dictionary headwords).
  const screened = await screenHeadwords(
    items.map((item) => normalizeEntry(item, deck.mode, { concise: true })),
    deck.mode,
    (french, other) => kaikki.isFrenchSide(french, other, otherLang(deck.mode), learntLang(deck.mode)),
  );
  const result = await repo.addCards(email, deck.id, screened.accepted);
  if (result.added > 0) {
    await getGroups().addDeckActivity(deck.id, email, "cards_added", `${result.added}|${deck.name}`);
  }
  return json({ added: result.added, skipped: result.skipped, missing });
};
