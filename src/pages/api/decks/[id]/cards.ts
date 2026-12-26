import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../../../lib/api";
import { getDeckRepo, type NewCard } from "../../../../lib/decks";
import { getKaikki } from "../../../../lib/kaikki";
import { type Gender, MODE_LANGS, learntLang, otherLang, parseGender } from "../../../../lib/lang";
import { frenchSide, normalizeEntry, phraseRefusal, screenHeadwords } from "../../../../lib/headword";
import { translateMessage } from "../../../../i18n";
import { normalizeCell } from "../../../../lib/tsv";
import { getGroups } from "../../../../lib/groups";
import { mapPool } from "../../../../lib/pool";
import { limitRoute } from "../../../../lib/request-limit";

export const prerender = false;

/** Cards looked up on Wiktionary before the response; the rest are filled in by the deck page's background enricher. */
export const MAX_ENRICH_NOW = 10;
const ENRICH_CONCURRENCY = 3;

interface ItemInput {
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  exampleFr?: string;
  exampleEs?: string;
}

/**
 * POST /api/decks/[id]/cards
 *
 * JSON:  { items: [{ text, answer, sourceGender?, targetGender?, ipa? }], enrich?: boolean }
 * Form:  text, answer, sourceGender, targetGender, ipa  (manual single card)
 *
 * With enrich=true, missing genders and the IPA of the word being learnt are filled from
 * Wiktionary (kaikki.org); lookup failures never block saving the card.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "deck-cards", 60);
  if (limited) return limited;
  const deckId = params.id ?? "";

  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, deckId);
  if (!deck) return errorResponse("Deck not found.", 404);
  if (deck.access === "view") return errorResponse("You can only view this deck.", 403);

  const { isJson, data } = await readBody(request);
  let items: ItemInput[] = [];
  let enrich = false;

  if (isJson) {
    enrich = data.enrich === true;
    const rawItems = Array.isArray(data.items) ? data.items : [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as Record<string, unknown>;
      const text = normalizeCell(str(entry.text)).slice(0, 200);
      const answer = normalizeCell(str(entry.answer)).slice(0, 200);
      if (!text || !answer) continue;
      const sg = parseGender(entry.sourceGender);
      const tg = parseGender(entry.targetGender);
      if (sg === null || tg === null) return errorResponse("Invalid gender value.", 400);
      items.push({
        text,
        answer,
        sourceGender: sg,
        targetGender: tg,
        ipa: normalizeCell(str(entry.ipa)).slice(0, 160),
        exampleFr: normalizeCell(str(entry.exampleFr)).slice(0, 300),
        exampleEs: normalizeCell(str(entry.exampleEs)).slice(0, 300),
      });
    }
  } else {
    const text = normalizeCell(str(data.text)).slice(0, 200);
    const answer = normalizeCell(str(data.answer)).slice(0, 200);
    const sg = parseGender(data.sourceGender);
    const tg = parseGender(data.targetGender);
    if (sg === null || tg === null) {
      return seeOther(`/app/decks/${deckId}?error=${encodeURIComponent("Invalid gender value.")}`);
    }
    if (!text || !answer) {
      return seeOther(
        `/app/decks/${deckId}?error=${encodeURIComponent("Front and answer are required.")}`,
      );
    }
    items.push({
      text,
      answer,
      sourceGender: sg,
      targetGender: tg,
      ipa: normalizeCell(str(data.ipa)).slice(0, 160),
    });
  }

  if (items.length === 0) return errorResponse("Nothing to add.", 400);
  if (items.length > 200) return errorResponse("Too many cards at once (max 200).", 400);

  // One word per card, without its article, with a short answer (the long gloss goes to the note).
  const screened = await screenHeadwords(
    items.map((item) => normalizeEntry(item, deck.mode, { concise: true })),
    deck.mode,
    (french, other) => getKaikki().isFrenchSide(french, other, otherLang(deck.mode), learntLang(deck.mode)),
  );
  items = screened.accepted;
  const refused = screened.refused.map((item) => frenchSide(item, deck.mode));
  if (items.length === 0) {
    const message = translateMessage(phraseRefusal(refused), locals.locale);
    return isJson ? errorResponse(message, 422) : seeOther(`/app/decks/${deckId}?error=${encodeURIComponent(message)}`);
  }

  const warnings = new Set<string>();
  if (enrich) {
    const kaikki = getKaikki();
    const { source, target } = MODE_LANGS[deck.mode];
    const learnt = learntLang(deck.mode);
    // A few lookups at a time, and only for the first cards: a slow upstream must not hold the whole save.
    await mapPool(items.slice(0, MAX_ENRICH_NOW), ENRICH_CONCURRENCY, async (item) => {
      try {
        // The pronunciation on a card is the one of the word being learnt, on whichever side that is.
        if (!item.sourceGender || (source === learnt && !item.ipa)) {
          const info = await kaikki.wordInfo(item.text, source, "", target, item.answer);
          item.sourceGender ||= info.gender;
          if (source === learnt) item.ipa ||= info.ipa;
        }
        if (!item.targetGender || (target === learnt && !item.ipa)) {
          const info = await kaikki.wordInfo(item.answer, target, "", source, item.text);
          item.targetGender ||= info.gender;
          if (target === learnt) item.ipa ||= info.ipa;
        }
      } catch {
        warnings.add(`Wiktionary was unavailable for “${item.answer}” — saved without gender/IPA.`);
      }
    });
  }

  const result = await repo.addCards(email, deckId, items as NewCard[]);
  if (result.added > 0) {
    await getGroups().addDeckActivity(deckId, email, "cards_added", `${result.added}|${deck.name}`);
  }
  if (isJson) {
    if (refused.length > 0) warnings.add(translateMessage(phraseRefusal(refused), locals.locale));
    return json({ added: result.added, skipped: result.skipped, refused, warnings: [...warnings] });
  }
  return seeOther(`/app/decks/${deckId}?added=${result.added}&skipped=${result.skipped}`);
};
