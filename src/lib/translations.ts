/**
 * What else the dictionary has for a word: the list behind the arrow of the translation field in the card
 * editor. The same lookup as "add words", kept to what can be an answer, each with the genders of its pair.
 */

import { AF_EPICENE, AF_PLURAL_ONLY, articleFacts, isSingleWord, mainWord, stripLeadingArticle } from "./articles";
import { ANSWER, type Kaikki, type Meaning, isAboutAWord, posHint } from "./kaikki";
import { type Gender, type Lang, MODE_LANGS, type Mode, learntLang, otherLang } from "./lang";

export interface TranslationOption {
  term: string;
  /** Which of the word's meanings this is, in the dictionary's own words; "" when it says nothing more. */
  context: string;
  contextLang: Lang;
  /** To show the term with its article (see sideArticle): "noun" only when the dictionary knows which one, "verb" for an English one (to go). */
  pos: "noun" | "verb" | "";
  gender: Gender;
  af: number;
  /** Gender the word itself has with this meaning: la livre (libra), le livre (libro). */
  wordGender: Gender;
}

type Candidate = Pick<TranslationOption, "term" | "context" | "contextLang">;
type Dictionary = Pick<Kaikki, "lookup" | "details" | "hasHeadword">;

const MAX_LISTED = 20;
/** Longer than this it explains the word instead of translating it. */
const MAX_WORDS = 4;
const MAX_CONTEXT = 140;
/** "suis" is a form of two verbs (être, suivre). */
const MAX_BASES = 3;
/** Notes that do not say which meaning it is: "tous les sens", "voir « lighting »", the lists nobody has sorted yet. */
const NO_CONTEXT = /^(?:tous les sens|expression|adjectif|voir|see|traductions? à (?:trier|classer|vérifier)|translations? to be checked)(?!\p{L})/iu;

/** How a verb is written with its pronoun (se laver, lavarse), and how to take it off. */
const REFLEXIVE: Record<Lang, { pronoun: RegExp; spellings: (verb: string) => string[] }> = {
  fr: { pronoun: /^(?:se\s+|s['’]\s*)/i, spellings: (verb) => [`se ${verb}`, `s’${verb}`] },
  es: { pronoun: /(?<=[aeií]r)se$/i, spellings: (verb) => [`${verb}se`] },
  en: { pronoun: /(?!)/, spellings: () => [] },
  pt: { pronoun: /(?<=r)-se$/i, spellings: (verb) => [`${verb}-se`] },
};

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/** The first of each term ("s'appeler" and "s’appeler" are one), at most a listful. */
function unique<T extends { term: string }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list
    .filter(({ term }) => {
      const key = term.toLowerCase().replace(/’/g, "'");
      return key !== "" && !seen.has(key) && seen.add(key);
    })
    .slice(0, MAX_LISTED);
}

/** A gloss that goes on too long still starts with its translations: "con, en colaboración con, en compañía de o junto con" → con, en colaboración con. */
function terms(term: string): string[] {
  if (wordCount(term) <= MAX_WORDS) return [term];
  const parts = term.split(/[.:]\s/)[0]!.split(/\s*[,;]\s*/).filter(Boolean);
  const end = parts.findIndex((part) => wordCount(part) > MAX_WORDS);
  return parts.length > 1 || end < 0 ? parts.slice(0, end < 0 ? undefined : end) : [];
}

/** What tells this meaning from the others. A gloss only repeats its translations, except for its notes: "Libro (colección de papeles)". */
function contextOf(meaning: Meaning): string {
  const note = meaning.source.includes("translation") ? meaning.context : (/\(([^()]{3,})\)/.exec(meaning.context)?.[1] ?? "");
  const text = note
    .replace(/\s+/g, " ")
    .replace(/^\s*\d+\.\s*|[,;]? (?:also )?see usage notes|(?<!\.)\.\s*$/g, "")
    .trim();
  if (NO_CONTEXT.test(text)) return "";
  return text.length > MAX_CONTEXT ? `${text.slice(0, MAX_CONTEXT).replace(/\s+\S*$/, "")}…` : text;
}

/** The meanings that can be written on a card in the language `target`, in the order of the lookup: no explanations, no grammar. */
export function candidates(meanings: readonly Meaning[], target: Lang): Candidate[] {
  const found: Candidate[] = [];
  for (const meaning of meanings) {
    for (const part of terms(meaning.term)) {
      // The dictionary writes "A." for "a": one letter alone is never a name.
      const term = stripLeadingArticle(part.length === 1 ? part.toLowerCase() : part, target).word;
      if (ANSWER.test(term) && !isAboutAWord(term)) found.push({ term, context: contextOf(meaning), contextLang: meaning.source.slice(0, 2) as Lang });
    }
  }
  return unique(found);
}

/** The list for a word, and the `verbs` it is a form of when it has none (or the words it may be a misspelling of). */
async function candidatesFor(kaikki: Dictionary, word: string, mode: Mode): Promise<{ word: string; list: Candidate[]; verbs: string[] }> {
  const found = await kaikki.lookup(word, mode, true);
  return { word: found.word, list: candidates(found.meanings, MODE_LANGS[mode].target), verbs: found.suggestions ?? [] };
}

/** A reflexive verb: the translations of the verb alone, with their pronoun if the dictionary has them so (lavar → lavarse). */
async function reflexives(kaikki: Dictionary, verb: string, mode: Mode, orPlain: boolean): Promise<Candidate[]> {
  const { source, target } = MODE_LANGS[mode];
  const { list } = await candidatesFor(kaikki, verb, mode);
  return Promise.all(
    list.map(async ({ term, contextLang }) => {
      const spellings = REFLEXIVE[target].spellings(term);
      const known = await Promise.all(spellings.map((spelling) => kaikki.hasHeadword(spelling, target, source)));
      // Its notes are about the verb alone (vestir: "mettre des habits à quelqu'un").
      return { term: spellings[known.indexOf(true)] ?? (orPlain ? term : ""), context: "", contextLang };
    }),
  );
}

/** The same questions the check of a card asks (enrich.ts), so what the list shows is what the card gets. */
async function withGenders(kaikki: Dictionary, word: string, candidate: Candidate, mode: Mode): Promise<TranslationOption> {
  const [learnt, second] = [learntLang(mode), otherLang(mode)];
  const toLearnt = MODE_LANGS[mode].target === learnt;
  const [fr, other] = toLearnt ? [candidate.term, word] : [word, candidate.term];
  const none: TranslationOption = { ...candidate, pos: "", gender: "", af: articleFacts({}, mode), wordGender: "" };
  try {
    const french = await kaikki.details(fr, learnt, posHint("", other, second), second, other);
    if (toLearnt && learnt === "en" && french.pos === "verb") return { ...none, pos: "verb" };
    if (french.pos !== "noun") return none;
    const spanish = second === "es" && isSingleWord(other) ? await kaikki.details(other, "es", "noun", learnt, fr) : null;
    const otherGender: Gender = spanish?.pos === "noun" ? spanish.gender : "";
    if (!toLearnt) {
      const af = articleFacts({ otherPlural: spanish?.pluralOnly, otherEpicene: spanish?.epicene }, mode);
      return { ...none, pos: otherGender || spanish?.epicene ? "noun" : "", gender: otherGender, af, wordGender: french.gender };
    }
    const af = articleFacts(french, mode);
    return { ...none, pos: french.gender || af & (AF_EPICENE | AF_PLURAL_ONLY) ? "noun" : "", gender: french.gender, af, wordGender: otherGender };
  } catch {
    return none; // the word is still a good choice without its article
  }
}

/** The dictionary's translations of `text` (the word of a card) in the direction of `mode`, the likeliest first. */
export async function translationOptions(kaikki: Dictionary, text: string, mode: Mode): Promise<TranslationOption[]> {
  const { source } = MODE_LANGS[mode];
  const asked = mainWord(text, source);
  if (!asked) return [];
  const { word, list, verbs } = await candidatesFor(kaikki, asked, mode);
  const verb = asked.replace(REFLEXIVE[source].pronoun, "");
  // Reflexive verbs have few translations of their own, not always good ones: those of the verb follow.
  if (verb !== asked && verb) list.push(...(await reflexives(kaikki, verb, mode, list.length === 0)));
  else for (const other of verbs.slice(0, MAX_BASES)) list.push(...(await candidatesFor(kaikki, other, mode)).list);
  return Promise.all(unique(list).map((candidate) => withGenders(kaikki, word, candidate, mode)));
}
