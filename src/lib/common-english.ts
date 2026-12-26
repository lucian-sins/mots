/**
 * Our own word list for English (src/data/common-words-en.ts), for people who speak Spanish: what the most common words
 * mean, the usual meaning first, with their plural, their past and their participle. The same for English as
 * common-words.ts is for French, which hands every question about English over to this one.
 * It stays on the server.
 */

import list from "../data/common-words-en";
import { firstTranslation } from "../data/first-translations";
import { englishIndefinite, keepsItsArticle, stripLeadingArticle } from "./articles";
import type { Card } from "./decks";
import { british } from "./english";
import { regularVerb } from "./english-verbs";
import { foldForSearch } from "./fold";
import type { Grammar, VerbForms } from "./grammar";
import { acceptedAnswers, openEnd } from "./grading";
import { type Lang, type Mode, learntIsSource } from "./lang";
import { regularPlural, spanishPlural } from "./plurals";
import { type CommonAnswer, type CommonDetails, type CommonMeaning, type Said, commonFacts, formsOf, keyOf, meaningsOf, plain, push } from "./word-list";
import { wordRank } from "./word-rank";

export interface EnglishWord {
  word: string;
  pos: string;
  /** Without a or an, and without a plural: advice, trousers. */
  pluralOnly: boolean;
  /** Americans say it, the British something else: apartment, sidewalk. */
  american: boolean;
  /** "" when it is hardly ever used: weather. */
  plural: string;
  /** Only of a verb: was and were, been; none for must. */
  past: string[];
  participle: string[];
  /** Right as well, but not the forms to learn: cactuses, learned. */
  otherPlurals: string[];
  otherPast: string[];
  otherParticiple: string[];
  ipa: string;
  es: CommonMeaning[];
}

const KINDS: Record<string, string> = {
  n: "noun", u: "noun", np: "noun", v: "verb", a: "adj", d: "adv", p: "prep", c: "conj", r: "pron", i: "intj", m: "num", t: "det",
};

interface Words {
  english: Map<string, EnglishWord[]>;
  /** The words with these letters when capitals and accents do not count: monday, cafe. */
  letters: Map<string, string[]>;
  /** The nouns with this plural. */
  plurals: Map<string, EnglishWord[]>;
  said: Map<string, Said<EnglishWord>[]>;
  /** The Spanish ones, in the same way: arbol. */
  saidLetters: Map<string, string[]>;
}

let words: Words | undefined;

/** A German, two Germans; but the British and the Chinese. "" for these and for all other adjectives. */
const people = ({ word, pos }: EnglishWord) => (pos === "adj" && /^(?!Atl|Med)[A-Z].*(?:an|ic|[bkmt])$/.test(word) ? `${word}s` : "");

/** The plural of a noun, which is the noun itself where it has no other: advice, trousers. */
const inPlural = (entry: EnglishWord) => entry.plural || (entry.pluralOnly ? entry.word : people(entry));

function all(): Words {
  if (words) return words;
  words = { english: new Map(), letters: new Map(), plurals: new Map(), said: new Map(), saidLetters: new Map() };
  for (const line of list.trim().split("\n")) {
    const [starred = "", kind = "", forms = "", ipa = "", spanish = ""] = line.split("|");
    const word = starred.replace(/\*$/, "");
    const pos = KINDS[kind] ?? "noun";
    const [one = "", two = one] = forms.split(";");
    const [[plural = ""], otherPlurals] = formsOf(pos === "noun" ? forms : "");
    const [past, otherPast] = formsOf(pos === "verb" ? one : "");
    const [participle, otherParticiple] = formsOf(pos === "verb" ? two : "");
    const entry: EnglishWord = {
      word, pos, pluralOnly: kind === "u" || kind === "np", american: word !== starred,
      plural, past, participle, otherPlurals, otherPast, otherParticiple, ipa, es: meaningsOf(spanish, pos === "noun"),
    };
    const key = plain(word);
    if (!words.english.has(key)) push(words.letters, foldForSearch(word), key);
    push(words.english, key, entry);
    const several = plural || people(entry);
    if (several) push(words.plurals, keyOf(several), entry);
    for (const [place, { term }] of entry.es.entries()) {
      // Depender and libros, for depender de and libro.
      const form = pos === "verb" ? openEnd(term) : pos === "noun" || several ? spanishPlural(term) : term;
      for (const one of form && form !== term ? [term, form] : [term]) {
        const key = keyOf(one);
        if (!words.said.has(key)) push(words.saidLetters, foldForSearch(one), key);
        push(words.said, key, { entry, place, ...(one === term ? {} : { form: { said: one, plural: pos !== "verb" } }) });
      }
    }
  }
  return words;
}

/** The word of the list that was typed: with another capital, without its accent, or as Americans write it. "" for all others. */
function listed(typed: string): string {
  const { english, letters } = all();
  const [text, small] = [plain(typed), keyOf(typed)];
  if (english.has(text)) return text; // Polish, Turkey
  if (english.has(small)) return small;
  const near = letters.get(foldForSearch(text)) ?? [];
  if (near.length === 1) return near[0]!;
  const there = british(small);
  return english.has(there) ? there : "";
}

/** As it was typed where Americans write it another way: color, and with it colors. */
function spelledAs(typed: string, entry: EnglishWord): EnglishWord {
  const [word, own] = [typed.replace(/\s+/g, " ").trim(), keyOf(entry.word)];
  if (keyOf(word) === own || british(keyOf(word)) !== own) return entry;
  const to = word.toLowerCase();
  // Centred, centered; travelled is right in both.
  const form = (one: string) => (!one.startsWith(entry.word) ? one : to + (/re$/.test(own) && one.slice(own.length) === "d" ? "ed" : one.slice(own.length)));
  const [plural = ""] = [entry.plural].map(form);
  return { ...entry, word: to, plural, past: entry.past.map(form), participle: entry.participle.map(form) };
}

/** The entries of an English word, the usual one first; none when it is not one of the common words. */
export const englishEntries = (typed: string): EnglishWord[] => (all().english.get(listed(typed)) ?? []).map((entry) => spelledAs(typed, entry));

/** "To go" and "the dog" without the first word, and which kind of word it says they are. */
function bareEnglish(typed: string): { word: string; pos: string } {
  if (listed(typed)) return { word: typed, pos: "" };
  const verb = /^to\s+(\S.*)$/i.exec(typed)?.[1];
  if (verb) return { word: verb, pos: "verb" };
  const article = stripLeadingArticle(typed, "en", true);
  return article.stripped && !keepsItsArticle(typed, "en") ? { word: article.word, pos: "noun" } : { word: typed, pos: "" };
}

const same = (term: string, said: string) => foldForSearch(term) === foldForSearch(stripLeadingArticle(said, "es").word);
const sameOpen = (term: string, said: string) => same(openEnd(keyOf(term)), openEnd(keyOf(said)));

/** Those that say what is on the card: exactly that, or else what only has one word more or less (casarse con, casarse). */
function thatSay<T>(ones: T[], said: string, terms: (one: T) => CommonMeaning[]): T[] {
  const exact = ones.filter((one) => terms(one).some(({ term }) => same(term, said)));
  return exact.length > 0 ? exact : ones.filter((one) => terms(one).some(({ term }) => sameOpen(term, said)));
}

/**
 * The entry a card is about: its translation tells book (libro) from to book (reservar). Without a translation the usual
 * one; undefined for a translation that is not in the list, which the dictionary may know.
 */
export function englishEntry(typed: string, meaning: string, wanted = ""): EnglishWord | undefined {
  const { word, pos } = bareEnglish(typed);
  const entries = englishEntries(word).filter((entry) => !pos || entry.pos === pos);
  const meant = meaning ? thatSay(entries, meaning, ({ es }) => es) : entries;
  return meant.find((entry) => entry.pos === wanted) ?? (meaning || !wanted ? meant[0] : undefined);
}

/** The grammar of a word on a card, as commonDetails has it for French: of the English word, or of the Spanish one. */
export function englishDetails(term: string, lang: Lang, wanted: string, meaning: string): CommonDetails | undefined {
  if (lang === "en") {
    const entry = englishEntry(term, meaning, wanted);
    if (!entry) return undefined;
    const { pos, pluralOnly, plural, ipa } = entry;
    return { pos, gender: "", epicene: false, pluralOnly, hAspire: false, plural, femForm: "", ipa };
  }
  const entry = englishEntry(meaning, term, wanted);
  const [own] = thatSay(entry?.es ?? [], term, (one) => [one]);
  if (!entry || !own) return undefined;
  const { gender, epicene, pluralOnly } = own;
  return { pos: entry.pos, gender, epicene, pluralOnly, hAspire: false, plural: "", femForm: "", ipa: "", af: commonFacts(own, "other") };
}

/** What follows the verb in take over, run out of: it never changes. */
const SMALL_WORDS =
  /^(?: (?:about|across|after|ahead|along|apart|around|aside|at|away|back|by|down|for|forward|from|in|into|of|off|on|out|over|round|through|to|together|under|up|upon|with))+$/;

const verbOf = ({ past, participle, otherPast, otherParticiple }: EnglishWord): VerbForms | null =>
  past.length + participle.length > 0 ? { past, participle, otherPast, otherParticiple } : null;

/** The forms of a verb that is not in the list, where they are certain: took over, from take. */
function formsOfVerb(verb: string): VerbForms | null {
  const at = verb.indexOf(" ");
  if (at === -1) return regularVerb(verb);
  const [first, rest] = [verb.slice(0, at), verb.slice(at)];
  const known = englishEntries(first).filter(({ pos }) => pos === "verb");
  // To lie is two verbs: lay down, or lied down.
  if (!SMALL_WORDS.test(rest) || known.length > 1) return null;
  const forms = known[0] ? verbOf(known[0]) : regularVerb(first);
  const whole = (ones: string[]) => ones.map((one) => one + rest);
  return forms && { past: whole(forms.past), participle: whole(forms.participle), otherPast: whole(forms.otherPast), otherParticiple: whole(forms.otherParticiple) };
}

/**
 * What the games on grammar can ask about the English word of a card: the plural of a noun, the past and the participle
 * of a verb. Of the verbs that are not in the list only those whose forms are certain.
 */
export function englishGrammar(card: Pick<Card, "text" | "answer" | "pos">, mode: Mode): Grammar | null {
  const [english, said] = learntIsSource(mode) ? [card.text, card.answer] : [card.answer, card.text];
  const { word } = bareEnglish(acceptedAnswers(english, "en")[0] ?? english);
  const like = englishEntries(word).filter(({ pos }) => pos === card.pos);
  const meant = acceptedAnswers(said, "es").map((term) => englishEntry(word, term, card.pos)).find((entry) => entry && (card.pos === "" || entry.pos === card.pos));
  const entry = meant ?? (like.length === 1 ? like[0] : undefined);
  const none = { gender: "" as const, partners: [], otherPartners: [], plural: "", otherPlurals: [] };
  if (!entry) {
    const verb = card.pos === "verb" && like.length === 0 ? formsOfVerb(word) : null;
    return verb && { ...none, word, noun: false, verb };
  }
  const { pos, plural, otherPlurals } = entry;
  const verb = verbOf(entry);
  return { ...none, word: entry.word, noun: pos === "noun", plural, otherPlurals, ...(verb ? { verb } : {}) };
}

/** The plural of an English noun, whether it is in the list or not; "" where it is not certain. */
export function englishPlural(noun: string): string {
  // A march is no month: marches.
  const entry = englishEntries(noun).find(({ pos, word }) => pos === "noun" && word[0] === noun[0]);
  if (entry) return inPlural(entry);
  const at = noun.lastIndexOf(" ") + 1;
  if (at === 0) return regularPlural(noun);
  const [, first = "", rest = ""] = /^(\S+)( of .+| in charge)$/.exec(noun) ?? [];
  if (first) return englishPlural(first) && englishPlural(first) + rest; // points of view
  const last = / (?:and|for|in|of|to) | (?:after|before|up)$/.test(noun) ? "" : englishPlural(noun.slice(at)); // shopping malls, daily lives
  return last && noun.slice(0, at) + last;
}

/** A plural means what its singular does: libraries, bibliotecas. Works is rather a form of the verb. */
function fromPlural(typed: string): CommonAnswer | null {
  const { plurals } = all();
  const small = keyOf(typed);
  const listed = plurals.get(small);
  const nouns = (listed ?? plurals.get(british(small)) ?? []).filter(({ word }) => englishEntries(word).find(({ pos }) => pos === "noun" || pos === "verb")?.pos !== "verb");
  const checked = firstTranslation(small, "en", "es");
  const terms = [checked ?? "", ...nouns.flatMap(({ es }) => es.map(({ term, pluralOnly }) => (pluralOnly ? term : spanishPlural(term))))].filter(Boolean);
  if (nouns.length === 0 || checked === "" || terms.length === 0) return null;
  return { word: listed ? inPlural(nouns[0]!) : small, gender: "", ipa: "", meanings: [...new Set(terms)].map((term) => ({ term, context: "" })) };
}

function fromEnglish(typed: string): CommonAnswer | null {
  const { word, pos } = bareEnglish(typed);
  const found = englishEntries(word);
  if (found.length === 0) return pos === "verb" ? null : fromPlural(word);
  // To book is the verb: that one comes first.
  const entries = [...found.filter((entry) => entry.pos === pos), ...found.filter((entry) => entry.pos !== pos)];
  const several = new Set(entries.map((entry) => entry.pos)).size > 1;
  const meanings = new Map<string, string>();
  for (const { word: own, pos: kind, pluralOnly, es } of entries) {
    // Which word this is, when it is more than one: a book, to book.
    const context = !several ? "" : kind === "verb" ? `to ${own}` : kind === "noun" && !pluralOnly ? `${englishIndefinite(own)} ${own}` : "";
    for (const { term } of es) if (!meanings.has(term)) meanings.set(term, context);
  }
  return { word: entries[0]!.word, gender: "", ipa: entries[0]!.ipa, meanings: [...meanings].map(([term, context]) => ({ term, context })) };
}

/** First the word that usually means just that, a British one before an American one, the more frequent before the others. */
const order = ({ entry, place, form }: Said<EnglishWord>) => [Number(!!form), place, Number(entry.american), wordRank(entry.word, "en") || 20_000] as const;
const compare = (a: readonly number[], b: readonly number[]) => a.map((one, index) => one - b[index]!).find(Boolean) ?? 0;

/** The English words whose translation this is. */
function toEnglish(typed: string, loose: boolean): CommonAnswer | null {
  const { said, saidLetters } = all();
  const known = (term: string) => {
    const near = said.has(keyOf(term)) ? [keyOf(term)] : (saidLetters.get(foldForSearch(term)) ?? []);
    // An accent that was typed counts: papá is never papa.
    return near.length === 1 && (said.has(keyOf(term)) || foldForSearch(term) === term.toLowerCase()) ? near[0]! : "";
  };
  const article = stripLeadingArticle(typed, "es", true);
  const whole = known(typed);
  const asked = whole || (article.stripped && !keepsItsArticle(typed, "es") ? known(article.word) : "");
  const checked = firstTranslation(whole || !article.stripped ? asked || keyOf(typed) : keyOf(typed), "es", "en");
  if (!asked || checked === "") return null;
  const found = said.get(asked)!
    .filter(({ entry }) => whole || entry.pos === "noun")
    .sort((a, b) => compare(order(a), order(b)));
  if (found.length === 0 || (!loose && !checked && found[0]!.place > 0)) return null;
  const english = ({ entry, form }: Said<EnglishWord>) => (form?.plural ? inPlural(entry) : entry.word);
  // Casas is houses because casa is house.
  const singular = found[0]!.form?.plural ? firstTranslation(keyOf(found[0]!.entry.es[found[0]!.place]!.term), "es", "en") : "";
  const terms = [...new Set([checked ?? (singular ? englishPlural(singular) : ""), ...found.map(english)])].filter(Boolean);
  const first = found.find((one) => english(one) === terms[0]) ?? found[0]!;
  const own = first.entry.es[first.place]!;
  const facts = commonFacts(first.form?.plural ? { ...own, pluralOnly: true } : own, "other");
  return { word: first.form?.said ?? own.term, gender: own.gender, af: facts, ipa: "", meanings: terms.map((term) => ({ term, context: "" })) };
}

/** What the list answers to a word as it was typed, in English or in Spanish (see commonLookup). */
export const englishLookup = (typed: string, source: Lang, loose = false): CommonAnswer | null => (source === "en" ? fromEnglish(typed) : toEnglish(typed, loose));
