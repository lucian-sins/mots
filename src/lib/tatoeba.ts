/**
 * Example sentences from Tatoeba (human-written, CC BY 2.0 FR) for a word with the meaning on its card: avocat has one
 * sentence as "abogado" and another one as "aguacate". The `fr` field holds the one in the language being learnt (French,
 * Portuguese, or English for people who speak Spanish), and `es` the one in their own.
 *   1. Everyday words have a sentence that was chosen beforehand (src/data/examples-es.ts and examples-en.ts for French,
 *      examples-english.ts for English, examples-pt-es.ts and examples-pt-en.ts for Portuguese).
 *   2. For the others Tatoeba is asked for short sentences with the word; they are cached for 30 days.
 * A sentence whose translation does not say what is on the card is no example of it: rather none than a wrong one.
 * The data stays on the server, so no client component may import this file.
 */

import readyEn from "../data/examples-en";
import readyEnglish from "../data/examples-english";
import readyEs from "../data/examples-es";
import readyPtEn from "../data/examples-pt-en";
import readyPtEs from "../data/examples-pt-es";
import { cacheGet, cacheSet } from "./cache";
import { foldForSearch } from "./fold";
import { openEnd } from "./grading";
import type { Lang, LearntLang } from "./lang";
import { brazilian } from "./portuguese";
import { singleFlight } from "./single-flight";

export interface Example {
  fr: string;
  es: string;
  source: "tatoeba" | "ai";
  url?: string;
  /** Tatoeba gave no answer, which is not the same as no sentence: worth asking again another time. */
  unanswered?: boolean;
}

/** Tatoeba language codes. */
const TATOEBA_ISO: Record<Lang, string> = { fr: "fra", es: "spa", en: "eng", pt: "por" };
export type OtherLang = "es" | "en";

/** What the card is about, so the sentence is too. */
export interface Wanted {
  /** The language of the word: French, unless it says English. */
  learnt?: LearntLang;
  other: OtherLang;
  /** The translations on the card, the main one first. */
  meanings: readonly string[];
  /** All forms of one word of the other language: comer → como, comiendo… */
  forms?: (word: string) => Promise<readonly string[]>;
  /** The sentence the card has. It stays, unless the app chose it and there is a better one for the meaning. */
  now?: { fr: string; es: string };
}

/** The documented address of the search; the one before it only redirects by now. */
const API = "https://api.tatoeba.org/v1/sentences";
const TTL = 30 * 86_400;

type Fetcher = (url: string) => Promise<unknown>;

/** Tatoeba answers a visitor about every three seconds, so the questions go one after another. */
let line: Promise<unknown> = Promise.resolve();
const LONGEST_LINE_MS = 12_000;

/** Asks Tatoeba, for at most this long. It throws when there is no answer. */
export const askTatoeba =
  (limitMs = 8000): Fetcher =>
  (url) => {
    const since = Date.now();
    const answer = line.then(async () => {
      if (Date.now() - since > LONGEST_LINE_MS) throw new Error("Tatoeba: too many questions at once");
      const response = await fetch(url, {
        headers: { "User-Agent": "Mots vocabulary app (https://github.com/lucian-sins/mots)" },
        signal: AbortSignal.timeout(limitMs),
      });
      if (!response.ok) throw new Error(`Tatoeba: ${response.status}`);
      return response.json() as Promise<unknown>;
    });
    line = answer.catch(() => undefined);
    return answer;
  };

/** For requests that somebody waits for: only the sentences that are at hand. */
export const askNobody: Fetcher = async () => {
  throw new Error("Tatoeba: not now");
};

export function normalizeForMatch(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[’]/g, "'").trim();
}

const tokens = (text: string) =>
  normalizeForMatch(text)
    .split(/[^\p{L}'-]+/u)
    .filter(Boolean);

/** Does `sentence` contain `word` as a whole word (in French also after an elided article)? */
export function containsWord(sentence: string, word: string, learnt: LearntLang = "fr"): boolean {
  const target = normalizeForMatch(word);
  return target !== "" && tokens(sentence).some((token) => token === target || (learnt === "fr" && token.replace(/^[a-z]+'/, "") === target));
}

// -- sentences chosen beforehand ------------------------------------------

interface Ready extends Example {
  /** The translation this sentence is an example of. */
  meaning: string;
}

const READY: Record<LearntLang, Partial<Record<OtherLang, string>>> = { fr: { es: readyEs, en: readyEn }, en: { es: readyEnglish }, pt: { es: readyPtEs, en: readyPtEn } };
const books = new Map<string, Map<string, Ready[]>>();

/** The sentences chosen beforehand for a word, one for each meaning. */
export function readyExamples(frenchWord: string, other: OtherLang, learnt: LearntLang = "fr"): readonly Ready[] {
  let book = books.get(`${learnt}:${other}`);
  if (!book) {
    book = new Map();
    for (const line of (READY[learnt][other] ?? "").trim().split("\n").filter(Boolean)) {
      const [key, id, fr, es] = line.split("|") as [string, string, string, string];
      const [word, meaning] = key.split("=") as [string, string];
      // Without a number it was written for Mots: there is no page of Tatoeba to name.
      const ready: Ready = { meaning: normalizeForMatch(meaning), fr, es, source: "tatoeba", ...(id && { url: pageOf(id) }) };
      const known = book.get(word);
      if (known) known.push(ready);
      else book.set(word, [ready]);
    }
    books.set(`${learnt}:${other}`, book);
  }
  return book.get(normalizeForMatch(frenchWord)) ?? [];
}

const pageOf = (id: string | number) => `https://tatoeba.org/sentences/show/${id}`;

// -- the search -----------------------------------------------------------

/** A sentence with the word that can be an example, and its translations, the direct ones first. */
export interface Candidate {
  id: number;
  fr: string;
  to: string[];
}

const MOST_WORDS = 12;
const MOST_TRANSLATIONS = 4;
/** Sex, violence, drugs and insults are nothing for a class. */
const UNSUITABLE =
  /(?<!\p{L})(?:sex|porn|viol(?:er|ée?s?|s?|ar|ad[ao]s?)(?!\p{L})|rap(?:e|ed|ist)(?!\p{L})|suicid|nazi|hitler|p[ée]nis|vagin|(?:nue?s?|nude|naked)(?!\p{L})|desnud|bais(?:er|é|ée)(?!\p{L})|fuck|foll(?:ar|ad)|jod(?:er|id)|coño|coj[oó]n|merd|mierd|shit|put(?:es?|ain|[ao]s?)(?!\p{L})|whore|bitch|salop|salaud|conn(?:e|es|ard|asse)|encul|culo?s?(?!\p{L})|ass(?:hole)?(?!\p{L})|chier|cag(?:ar|ad)|piss|couill|polla|dick(?!\p{L})|cock(?!\p{L})|drog|drug|coca[iï]n|h[ée]ro[iïí]n[ea]?(?!\p{L})|mari[jh]uana|cannabis|tu(?:er|ée?s?|ait)(?!\p{L})|kill|mat(?:ar|ad|ó|é|aron)|assassin|asesin|murder|meurtr|tortur|cad[aá]v|corpse|pendu|esclav|slave|terroris|avort|abort|ivres?(?!\p{L})|soûl|saoul|borrach|drunk|bomb[aes]?s?(?!\p{L})|gueule|n[èe]gre|nigger|idiot|imb[ée]cil|stupid|est[úu]pid)/iu;

/** …the same in Portuguese, and what only people in Portugal say or write: autocarro, está a chover, económico. */
const UNSUITABLE_IN_BRAZIL =
  /(?<!\p{L})(?:estupr|fod[aeiu]|porra|caralho|buceta|bunda|nu[as]?s?(?!\p{L})|pelad[oa]|mat(?:ou|aram|ado|ei)(?!\p{L})|mort[oa]s?(?!\p{L})|bêbad|maconha|burr[oa]s?(?!\p{L})|autocarro|comboio|telemóve|casas? de banho|raparig|pequenos?[- ]almoço|frigorífic|talhos?(?!\p{L})|ecrãs?(?!\p{L})|portage|[ck]onnosco|convosco|toda a gente|chávena|peúga|miúd[oa]|gaj[oa]s?(?!\p{L})|(?:est(?:ou|ás?|amos|ão|avam?|ive|eve)|continuam?|and[ao]m?) a (?!favor|par(?!\p{L}))\p{L}+[aeio]r(?!\p{L}))/iu;
const fitsBrazil = (text: string) => !UNSUITABLE_IN_BRAZIL.test(text) && brazilian(text.toLowerCase()) === text.toLowerCase();
/** Most Brazilians say você. */
const SAYS_TU = /(?<!\p{L})(?:tu|ti|contigo|teus?|tuas?|estás|tens|vais|podes|queres|sabes|vós|voss[oa]s?)(?!\p{L})/iu;

/** One complete sentence of a few words, without figures, quotes or brackets. */
const isPlain = (text: string) =>
  /^[\p{Lu}¿¡]/u.test(text) && /[.!?]$/.test(text) && !/[.!?…]\s*[\p{L}¿¡]|[«»"“”()[\]\d;:–—*_%€$/…]/u.test(text) && !UNSUITABLE.test(text);

/** Contractions of spoken French that nobody should learn to write: t'as, y a, j'suis. (But "tu t'es trompé" and "t'es-tu trompé ?" are right.) */
const CONTRACTED =
  /(?<![\p{L}'])(?:(?<!(?:je|tu|ne|il|elle|on|ils|elles|qui|nous|vous) )t'(?:as|es|avais|étais|auras|aurais)|j'(?:suis|sais|vais|peux)|z'|ouais|(?<!il )y'?a)(?![\p{L}-])/iu;
/** These need a "ne" with "pas", which spoken French leaves out: c'est pas possible. */
const NEEDS_NE = /(?<!\p{L})(?:est|était|ai|as|a|suis|es|sais|sait|peux|peut|veux|veut|vais|vas|va|faut|pense|crois|aime|connais|dois|avons|avez|sommes|êtes|sont|ont) (?:pas|rien)(?!\p{L})/iu;

/** French has a space before ? and !, which many leave out. */
const punctuated = (text: string) => text.replace(/(?<=[^\s¿¡?!])[ \u202f]?(?=[?!])/g, "\u00a0");

function isSpokenFrench(sentence: string): boolean {
  const text = normalizeForMatch(sentence);
  return CONTRACTED.test(text) || (NEEDS_NE.test(text) && !/(?<!\p{L})(?:ne |n')/iu.test(text));
}

/** The usable sentences in an answer of Tatoeba. */
export function candidatesIn(data: unknown, word: string, iso: string, learnt: LearntLang = "fr"): Candidate[] {
  const rows = (data as { data?: unknown[] } | null)?.data;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const { id, text, translations } = row as { id?: number; text?: string; translations?: { text?: string; lang?: string; is_direct?: boolean }[] };
    if (typeof id !== "number" || typeof text !== "string" || !containsWord(text, word, learnt)) return [];
    if (!isPlain(text) || tokens(text).length < 3 || tokens(text).length > MOST_WORDS || (learnt === "pt" && !fitsBrazil(text))) return [];
    const usable = (Array.isArray(translations) ? translations : []).filter((one) => one?.lang === iso && typeof one.text === "string" && isPlain(one.text));
    const to = [...usable.filter((one) => one.is_direct), ...usable.filter((one) => !one.is_direct)].map((one) => one.text!);
    return to.length > 0 ? [{ id, fr: learnt === "fr" ? punctuated(text) : text, to: [...new Set(to)].slice(0, MOST_TRANSLATIONS) }] : [];
  });
}

const flights = new Map<string, Promise<Candidate[]>>();
const keyOf = (word: string, other: OtherLang, learnt: LearntLang) => `tatoeba2:${learnt === "fr" ? "" : `${TATOEBA_ISO[learnt]}-`}${TATOEBA_ISO[other]}:${word}`;

async function candidatesFor(word: string, other: OtherLang, learnt: LearntLang, fetcher: Fetcher): Promise<Candidate[]> {
  const key = keyOf(word, other, learnt);
  const cached = await cacheGet<Candidate[]>(key);
  if (cached) return cached;
  return singleFlight(flights, key, async () => {
    const iso = TATOEBA_ISO[other];
    const params = new URLSearchParams({
      lang: TATOEBA_ISO[learnt],
      q: `=${word}`,
      word_count: `3-${MOST_WORDS}`,
      is_unapproved: "no",
      // Everybody writes English there, and some people Portuguese.
      ...(learnt === "fr" ? {} : { is_native: "yes" }),
      "trans:lang": iso,
      "trans:is_unapproved": "no",
      sort: "relevance",
      limit: "50",
    });
    const candidates = candidatesIn(await fetcher(`${API}?${params}`), word, iso, learnt);
    await cacheSet(key, candidates, TTL);
    return candidates;
  });
}

// -- which one is about the meaning ---------------------------------------

/** A translation as its words, each with all its forms: "look for" → look, looks, looking, looked + for. */
type Sayings = { word: string; forms: Set<string> }[];

async function sayingsOf(meaning: string, forms: Wanted["forms"]): Promise<Sayings> {
  return Promise.all(
    tokens(meaning).map(async (word, index) => {
      // Of an expression, the small words behind the first one have no forms worth asking for: go out, en casa de.
      const others = forms && (index === 0 || word.length > 3) ? await forms(word).catch(() => []) : [];
      return { word, forms: new Set([word, ...others].map(normalizeForMatch)) };
    }),
  );
}

/** Spanish writes pronouns as one word with the verb: comerlo, dámelo. */
const JOINED = /(?:[mts]e|n?os|l[aeo]s?){1,2}$/;

function isSaid(said: string, { word, forms }: Sayings[number], other: OtherLang): boolean {
  const plain = said.replace(/'s$/, "");
  if (forms.has(plain)) return true;
  if (other !== "es" || word.length < 4 || plain.length < 5) return false;
  const verb = foldForSearch(plain).replace(JOINED, "");
  return verb.length > 1 && verb !== foldForSearch(plain) && [...forms].some((form) => foldForSearch(form) === verb);
}

/** Does the translation of a sentence say this meaning, in any of its forms? */
function says(translation: string, meaning: Sayings, other: OtherLang): boolean {
  const said = tokens(translation);
  return meaning.length > 0 && said.some((_, at) => at + meaning.length <= said.length && meaning.every((word, index) => isSaid(said[at + index]!, word, other)));
}

/** Spoken English that nobody should learn to write. */
const SPOKEN_ENGLISH = /(?<![\p{L}'])(?:ain't|gonna|wanna|gotta|gimme|lemme|dunno|kinda|y'all|yeah|'cause)(?![\p{L}'])/iu;

/**
 * How far a sentence is from a good example. Six words are easy to read and still say something, a name teaches nothing,
 * the translation is best said as it is on the card (compañera, not compañero), and the sentence as it is written.
 */
function distance(fr: string, es: string, meaning: Sayings, learnt: LearntLang): number {
  const asOnTheCard = ` ${tokens(es).join(" ")} `.includes(` ${meaning.map(({ word }) => word).join(" ")} `);
  const spoken = learnt === "fr" ? isSpokenFrench(fr) : (learnt === "en" ? SPOKEN_ENGLISH : SAYS_TU).test(normalizeForMatch(fr));
  const capitals = (learnt === "en" ? fr.replace(/(?<!\p{L})I(?!\p{L})/gu, "") : fr).slice(1).match(/\p{Lu}/gu)?.length ?? 0;
  return Math.abs(tokens(fr).length - 6) + 2 * capitals + (asOnTheCard ? 0 : 1.5) + (spoken ? 5 : 0);
}

/** Did the app choose this sentence itself? One that a person or the AI wrote is theirs. */
async function isOurs(word: string, sentence: string, other: OtherLang, learnt: LearntLang): Promise<boolean> {
  if (readyExamples(word, other, learnt).some(({ fr }) => fr === sentence)) return true;
  if (learnt !== "fr") return (await cacheGet<Candidate[]>(keyOf(word, other, learnt)))?.some(({ fr }) => fr === sentence) ?? false;
  // Until version 2 only one sentence was kept, whatever its meaning.
  const before = other === "es" ? `tatoeba1:${word}` : `tatoeba1:${TATOEBA_ISO[other]}:${word}`;
  const [found, old] = await Promise.all([cacheGet<Candidate[]>(keyOf(word, other, learnt)), cacheGet<{ example: Example | null }>(before)]);
  return !!found?.some(({ fr }) => fr === sentence) || old?.example?.fr === sentence;
}

/** Is a name only a part of another one here? Salvador is a country, and neither Salvador Dalí nor San Salvador. */
const isInAnotherName = (sentence: string, name: string) =>
  /^[\p{L}'’-]+$/u.test(name) && new RegExp(`(?<!\\p{L})${name} \\p{Lu}|(?<=\\s)\\p{Lu}[\\p{L}'’-]+ ${name}(?!\\p{L})`, "u").test(sentence);

/** What people write about a country is often its wars. */
const CONFLICT = /(?<!\p{L})(?:guerr[ae]s?|wars?|att?a(?:qu|c)\p{L}*|anne?x\p{L}*|envahi\p{L}*|inva[ds]\p{L}*|cha?os|arm[ée]es?|army|ejército|talib\p{L}*|mort\p{L}*|muert\p{L}*|muri\p{L}*|dead|died|dies|death)(?!\p{L})/iu;

/** No sentence: takes away one that is about another meaning. */
const NONE: Example = { fr: "", es: "", source: "tatoeba" };

/** Nobody needs a sentence for the fourth synonym of a long answer. */
const MOST_MEANINGS = 3;

/** A sentence for the word with one of its meanings; null leaves the card as it is. */
export async function findExample(frenchWord: string, wanted: Wanted, fetcher: Fetcher = askTatoeba()): Promise<Example | null> {
  const { learnt = "fr", other, meanings, forms } = wanted;
  const word = normalizeForMatch(frenchWord);
  if (!word) return null;
  const now = wanted.now?.fr ? wanted.now : null;
  if (now && !(await isOurs(word, now.fr, other, learnt))) return null;

  const ready = readyExamples(word, other, learnt);
  for (const meaning of meanings) {
    const said = normalizeForMatch(meaning);
    const chosen = ready.find((one) => one.meaning === said) ?? (other === "es" ? ready.find((one) => openEnd(one.meaning) === openEnd(said)) : undefined);
    if (chosen) return chosen.fr === now?.fr ? null : { fr: chosen.fr, es: chosen.es, source: chosen.source, url: chosen.url };
  }

  const name = /^\p{Lu}/u.test(frenchWord.trim()) ? frenchWord.trim() : "";
  const wantedSayings = await Promise.all(meanings.slice(0, MOST_MEANINGS).map((meaning) => sayingsOf(meaning, forms)));
  if (now && wantedSayings.some((meaning) => says(now.es, meaning, other))) return null;
  // Only single words are searched for. Without an answer nothing is cached.
  const candidates = /\s/.test(word) ? [] : await candidatesFor(word, other, learnt, fetcher).catch(() => null);
  if (!candidates) return { ...NONE, unanswered: true };
  for (const meaning of wantedSayings) {
    const fitting = candidates.flatMap(({ id, fr, to }) => {
      const es = to.find((translation) => says(translation, meaning, other));
      if (name && (isInAnotherName(fr, name) || CONFLICT.test(`${fr} ${es}`))) return [];
      return es ? [{ id, fr, es, far: distance(fr, es, meaning, learnt) }] : [];
    });
    const [best] = fitting.sort((a, b) => a.far - b.far);
    if (best) return { fr: best.fr, es: best.es, source: "tatoeba", url: pageOf(best.id) };
  }
  return now ? NONE : null;
}
