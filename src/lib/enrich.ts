/**
 * Completes a card's word data after it is created:
 *   1. Wiktionary (kaikki): gender, IPA, part of speech, plural, feminine
 *      form, lemma and a native recording of the word being learnt (French, or English).
 *   2. Tatoeba: a short human-written example sentence for the word with this very meaning.
 *   3. AI (optional, free tier): only for what is still missing. Wiktionary
 *      wins whenever both have an answer.
 * Every source is best-effort: a failure never blocks the card.
 */

import { aiAvailable, enrichWithAi, underDailyLimit } from "./ai";
import { type Card, type CardPatch, type Deck, DeckRepo, VERIFY_RETRY_MS, getDeckRepo } from "./decks";
import { PHRASE_POS, SHOWN_VERSION, VERIFY_VERSION, isSingleWord, mainWord, stripLeadingArticle } from "./articles";
import { foldForSearch } from "./fold";
import { acceptedAnswers, openEnd } from "./grading";
import { isBritishRecording } from "./english-sounds";
import { falseFriend } from "./false-friends";
import { conciseAnswer } from "./headword";
import { type Kaikki, RECORDING_MATCH, bareEnglish, bareTerm, getKaikki, normalizeIpa, posHint, recordingScore } from "./kaikki";
import { type Gender, type Lang, type LearntLang, MODE_LANGS, type Mode, flipMode, learntIsSource, learntLang, otherLang } from "./lang";
import { type LinguaLibreHints, type Recording, RETRY_DAYS, findLinguaLibre, saysAnother } from "./lingualibre";

const RETRY_WINDOW_MS = RETRY_DAYS * 86_400_000;
import { mapPool } from "./pool";
import { askNobody, askTatoeba, findExample } from "./tatoeba";

export interface Enricher {
  /**
   * details(word, lang, hint, otherEdition, meaning); verifies(word, candidate, src, tgt) is the back-translation check;
   * forms(word, lang, learnt) tells whether a sentence says the word (comer: como); lookup(word, mode) gives its translations;
   * wordInfo(word, lang, hint, otherEdition, meaning) has the pronunciation of a word in either language.
   */
  kaikki: Pick<Kaikki, "details"> & Partial<Pick<Kaikki, "verifies" | "forms" | "lookup" | "wordInfo">>;
  example: typeof findExample;
  ai: typeof enrichWithAi;
  /** Lingua Libre recordings (Wikimedia Commons). Throws when Commons cannot be reached. */
  lingua?: (word: string, lang: Lang, hints: LinguaLibreHints) => Promise<Recording | null>;
  /** Somebody waits for these cards: what takes long is left for the next time the deck is open. */
  hurry?: boolean;
}

const defaultEnricher = (): Enricher => ({ kaikki: getKaikki(), example: findExample, ai: enrichWithAi, lingua: findLinguaLibre });

type Details = Awaited<ReturnType<Enricher["kaikki"]["details"]>>;

/**
 * A native recording for one word: the Wiktionary one when its file name says the word,
 * else Lingua Libre (trying spelling variants), else a weaker Wiktionary one. Never one that says another word.
 * Of an English word being learnt a British voice is looked for, and one that is said in two ways (close, use) only has
 * the recording its page gives for this one.
 * `unreachable` means Commons could not be asked, so the word must not count as "looked up".
 */
async function lookupRecording(
  word: string,
  lang: Lang,
  enricher: Enricher,
  details: Details | null,
  learnt: LearntLang,
): Promise<{ recording: Recording | null; unreachable: boolean }> {
  const listed = details?.audioUrl && !saysAnother(details.audioUrl, word, lang) ? { url: details.audioUrl, credit: "" } : null;
  const english = lang === "en" && learnt === "en";
  if (listed && (english ? isBritishRecording(listed.url, word) : recordingScore(listed.url, word, lang) >= RECORDING_MATCH)) return { recording: listed, unreachable: false };
  let unreachable = details?.unheard === true;
  if (enricher.lingua && !(english && details?.twoWays)) {
    try {
      const found = await enricher.lingua(word, lang, { lemma: details?.lemma, guessSingular: !!details && !details.pos });
      if (found && !(english && listed && !isBritishRecording(found.url, word))) return { recording: found, unreachable: false };
    } catch {
      unreachable = true;
    }
  }
  return { recording: listed, unreachable };
}

/** Cards checked with these rules were already offered a better translation, if there was one. */
const OFFERED_VERSION = 3;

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
  return async (...word) => (available() && (await allowed()) ? ai(...word) : null);
}

/** The enricher for requests made by `userId`: its AI calls count toward that user's daily limit. */
export const enricherFor = (userId: string): Enricher => {
  const base = defaultEnricher();
  return { ...base, ai: limitAi(base.ai, () => underDailyLimit(userId)) };
};

/**
 * Which side of the card is the word being learnt (`fr`, in the language `learnt`), and which the learner's own language.
 * `es` and `esGenderKey` are that other side, whose language (Spanish or English) is `other`.
 */
export function sides(card: Card, deck: Pick<Deck, "mode">) {
  const french = learntIsSource(deck.mode) ? "text" : "answer";
  return {
    learnt: learntLang(deck.mode),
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
  const ask = async (text: string, lang: Lang, others: string, across: Lang) => {
    const word = singleWord(text);
    if (!word) return null;
    // Which word it is matters in English: to close is said in another way than close.
    const asked = side.learnt === "en" ? enricher.kaikki.details(word, lang, "", across, bareTerm(others)) : enricher.kaikki.details(word, lang, "");
    const details = await asked.catch(() => null);
    const result = await lookupRecording(word, lang, enricher, details, side.learnt);
    unreachable ||= result.unreachable;
    return result.recording;
  };
  if (!card.audioUrl) {
    const found = await ask(side.fr, side.learnt, side.es, side.other);
    if (found) Object.assign(patch, { audioUrl: found.url, audioCredit: found.credit });
  }
  if (!card.audioUrlEs) {
    const found = await ask(side.es, side.other, side.fr, side.learnt);
    if (found) Object.assign(patch, { audioUrlEs: found.url, audioCreditEs: found.credit });
  }
  if (!unreachable) patch.audioCheckedAt = new Date().toISOString();
  return patch;
}

/**
 * The translation the dictionary gives first today, when a card has another one: rester had "quedar", the first word of
 * the page, and "quedarse" is what it means. "" when the card is right, or about another word (ca: ça). With `settled`
 * also when it has another meaning of the word: its owner was asked before, and kept it.
 */
async function betterAnswer(text: string, answer: string, mode: Mode, kaikki: Enricher["kaikki"], settled: boolean): Promise<string> {
  const { target } = MODE_LANGS[mode];
  const found = await kaikki.lookup?.(text, mode);
  if (found?.unsure) throw new Error("some checks could not be made");
  const first = stripLeadingArticle(found?.meanings[0]?.term ?? "", target).word;
  if (!found || !first || found.word.toLowerCase() !== text.toLowerCase()) return "";
  const same = (said: string) => foldForSearch(target === "en" ? bareEnglish(said) : target === "es" ? openEnd(said.toLowerCase()) : said); // to wash: wash; casarse con: casarse
  const known = acceptedAnswers(answer, target).map(same);
  const right = (settled ? found.meanings.map(({ term }) => term) : [first]).some((term) => known.includes(same(term)));
  return right ? "" : first;
}

/**
 * The words of a card as the dictionary writes them, when only their capitals differ: phones and pasted lists start each
 * line with one (Maison = Casa). Null when they stay: names (Pierre = Pedro), and words it does not have.
 */
async function withoutCapitals(text: string, answer: string, mode: Mode, kaikki: Enricher["kaikki"]): Promise<[string, string] | null> {
  const spelled = async (word: string, direction: Mode) => {
    const found = await kaikki.lookup?.(word, direction);
    if (found?.unsure) throw new Error("some checks could not be made");
    return found?.word.toLowerCase() === word.toLowerCase() ? found : null;
  };
  const found = await spelled(text, mode);
  if (!found) return null;
  const given = acceptedAnswers(answer, MODE_LANGS[mode].target);
  const listed = given.map((said) => found.meanings.find(({ term }) => term.toLowerCase() === said.toLowerCase())?.term);
  const words = await Promise.all(given.map(async (said, index) => listed[index] ?? (said === said.toLowerCase() ? said : ((await spelled(said, flipMode(mode)))?.word ?? said))));
  // A translation of one's own is a name when either side is one.
  if (!listed[0] && [found.word, ...words].some((word) => word !== word.toLowerCase())) return null;
  return [found.word, given.reduce((line, said, index) => line.replace(said, () => words[index]!), answer)];
}

export async function buildEnrichment(card: Card, deck: Pick<Deck, "mode">, enricher: Enricher): Promise<CardPatch> {
  const side = sides(card, deck);
  const patch: CardPatch = {};
  // A card checked with older (or no) rules is verified again against the dictionary: its words are
  // cleaned (no article, concise answer) and pos, gender, h aspiré, plural-only and épicène are
  // read afresh instead of trusting what was stored. (Cards without the field count as verified.)
  const verify = (card.verifiedVersion ?? VERIFY_VERSION) < VERIFY_VERSION;
  const frenchKey = learntIsSource(deck.mode) ? "text" : "answer";
  const otherKey = frenchKey === "text" ? "answer" : "text";
  let frText = side.fr;
  let otherText = side.es;
  let articleHint: Gender = "";
  let later = false; // something is left for another time
  if (verify) {
    // The article is only a gender hint for the check below, never part of the stored word.
    const fr = stripLeadingArticle(frText, side.learnt);
    if (fr.stripped) {
      frText = fr.word;
      articleHint = fr.gender;
      patch[frenchKey] = fr.word;
    }
    const other = stripLeadingArticle(otherText, side.other);
    if (other.stripped) {
      otherText = other.word;
      patch[otherKey] = other.word;
    }
    if (`${frText}${otherText}` !== `${frText}${otherText}`.toLowerCase()) {
      try {
        const [text, answer] = frenchKey === "text" ? [frText, otherText] : [otherText, frText];
        const usual = enricher.hurry ? null : await withoutCapitals(text, answer, deck.mode, enricher.kaikki);
        if (usual) {
          [patch.text, patch.answer] = usual;
          [frText, otherText] = frenchKey === "text" ? usual : [usual[1], usual[0]];
        }
        later = enricher.hurry === true;
      } catch {
        later = true;
      }
    }
  }
  // Look up the word itself: "chien (animal)" → "chien".
  const frWord = bareTerm(frText);
  const single = isSingleWord(frWord);
  const frUserGender: Gender = side.frGender || articleHint;
  let reached = false; // the dictionary answered for the word being learnt
  let failed = false; // something needed for the verdict could not be asked
  let unanswered = false; // Tatoeba could not be asked for a sentence

  if (single || (verify && frWord)) {
    try {
      // Without a stored pos, its gender may come from the wrong entry (dans → plural of
      // "dan"): hint only from the other side's gender.
      const hintGender = verify ? frUserGender || (card[side.esGenderKey] as Gender) : card.pos ? side.frGender : (card[side.esGenderKey] as Gender);
      const details = await enricher.kaikki.details(frWord, side.learnt, posHint(hintGender, otherText, side.other), side.other, bareTerm(otherText));
      reached = true;
      if (verify) {
        // The dictionary decides: part of speech, gender of the chosen meaning, article facts.
        patch.pos = single || details.pos ? details.pos : PHRASE_POS;
        patch.hAspire = !!details.hAspire;
        patch.pluralOnly = !!details.pluralOnly;
        patch.epicene = !!details.epicene;
        patch.otherPlural = false;
        patch.otherEpicene = false;
        if (details.pos === "noun") patch[side.frGenderKey] = details.gender;
        else if (patch.pos !== "") {
          // Not a noun (or a phrase): no gender on either side, whatever an old row kept.
          patch[side.frGenderKey] = "";
          if (card[side.esGenderKey]) patch[side.esGenderKey] = "";
        }
      } else {
        if (details.gender) patch[side.frGenderKey] = details.gender;
        if (details.pos) patch.pos = details.pos;
        // A known part of speech other than noun: no gender on either side (clears old wrong ones).
        if (!card.pos && details.pos && details.pos !== "noun") {
          delete patch[side.frGenderKey];
          if (side.frGender) patch[side.frGenderKey] = "";
          if (card[side.esGenderKey]) patch[side.esGenderKey] = "";
        }
      }
      if (details.plural) patch.plural = details.plural;
      if (details.femForm) patch.femForm = details.femForm;
      if (!card.ipa) {
        if (details.ipa) patch.ipa = details.ipa;
      } else if (card.ipa.includes("((h ")) {
        // Older cards have the dictionary's mark of the h in their pronunciation…
        patch.ipa = normalizeIpa(card.ipa.slice(1, -1));
      } else if (verify && side.learnt === "fr" && card.ipa !== details.ipa && /^\[.+\]$/.test(card.ipa)) {
        // …or the pronunciation of the other word: with French on the front the app stored that one (chat = gato: [ˈgat̪o]).
        // French ones have no ˈ. Without it the other word is asked for its own, because what somebody wrote stays.
        if (details.ipa && card.ipa.includes("ˈ")) patch.ipa = details.ipa;
        else if (enricher.hurry) later = true;
        else {
          try {
            const others = await enricher.kaikki.wordInfo?.(otherText, side.other, "", "fr", frWord);
            if (others?.ipa === card.ipa) patch.ipa = details.ipa;
          } catch {
            later = true;
          }
        }
      }
      // A card that already has its recording is not looked up again when only its words are verified.
      const wrongAudio = verify && saysAnother(card.audioUrl, frWord, side.learnt);
      if (wrongAudio) Object.assign(patch, { audioUrl: "", audioCredit: "" });
      if (single && (wrongAudio || !(verify && card.audioUrl))) {
        const french = await lookupRecording(frWord, side.learnt, enricher, details, side.learnt);
        if (french.recording) Object.assign(patch, { audioUrl: french.recording.url, audioCredit: french.recording.credit });
        reached = !french.unreachable || verify;
        if (!french.unreachable) patch.audioCheckedAt = new Date().toISOString();
      }
      if (details.lemma) patch.lemma = details.lemma;
      if (details.lemma) patch.family = details.lemma;
      // The Spanish noun gets its own gender (el tiempo, el agua), from the same part of speech.
      // English nouns have none.
      const esWord = singleWord(otherText);
      const wantsGender = side.other === "es" && details.pos === "noun" && (verify || !card[side.esGenderKey]);
      const wrongAudioEs = verify && esWord !== "" && saysAnother(card.audioUrlEs, esWord, side.other);
      if (wrongAudioEs) Object.assign(patch, { audioUrlEs: "", audioCreditEs: "" });
      const wantsAudioEs = single && (wrongAudioEs || !card.audioUrlEs);
      if (esWord && (wantsGender || wantsAudioEs)) {
        try {
          const es = await enricher.kaikki.details(esWord, side.other, wantsGender ? "noun" : "", side.learnt, frWord);
          if (wantsGender) {
            // Verified against the Spanish entry itself: a noun there, or no gender (and so no article).
            if (verify) {
              patch[side.esGenderKey] = es.pos === "noun" ? es.gender : "";
              patch.otherPlural = !!es.pluralOnly;
              patch.otherEpicene = !!es.epicene;
            } else if (es.gender) patch[side.esGenderKey] = es.gender;
          }
          if (wantsAudioEs) {
            const spanish = await lookupRecording(esWord, side.other, enricher, es, side.learnt);
            if (spanish.recording) Object.assign(patch, { audioUrlEs: spanish.recording.url, audioCreditEs: spanish.recording.credit });
            if (spanish.unreachable) delete patch.audioCheckedAt;
          }
        } catch {
          failed = true;
        }
      }
    } catch {
      // Wiktionary unavailable — try again another time via AI / next run
      failed = true;
    }
  }

  // A note of their own stays, and is not made to look like a warning.
  const warning = side.learnt === "en" && !card.note ? falseFriend(frWord) : "";
  if (warning) Object.assign(patch, { falseFriend: true, note: warning });

  // The sentence goes with the meaning: avocat has one as "abogado" and another one as "aguacate".
  if (frWord && (verify || !card.exampleFr)) {
    const bare = (meaning: string) => (side.other === "en" ? bareEnglish(meaning) : stripLeadingArticle(meaning, side.other).word);
    try {
      const example = await enricher.example(frWord, {
        learnt: side.learnt,
        other: side.other,
        meanings: acceptedAnswers(otherText, side.other).map(bare),
        forms: (word) => enricher.kaikki.forms?.(word, side.other, side.learnt) ?? Promise.resolve([]),
        now: { fr: card.exampleFr, es: card.exampleEs },
      });
      if (example) {
        patch.exampleFr = example.fr;
        patch.exampleEs = example.es;
        unanswered = example.unanswered === true;
      }
    } catch {
      // ignore
    }
  }

  // Cards from before these rules keep their translation, but its owner is told when there is a better one.
  if (verify && card.verifiedVersion > 0 && patch.pos !== PHRASE_POS) {
    if (enricher.hurry) later = true;
    else {
      const [text, answer] = frenchKey === "text" ? [frText, otherText] : [otherText, frText];
      try {
        patch.better = await betterAnswer(text, answer, deck.mode, enricher.kaikki, card.verifiedVersion >= OFFERED_VERSION && !card.better);
      } catch {
        later = true;
      }
    }
  }

  // A long gloss as the answer ("con, en colaboración con, en compañía de…") becomes the short
  // translation, but only when the dictionary confirms the short one leads back to the word.
  if (verify && reached && !failed) {
    const short = conciseAnswer(otherText);
    if (short.gloss) {
      const confirmed = await enricher.kaikki.verifies?.(frWord, short.answer.split(", ")[0]!, side.learnt, side.other).catch(() => false);
      if (confirmed) {
        patch[otherKey] = short.answer;
        if (!card.note && !warning) patch.note = short.gloss.slice(0, 300);
      }
    }
  }

  if (verify) {
    // No AI guess for part of speech or gender: a card the dictionary cannot confirm shows no article.
    const needsExample = !(patch.exampleFr ?? card.exampleFr);
    if (needsExample) await fillFromAi(card, side, patch, enricher, false);
    const complete = !later && (!unanswered || !!patch.exampleFr);
    if (reached && !failed) patch.verifiedVersion = complete ? VERIFY_VERSION : SHOWN_VERSION;
    return patch;
  }

  const needsGender = !(patch[side.frGenderKey] || side.frGender) && (patch.pos ?? card.pos) === "noun";
  const needsExample = !(patch.exampleFr ?? card.exampleFr);
  if (needsGender || needsExample || !(patch.pos || card.pos)) await fillFromAi(card, side, patch, enricher, true);
  return patch;
}

/** The optional AI step. `structural` lets it fill pos and gender (only for cards not under verification). */
async function fillFromAi(
  card: Card,
  side: ReturnType<typeof sides>,
  patch: CardPatch,
  enricher: Enricher,
  structural: boolean,
): Promise<void> {
  const needsExample = !(patch.exampleFr ?? card.exampleFr);
  try {
    const ai = await enricher.ai(side.fr, side.es, side.other, side.learnt);
    if (!ai) return;
    if (structural) {
      if (!patch.pos && !card.pos && ai.pos) patch.pos = ai.pos;
      // Gender is only for nouns: a verb or adjective never gets one.
      if ((patch.pos ?? card.pos) === "noun" && !patch[side.frGenderKey] && !side.frGender && ai.gender) {
        patch[side.frGenderKey] = ai.gender;
      }
      if (!patch.femForm && ai.femForm) patch.femForm = ai.femForm;
      if (!patch.plural && ai.plural) patch.plural = ai.plural;
    }
    if (needsExample && ai.exampleFr && ai.exampleEs) {
      patch.exampleFr = ai.exampleFr;
      patch.exampleEs = ai.exampleEs;
    }
    // (Those of English are a list of ours.)
    if (ai.falseFriend && side.learnt === "fr") {
      patch.falseFriend = true;
      if (ai.note && !patch.note) patch.note = ai.note;
    }
  } catch {
    // AI is optional
  }
}

/** Apply the enrichment of one card, with the rules for cards under verification. */
export async function enrichCard(card: Card, deck: Deck, repo: DeckRepo, enricher: Enricher): Promise<CardPatch> {
  const patch = await buildEnrichment(card, deck, enricher);
  // Only an explicit "" (set for non-nouns) clears a stored gender. A card under verification
  // takes the dictionary's gender and part of speech in place of what was stored.
  const clear = (["sourceGender", "targetGender"] as const).filter((key) => patch[key] === "");
  const verifying = patch.verifiedVersion !== undefined;
  // A sentence the app had chosen for another meaning is replaced, or goes.
  const sentence = card.exampleFr && patch.exampleFr !== undefined ? (["exampleFr", "exampleEs"] as const) : [];
  await repo.applyEnrichment(card.id, patch, ["audioCheckedAt", ...(card.ipa && patch.ipa !== undefined ? (["ipa"] as const) : []), ...clear, ...sentence, ...(verifying ? (["sourceGender", "targetGender", "pos"] as const) : [])]);
  return patch;
}

/**
 * Verify the given cards (the ones a study queue is about to show) within a time budget, so the
 * learner sees verified articles the first time. Cards the user cannot see are ignored; the AI is
 * never asked, and no sentence is searched. Returns the fresh rows of the cards that were handled.
 */
export async function verifyCards(
  repo: DeckRepo,
  userId: string,
  ids: string[],
  enricher: Enricher = { ...defaultEnricher(), ai: async () => null, example: (word, wanted) => findExample(word, wanted, askNobody), hurry: true },
  budgetMs = 3000,
): Promise<Card[]> {
  const started = Date.now();
  const done: Card[] = [];
  const decks = new Map<string, Deck | null>();
  for (const id of ids) {
    if (Date.now() - started > budgetMs) break;
    const card = await repo.getCard(userId, id);
    if (!card || card.verifiedVersion >= VERIFY_VERSION) continue;
    // Just checked, but something is left for the deck page.
    if (card.verifiedVersion >= SHOWN_VERSION && Date.parse(card.enrichedAt) > started - VERIFY_RETRY_MS) continue;
    if (!decks.has(card.deckId)) decks.set(card.deckId, await repo.getDeck(userId, card.deckId));
    const deck = decks.get(card.deckId);
    if (!deck) continue;
    await enrichCard(card, deck, repo, enricher);
    const fresh = await repo.getCard(userId, id);
    if (fresh) done.push(fresh);
  }
  return done;
}

/**
 * The check of an edited card asks the dictionary about its two words, and for a sentence with the new meaning (which
 * most words have at hand). Recordings count as not looked for yet: the background search chooses them, with all its sources.
 */
export const wordsOnly = (
  kaikki: Enricher["kaikki"],
  example: Enricher["example"] = (word, wanted) => findExample(word, wanted, askTatoeba(2000)),
): Enricher => ({
  kaikki: { details: async (...asked) => ({ ...(await kaikki.details(...asked)), audioUrl: "" }), forms: async (...asked) => (await kaikki.forms?.(...asked)) ?? [] },
  example,
  ai: async () => null,
  lingua: async () => {
    throw new Error("later");
  },
});

/**
 * A card whose translation was corrected (`edited`, as updateCard returned it) is checked again at once, so the
 * page comes back with the articles of the new meaning: la livre, la libra → le livre, el libro. Of several
 * translations ("auto, coche") the first one counts. A gender chosen in that edit stays where the dictionary
 * cannot tell. What takes longer than `waitMs` the page finishes the way it does with new cards.
 */
export async function verifyEdited(repo: DeckRepo, userId: string, edited: Card, enricher: Enricher = wordsOnly(getKaikki()), waitMs = 3500): Promise<void> {
  const check = async () => {
    const deck = await repo.getDeck(userId, edited.deckId);
    if (!deck) return;
    const side = learntIsSource(deck.mode) ? "answer" : "text";
    const found = await enrichCard({ ...edited, [side]: mainWord(edited[side], otherLang(deck.mode)) }, deck, repo, enricher);
    const chosen: CardPatch = {};
    if (found.pos === "noun") for (const key of ["sourceGender", "targetGender"] as const) if (edited[key] && !found[key]) chosen[key] = edited[key];
    const unfinished = found.verifiedVersion !== VERIFY_VERSION;
    if (unfinished || Object.keys(chosen).length > 0) await repo.applyEnrichment(edited.id, chosen, [], unfinished ? "" : undefined);
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([check().catch(() => undefined), new Promise((resolve) => (timer = setTimeout(resolve, waitMs)))]);
  clearTimeout(timer);
}

/** Enrich up to `limit` pending cards of a deck. Returns how many are left. */
export async function enrichDeck(
  deck: Deck,
  limit = 4,
  repo: DeckRepo = getDeckRepo(),
  enricher: Enricher = defaultEnricher(),
  verifyOnly = false,
): Promise<{ processed: number; remaining: number }> {
  const { cards } = await repo.cardsToEnrich(deck.id, limit, { verifyOnly });
  await mapPool(cards, 4, (card) => enrichCard(card, deck, repo, enricher));
  const { remaining } = await repo.cardsToEnrich(deck.id, 0, { verifyOnly });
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
    // Only its recordings were looked for: a card whose words wait for their check goes on waiting for it.
    await repo.applyEnrichment(card.id, patch, ["audioCheckedAt"], card.enrichedAt);
  }
  const { remaining } = await repo.cardsToRetryAudio(deck.id, 0, cutoff);
  return { processed: cards.length, remaining, found, checked };
}
