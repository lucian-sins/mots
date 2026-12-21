/**
 * Completes a card's word data after it is created:
 *   1. Wiktionary (kaikki): gender, IPA, part of speech, plural, feminine
 *      form, lemma and a native recording of the French word.
 *   2. Tatoeba: a short human-written example sentence with translation.
 *   3. AI (optional, free tier): only for what is still missing. Wiktionary
 *      wins whenever both have an answer.
 * Every source is best-effort: a failure never blocks the card.
 */

import { aiAvailable, enrichWithAi, underDailyLimit } from "./ai";
import { type Card, type CardPatch, type Deck, DeckRepo, getDeckRepo } from "./decks";
import { type Kaikki, bareTerm, getKaikki, posHint } from "./kaikki";
import { type Gender, MODE_LANGS } from "./lang";
import { findExample } from "./tatoeba";

export interface Enricher {
  kaikki: Pick<Kaikki, "details">;
  example: typeof findExample;
  ai: typeof enrichWithAi;
}

const defaultEnricher = (): Enricher => ({ kaikki: getKaikki(), example: findExample, ai: enrichWithAi });

/**
 * The AI step only runs while `allowed()` says yes (one call counted per word), so
 * enrichment shares the per-user daily AI limit with "another sentence" and readings.
 * Without AI keys nothing is counted. When the limit is reached the word still gets
 * its Wiktionary and Tatoeba data.
 */
export function limitAi(
  ai: Enricher["ai"],
  allowed: () => Promise<boolean>,
  available: () => boolean = aiAvailable,
): Enricher["ai"] {
  return async (fr, es) => (available() && (await allowed()) ? ai(fr, es) : null);
}

/** The enricher for requests made by `userId`: its AI calls count toward that user's daily limit. */
export const enricherFor = (userId: string): Enricher => {
  const base = defaultEnricher();
  return { ...base, ai: limitAi(base.ai, () => underDailyLimit(userId)) };
};

/** Which side of the card is French, and which Spanish. */
export function sides(card: Card, deck: Pick<Deck, "mode">) {
  const french = MODE_LANGS[deck.mode].source === "fr" ? "text" : "answer";
  return {
    fr: french === "text" ? card.text : card.answer,
    es: french === "text" ? card.answer : card.text,
    frGenderKey: (french === "text" ? "sourceGender" : "targetGender") as "sourceGender" | "targetGender",
    esGenderKey: (french === "text" ? "targetGender" : "sourceGender") as "sourceGender" | "targetGender",
    frGender: (french === "text" ? card.sourceGender : card.targetGender) as Gender,
  };
}

export async function buildEnrichment(card: Card, deck: Pick<Deck, "mode">, enricher: Enricher): Promise<CardPatch> {
  const side = sides(card, deck);
  const patch: CardPatch = {};
  // Look up the word itself: "chien (animal)" → "chien".
  const frWord = bareTerm(side.fr);
  const single = !!frWord && !frWord.includes(" ");

  if (single) {
    try {
      const details = await enricher.kaikki.details(frWord, "fr", posHint(side.frGender, side.es));
      if (details.gender) patch[side.frGenderKey] = details.gender;
      if (details.pos) patch.pos = details.pos;
      if (details.plural) patch.plural = details.plural;
      if (details.femForm) patch.femForm = details.femForm;
      if (details.audioUrl) patch.audioUrl = details.audioUrl;
      if (details.lemma) patch.lemma = details.lemma;
      if (details.lemma) patch.family = details.lemma;
      // The Spanish noun gets its own gender (el tiempo, el agua), from the same part of speech.
      const esWord = bareTerm(side.es);
      if (details.pos === "noun" && !card[side.esGenderKey] && esWord && !esWord.includes(" ")) {
        const es = await enricher.kaikki.details(esWord, "es", "noun");
        if (es.gender) patch[side.esGenderKey] = es.gender;
      }
    } catch {
      // Wiktionary unavailable — try again another time via AI / next run
    }
    try {
      const example = await enricher.example(frWord);
      if (example) {
        patch.exampleFr = example.fr;
        patch.exampleEs = example.es;
      }
    } catch {
      // ignore
    }
  }

  const needsGender = !(patch[side.frGenderKey] || side.frGender) && (patch.pos ?? card.pos) === "noun";
  const needsExample = !(patch.exampleFr || card.exampleFr);
  if (needsGender || needsExample || !(patch.pos || card.pos)) {
    try {
      const ai = await enricher.ai(side.fr, side.es);
      if (ai) {
        if (!patch.pos && !card.pos && ai.pos) patch.pos = ai.pos;
        // Gender is only for nouns: a verb or adjective never gets one.
        if ((patch.pos ?? card.pos) === "noun" && !patch[side.frGenderKey] && !side.frGender && ai.gender) {
          patch[side.frGenderKey] = ai.gender;
        }
        if (!patch.femForm && ai.femForm) patch.femForm = ai.femForm;
        if (!patch.plural && ai.plural) patch.plural = ai.plural;
        if (needsExample && ai.exampleFr && ai.exampleEs) {
          patch.exampleFr = ai.exampleFr;
          patch.exampleEs = ai.exampleEs;
        }
        if (ai.falseFriend) {
          patch.falseFriend = true;
          if (ai.note) patch.note = ai.note;
        }
      }
    } catch {
      // AI is optional
    }
  }
  return patch;
}

/** Enrich up to `limit` pending cards of a deck. Returns how many are left. */
export async function enrichDeck(
  deck: Deck,
  limit = 4,
  repo: DeckRepo = getDeckRepo(),
  enricher: Enricher = defaultEnricher(),
): Promise<{ processed: number; remaining: number }> {
  const { cards } = await repo.cardsToEnrich(deck.id, limit);
  for (const card of cards) {
    await repo.applyEnrichment(card.id, await buildEnrichment(card, deck, enricher));
  }
  const { remaining } = await repo.cardsToEnrich(deck.id, 0);
  return { processed: cards.length, remaining };
}
