/**
 * Our own word list (src/data/common-words.ts): what the most common French words mean, the usual meaning first, with
 * their gender, their plural and their partner of the other gender. It is part of the app, so these words need no
 * dictionary: the answer is there at once, and also when the dictionary's server is out of reach.
 * It stays on the server.
 */

import list from "../data/common-words";
import { firstTranslation } from "../data/first-translations";
import { AF_EPICENE, AF_OTHER_EPICENE, AF_OTHER_PLURAL, AF_PLURAL_ONLY, AF_VERIFIED, hasAspiratedH, keepsItsArticle, stripLeadingArticle, withArticle } from "./articles";
import type { Card } from "./decks";
import { foldForSearch } from "./fold";
import type { Grammar } from "./grammar";
import { acceptedAnswers } from "./grading";
import { type Gender, type Lang, MODE_LANGS, type Mode } from "./lang";
import { wordRank } from "./word-rank";

type OtherLang = Exclude<Lang, "fr">;

interface Noun {
  gender: Gender;
  /** One form for both genders: un/une élève. */
  epicene: boolean;
  /** Only used in the plural: les vacances. */
  pluralOnly: boolean;
}

export interface CommonMeaning extends Noun {
  term: string;
}

export interface CommonWord extends Noun {
  word: string;
  pos: string;
  /** "" when it is hardly ever used: la faim. */
  plural: string;
  /** The word for the other gender (acteur: actrice, fille: garçon and fils), the feminine of an adjective. */
  partners: string[];
  /** Right as well, but not the forms to learn: maxima, la professeur, aigüe. */
  otherPlurals: string[];
  otherPartners: string[];
  ipa: string;
  es: CommonMeaning[];
  en: CommonMeaning[];
}

const KINDS: Record<string, string> = {
  a: "adj", v: "verb", d: "adv", p: "prep", c: "conj", r: "pron", i: "intj", n: "num", t: "det", e: "verb",
};

const nounOf = (mark: string): Noun => {
  const gender = mark.replace("p", "");
  return { gender: gender === "m" || gender === "f" ? gender : "", epicene: gender === "mf", pluralOnly: mark.endsWith("p") };
};

const plain = (word: string) => word.normalize("NFC").replace(/['`´]/g, "’").replace(/\s+/g, " ").trim();
const keyOf = (term: string) => plain(term).toLowerCase();

/** "maximums,(maxima)": the forms to learn, and in brackets those that are right too. */
function formsOf(field: string): [string[], string[]] {
  const forms = field ? field.split(",") : [];
  return [forms.filter((form) => !form.startsWith("(")), forms.filter((form) => form.startsWith("(")).map((form) => form.slice(1, -1))];
}

interface Said {
  entry: CommonWord;
  /** The place of the meaning in its entry: 0 for the usual one. */
  place: number;
}

interface Words {
  french: Map<string, CommonWord[]>;
  /** The words with these letters when accents do not count. */
  letters: Map<string, string[]>;
  said: Record<OtherLang, Map<string, Said[]>>;
}

let words: Words | undefined;

function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}

function all(): Words {
  if (words) return words;
  words = { french: new Map(), letters: new Map(), said: { es: new Map(), en: new Map() } };
  for (const line of list.trim().split("\n")) {
    const [word = "", kind = "", plural = "", partner = "", ipa = "", es = "", en = ""] = line.split("|");
    const pos = KINDS[kind] ?? "noun";
    const noun = pos === "noun" ? nounOf(kind) : nounOf("");
    const spanish = es.split(",").map((said) => {
      const [, term = said, mark = ""] = (pos === "noun" && /^(.+) (mf|mp|fp|m|f)$/.exec(said)) || [];
      return { term, ...nounOf(mark) };
    });
    const [[one = ""], otherPlurals] = formsOf(plural);
    const [partners, otherPartners] = formsOf(partner);
    const entry: CommonWord = {
      word, pos, ...noun, plural: one, partners, otherPlurals, otherPartners, ipa,
      es: spanish, en: en.split(",").map((term) => ({ term, ...nounOf("") })),
    };
    if (!words.french.has(word)) push(words.letters, foldForSearch(word), word);
    push(words.french, word, entry);
    for (const lang of ["es", "en"] as const) entry[lang].forEach(({ term }, place) => push(words!.said[lang], keyOf(term), { entry, place }));
  }
  return words;
}

/** The entries of a French word, the usual one first; none when it is not one of the common words. */
export const commonEntries = (french: string): CommonWord[] => all().french.get(plain(french)) ?? [];

const same = (term: string, said: string, other: OtherLang) => {
  const bare = (text: string) => foldForSearch(other === "en" ? text.replace(/^(?:to|the|an?)\s+(?=\S)/i, "") : text);
  return bare(term) === bare(said);
};

/**
 * The entry a card is about: its translation tells livre (libro) from livre (libra). Without a translation the usual one;
 * undefined for a translation that is not in the list, which the dictionary may know.
 */
export function commonEntry(french: string, meaning: string, other: OtherLang, wanted = ""): CommonWord | undefined {
  const entries = commonEntries(french);
  const meant = meaning ? entries.filter((entry) => entry[other].some(({ term }) => same(term, meaning, other))) : entries;
  return meant.find((entry) => entry.pos === wanted) ?? (meaning || !wanted ? meant[0] : undefined);
}

/** What the list says about the other side of a card: el libro, la libra. */
function commonMeaning(term: string, french: string, other: OtherLang, wanted = ""): { entry: CommonWord; meaning: CommonMeaning } | undefined {
  const entry = commonEntry(french, term, other, wanted);
  const meaning = entry?.[other].find((one) => same(one.term, term, other));
  return entry && meaning && { entry, meaning };
}

/** The article facts of a noun, as in WordInfo: none for all other words. */
function commonFacts(noun: Noun, side: "fr" | "other"): number | undefined {
  if (!noun.gender && !noun.epicene && !noun.pluralOnly) return undefined;
  const [plural, both] = side === "fr" ? [AF_PLURAL_ONLY, AF_EPICENE] : [AF_OTHER_PLURAL, AF_OTHER_EPICENE];
  return AF_VERIFIED | (noun.pluralOnly ? plural : 0) | (noun.epicene ? both : 0);
}

export interface CommonDetails extends Noun {
  pos: string;
  hAspire: boolean;
  /** "" also when it is the word itself: le bras. */
  plural: string;
  /** The feminine of an adjective or of a noun: "" for a word that is feminine itself. */
  femForm: string;
  /** Only of the French word. */
  ipa: string;
  af?: number;
}

/**
 * The grammar of a word on a card, in the language `lang`, when the list has that word with the `meaning` on the other
 * side. Undefined for all others, which are for the dictionary.
 */
export function commonDetails(term: string, lang: Lang, wanted: string, other: Lang, meaning: string): CommonDetails | undefined {
  if (lang === "fr") {
    const entry = other === "fr" ? undefined : commonEntry(term, meaning, other, wanted);
    if (!entry) return undefined;
    const { word, pos, gender, epicene, pluralOnly, ipa } = entry;
    const femForm = gender === "f" ? "" : (entry.partners[0] ?? "");
    return { pos, gender, epicene, pluralOnly, hAspire: hasAspiratedH(word), plural: entry.plural === word ? "" : entry.plural, femForm: femForm === word ? "" : femForm, ipa, af: commonFacts(entry, "fr") };
  }
  const found = other === "fr" ? commonMeaning(term, meaning, lang, wanted) : undefined;
  if (!found) return undefined;
  const { gender, epicene, pluralOnly } = found.meaning;
  return { pos: found.entry.pos, gender, epicene, pluralOnly, hAspire: false, plural: "", femForm: "", ipa: "", af: lang === "es" ? commonFacts(found.meaning, "other") : undefined };
}

/**
 * What the games on grammar can ask about the French word of a card. The entry is the one with the meaning on the card,
 * or the only one that is the same kind of word with the same gender; null when there is none.
 */
export function commonGrammar(card: Pick<Card, "text" | "answer" | "pos" | "sourceGender" | "targetGender">, mode: Mode): Grammar | null {
  const { source, target } = MODE_LANGS[mode];
  const [french, said, gender] = source === "fr" ? [card.text, card.answer, card.sourceGender] : [card.answer, card.text, card.targetGender];
  const other = (source === "fr" ? target : source) as OtherLang;
  const word = stripLeadingArticle(french, "fr", true).word;
  const like = commonEntries(word).filter(({ pos, ...entry }) => pos === card.pos && (pos !== "noun" || entry.gender === gender));
  const meant = acceptedAnswers(said, other).map((term) => commonEntry(word, term, other, card.pos)).find(Boolean);
  const entry = meant ?? (like.length === 1 ? like[0] : undefined);
  if (!entry || (card.pos !== "" && (card.pos === "noun") !== (entry.pos === "noun"))) return null;
  const { partners, plural, otherPartners, otherPlurals } = entry;
  return { word: entry.word, noun: entry.pos === "noun", gender: entry.gender, partners, plural, otherPartners, otherPlurals };
}

export interface CommonAnswer {
  /** The word as the list writes it: école for ecole and l'école. */
  word: string;
  gender: Gender;
  af?: number;
  ipa: string;
  /** What each one means, and for a word that is two words, which one it is (la livre). */
  meanings: { term: string; context: string }[];
}

/** How much more frequent the word with accents has to be than the one that was typed (ca: ça). */
const FAR_MORE_FREQUENT = 6;

/** Words that are something else than what the list has for them: may is no month, and any depends on its sentence. */
const NOT_FROM_HERE = new Set(["any", "may", "march", "rock"]);

/** The word of the list that was typed: with an article, with a capital, or without its accents. */
function typedWord(typed: string): string {
  const { french, letters } = all();
  const small = typed.toLowerCase();
  const known = french.has(small) ? small : french.has(typed) ? typed : "";
  if (known) return known;
  const near = letters.get(foldForSearch(typed)) ?? [];
  // An accent that was typed counts: donné is never donne.
  if (near.length !== 1) return "";
  if (near[0]!.toLowerCase() === small) return near[0]!; // noël, bd
  if (foldForSearch(typed) !== small.replace(/’/g, "'")) return "";
  const rank = wordRank(small, "fr");
  return rank === 0 || rank >= FAR_MORE_FREQUENT * (wordRank(near[0]!, "fr") || Infinity) ? near[0]! : "";
}

function fromFrench(typed: string, other: OtherLang): CommonAnswer | null {
  const whole = typedWord(typed);
  const article = stripLeadingArticle(typed, "fr", true);
  const word = whole || (article.stripped && !keepsItsArticle(typed, "fr") ? typedWord(article.word) : "");
  if (!word) return null;
  let entries = commonEntries(word);
  // La livre is the pound: the noun of that gender comes first.
  if (!whole) {
    const nouns = entries.filter((entry) => entry.pos === "noun" && (!article.gender || entry.gender === article.gender || entry.epicene));
    entries = [...nouns, ...entries.filter((entry) => !nouns.includes(entry))];
  }
  const first = entries[0]!;
  const meanings = new Map<string, string>();
  for (const entry of entries) {
    // Which word this is, when it is not the one everybody thinks of: la livre, le devoir.
    const context = entries.length > 1 && entry.pos === "noun" && entry.gender && !entry.pluralOnly ? withArticle(entry.word, "fr", entry.gender, "definite") : "";
    for (const { term } of entry[other]) if (!meanings.has(term)) meanings.set(term, context);
  }
  return { word, gender: first.gender, af: commonFacts(first, "fr"), ipa: first.ipa, meanings: [...meanings].map(([term, context]) => ({ term, context })) };
}

const place = ({ entry, place }: Said) => [place, wordRank(entry.word, "fr") || 20_000] as const;

/** The French words whose translation this is: those that usually mean it first, the most frequent of them before the others. */
function toFrench(typed: string, lang: OtherLang, loose: boolean): CommonAnswer | null {
  if (lang === "en" && NOT_FROM_HERE.has(typed)) return null;
  const { said } = all();
  const verb = lang === "en" ? /^to\s+(\S.*)$/i.exec(typed)?.[1] : undefined;
  const article = stripLeadingArticle(typed, lang, true);
  const whole = said[lang].has(keyOf(typed));
  const asked = whole ? typed : (verb ?? (article.stripped && !keepsItsArticle(typed, lang) ? article.word : typed));
  const checked = firstTranslation(whole || !verb ? plain(asked).toLowerCase() : plain(typed).toLowerCase(), lang, "fr");
  if (checked === "") return null; // a form of a verb
  const found = (said[lang].get(keyOf(asked)) ?? [])
    .filter(({ entry }) => whole || entry.pos === (verb ? "verb" : "noun"))
    .sort((a, b) => place(a)[0] - place(b)[0] || place(a)[1] - place(b)[1]);
  if (found.length === 0 || (!loose && !checked && found[0]!.place > 0)) return null;
  const terms = [...new Set([...(checked ? [checked] : []), ...found.map(({ entry }) => entry.word)])];
  const first = found.find(({ entry }) => entry.word === terms[0]) ?? found[0]!;
  const own = first.entry[lang][first.place]!;
  return {
    word: verb && !whole ? `to ${plain(verb).toLowerCase()}` : own.term,
    gender: own.gender, af: lang === "es" ? commonFacts(own, "other") : undefined, ipa: "",
    meanings: terms.map((term) => ({ term, context: "" })),
  };
}

/**
 * What the list answers to a word as it was typed; null when it is not in it. From Spanish or English it only answers
 * when a French word usually means that; `loose` also takes the others, for when the dictionary cannot be asked.
 */
export function commonLookup(typed: string, mode: Mode, loose = false): CommonAnswer | null {
  const { source, target } = MODE_LANGS[mode];
  const text = plain(typed);
  if (!text) return null;
  const answer = source === "fr" ? fromFrench(text, target as OtherLang) : toFrench(text, source, loose);
  // The apostrophe stays as it was typed: aujourd'hui.
  return answer && !/’/.test(typed) ? { ...answer, word: answer.word.replace(/’/g, "'") } : answer;
}
