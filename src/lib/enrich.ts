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
import { type Kaikki, RECORDING_MATCH, bareTerm, getKaikki, posHint, recordingScore } from "./kaikki";
import { type Gender, type Lang, frenchIsSource, otherLang } from "./lang";
import { type LinguaLibreHints, type Recording, RETRY_DAYS, findLinguaLibre } from "./lingualibre";

const RETRY_WINDOW_MS = RETRY_DAYS * 86_400_000;
import { findExample } from "./tatoeba";

export interface Enricher {
  kaikki: Pick<Kaikki, "details">; // details(word, lang, hint, otherEdition)
  example: typeof findExample;
  ai: typeof enrichWithAi;
  /** Lingua Libre recordings (Wikimedia Commons). Throws when Commons cannot be reached. */
  lingua?: (word: string, lang: Lang, hints: LinguaLibreHints) => Promise<Recording | null>;
}

const defaultEnricher = (): Enricher => ({ kaikki: getKaikki(), example: findExample, ai: enrichWithAi, lingua: findLinguaLibre });

type Details = Awaited<ReturnType<Enricher["kaikki"]["details"]>>;

/**
 * A native recording for one word: the Wiktionary one when its file name says the word,
 * else Lingua Libre (trying spelling variants), else a weaker Wiktionary one.
 * `unreachable` means Commons could not be asked, so the word must not count as "looked up".
 */
async function lookupRecording(
  word: string,
  lang: Lang,
  enricher: Enricher,
  details: Details | null,
): Promise<{ recording: Recording | null; unreachable: boolean }> {
  if (details?.audioUrl && recordingScore(details.audioUrl, word, lang) >= RECORDING_MATCH) {
    return { recording: { url: details.audioUrl, credit: "" }, unreachable: false };
  }
  let unreachable = false;
  if (enricher.lingua) {
    try {
      const found = await enricher.lingua(word, lang, { lemma: details?.lemma, guessSingular: !!details && !details.pos });
      if (found) return { recording: found, unreachable };
    } catch {
      unreachable = true;
    }
  }
  return { recording: details?.audioUrl ? { url: details.audioUrl, credit: "" } : null, unreachable };
}

/** A single word worth a recording lookup ("chien (animal)" → "chien"); "" for phrases. */
function singleWord(text: string): string {
  const word = bareTerm(text);
  return word && !word.includes(" ") ? word : "";
}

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
  return async (fr, es, other) => (available() && (await allowed()) ? ai(fr, es, other) : null);
}

/** The enricher for requests made by `userId`: its AI calls count toward that user's daily limit. */
export const enricherFor = (userId: string): Enricher => {
  const base = defaultEnricher();
  return { ...base, ai: limitAi(base.ai, () => underDailyLimit(userId)) };
};

/**
 * Which side of the card is French, and which the other language. `es` and `esGenderKey`
 * are the other side, whose language (Spanish or English) is `other`.
 */
export function sides(card: Card, deck: Pick<Deck, "mode">) {
  const french = frenchIsSource(deck.mode) ? "text" : "answer";
  return {
    other: otherLang(deck.mode),
    fr: french === "text" ? card.text : card.answer,
    es: french === "text" ? card.answer : card.text,
    frGenderKey: (french === "text" ? "sourceGender" : "targetGender") as "sourceGender" | "targetGender",
    esGenderKey: (french === "text" ? "targetGender" : "sourceGender") as "sourceGender" | "targetGender",
    frGender: (french === "text" ? card.sourceGender : card.targetGender) as Gender,
  };
}

/**
 * Look up the recordings a card still lacks (either side), for the 7-day retry and "Buscar
 * audios que faltan". `audioCheckedAt` is set unless Commons was unreachable.
 */
export async function retryAudio(card: Card, deck: Pick<Deck, "mode">, enricher: Enricher): Promise<CardPatch> {
  const side = sides(card, deck);
  const patch: CardPatch = {};
  let unreachable = false;
  const ask = async (text: string, lang: Lang) => {
    const word = singleWord(text);
    if (!word) return null;
    const details = await enricher.kaikki.details(word, lang, "").catch(() => null);
    const result = await lookupRecording(word, lang, enricher, details);
    unreachable ||= result.unreachable;
    return result.recording;
  };
  if (!card.audioUrl) {
    const found = await ask(side.fr, "fr");
    if (found) Object.assign(patch, { audioUrl: found.url, audioCredit: found.credit });
  }
  if (!card.audioUrlEs) {
    const found = await ask(side.es, side.other);
    if (found) Object.assign(patch, { audioUrlEs: found.url, audioCreditEs: found.credit });
  }
  if (!unreachable) patch.audioCheckedAt = new Date().toISOString();
  return patch;
}

export async function buildEnrichment(card: Card, deck: Pick<Deck, "mode">, enricher: Enricher): Promise<CardPatch> {
  const side = sides(card, deck);
  const patch: CardPatch = {};
  // Look up the word itself: "chien (animal)" → "chien".
  const frWord = bareTerm(side.fr);
  const single = !!frWord && !frWord.includes(" ");

  if (single) {
    try {
      // Without a stored pos, the French gender may come from the wrong entry (dans → plural of
      // "dan"): hint only from the other side's gender.
      const hintGender = card.pos ? side.frGender : (card[side.esGenderKey] as Gender);
      const details = await enricher.kaikki.details(frWord, "fr", posHint(hintGender, side.es, side.other), side.other);
      if (details.gender) patch[side.frGenderKey] = details.gender;
      if (details.pos) patch.pos = details.pos;
      // A known part of speech other than noun: no gender on either side (clears old wrong ones).
      if (!card.pos && details.pos && details.pos !== "noun") {
        delete patch[side.frGenderKey];
        if (side.frGender) patch[side.frGenderKey] = "";
        if (card[side.esGenderKey]) patch[side.esGenderKey] = "";
      }
      if (details.plural) patch.plural = details.plural;
      if (details.femForm) patch.femForm = details.femForm;
      const french = await lookupRecording(frWord, "fr", enricher, details);
      if (french.recording) Object.assign(patch, { audioUrl: french.recording.url, audioCredit: french.recording.credit });
      let looked = !french.unreachable;
      if (details.lemma) patch.lemma = details.lemma;
      if (details.lemma) patch.family = details.lemma;
      // The Spanish noun gets its own gender (el tiempo, el agua), from the same part of speech.
      // English nouns have none.
      const esWord = singleWord(side.es);
      const wantsGender = side.other === "es" && details.pos === "noun" && !card[side.esGenderKey];
      if (esWord && (wantsGender || !card.audioUrlEs)) {
        const es = await enricher.kaikki.details(esWord, side.other, wantsGender ? "noun" : "", "fr");
        if (wantsGender && es.gender) patch[side.esGenderKey] = es.gender;
        if (!card.audioUrlEs) {
          const spanish = await lookupRecording(esWord, side.other, enricher, es);
          if (spanish.recording) Object.assign(patch, { audioUrlEs: spanish.recording.url, audioCreditEs: spanish.recording.credit });
          looked &&= !spanish.unreachable;
        }
      }
      if (looked) patch.audioCheckedAt = new Date().toISOString();
    } catch {
      // Wiktionary unavailable — try again another time via AI / next run
    }
    try {
      const example = await enricher.example(frWord, undefined, side.other);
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
      const ai = await enricher.ai(side.fr, side.es, side.other);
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
    const patch = await buildEnrichment(card, deck, enricher);
    // Only an explicit "" (set for non-nouns) clears a stored gender.
    const clear = (["sourceGender", "targetGender"] as const).filter((key) => patch[key] === "");
    await repo.applyEnrichment(card.id, patch, ["audioCheckedAt", ...clear]);
  }
  const { remaining } = await repo.cardsToEnrich(deck.id, 0);
  return { processed: cards.length, remaining };
}

/**
 * Look up missing recordings for up to `limit` cards of a deck that were not checked since
 * `before` (default: the 7-day window). Returns how many cards are left to check.
 */
export async function retryDeckAudio(
  deck: Deck,
  limit = 2,
  before?: string,
  repo: DeckRepo = getDeckRepo(),
  enricher: Enricher = defaultEnricher(),
): Promise<{ processed: number; remaining: number; found: number; checked: number }> {
  const cutoff = before ?? new Date(Date.now() - RETRY_WINDOW_MS).toISOString();
  const { cards } = await repo.cardsToRetryAudio(deck.id, limit, cutoff);
  let found = 0;
  let checked = 0;
  for (const card of cards) {
    const patch = await retryAudio(card, deck, enricher);
    if (patch.audioUrl || patch.audioUrlEs) found++;
    if (patch.audioCheckedAt) checked++;
    await repo.applyEnrichment(card.id, patch, ["audioCheckedAt"]);
  }
  const { remaining } = await repo.cardsToRetryAudio(deck.id, 0, cutoff);
  return { processed: cards.length, remaining, found, checked };
}
