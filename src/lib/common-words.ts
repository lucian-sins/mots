/**
 * Our own word lists for French and for Portuguese (src/data/common-words.ts, common-words-pt.ts): what the most common
 * words mean, the usual meaning first, with their gender, their plural and their partner of the other gender. They are
 * part of the app, so these words need no dictionary: the answer is there at once, and also when the dictionary's server
 * is out of reach. They stay on the server.
 */

import french from "../data/common-words";
import portuguese from "../data/common-words-pt";
import { firstTranslation } from "../data/first-translations";
import { nameMeant } from "../data/names";
import { hasAspiratedH, keepsItsArticle, stripLeadingArticle, withArticle } from "./articles";
import { englishDetails, englishEntries, englishGrammar, englishLookup } from "./common-english";
import { type Form, formsOfWord, inForm, ipaOfForm, nounOfForm, pluralOfForm } from "./common-forms";
import type { Card } from "./decks";
import { british } from "./english";
import { foldForSearch } from "./fold";
import type { Grammar } from "./grammar";
import { acceptedAnswers } from "./grading";
import { type Lang, type LearntLang, MODE_LANGS, type Mode, type OwnLang, learntIsSource, learntLang, learntOf, otherLang } from "./lang";
import { brazilian, pronounBehind, withoutSe } from "./portuguese";
import { type CommonAnswer, type CommonDetails, type CommonMeaning, type Noun, type Said, commonFacts, formsOf, keyOf, meaningsOf, nounOf, plain, push } from "./word-list";
import { wordRank } from "./word-rank";

/** The languages with genders. The words of English are in common-english.ts. */
type Listed = Exclude<LearntLang, "en">;
const LISTS: Record<Listed, string> = { fr: french, pt: portuguese };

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

/** A meaning in the plural or the feminine: cosas, of cosa (`base`). */
interface SaidForm {
  form: Form;
  place: number;
  base: string;
  meaning: CommonMeaning;
}

interface Words {
  entries: Map<string, CommonWord[]>;
  /** The words with these letters (see lettersOf). */
  letters: Map<string, string[]>;
  said: Record<OwnLang, Map<string, Said<CommonWord>[]>>;
  /** Only of Portuguese (see common-forms.ts): coisas, boa, and in the other languages cosas, buena, things. */
  forms: Map<string, Form[]>;
  formLetters: Map<string, string[]>;
  saidForms: Record<OwnLang, Map<string, SaidForm[]>>;
  /** What people type without its accents: arbol, lapices. */
  saidLetters: Record<OwnLang, Map<string, string[]>>;
}

const read: Partial<Record<Listed, Words>> = {};

/** Accents do not count, and in Portuguese neither do its many hyphens: segunda feira, microondas. */
const lettersOf = (word: string, learnt: Listed) => (learnt === "pt" ? foldForSearch(word).replace(/[\s-]+/g, "") : foldForSearch(word));

function all(learnt: Listed): Words {
  const known = read[learnt];
  if (known) return known;
  const both = <T>() => ({ es: new Map<string, T>(), en: new Map<string, T>() });
  const words: Words = { entries: new Map(), letters: new Map(), said: both(), forms: new Map(), formLetters: new Map(), saidForms: both(), saidLetters: both() };
  read[learnt] = words;
  for (const line of LISTS[learnt].trim().split("\n")) {
    const [word = "", kind = "", plural = "", partner = "", ipa = "", es = "", en = ""] = line.split("|");
    const pos = KINDS[kind] ?? "noun";
    const noun = pos === "noun" ? nounOf(kind) : nounOf("");
    const [[one = ""], otherPlurals] = formsOf(plural);
    const [partners, otherPartners] = formsOf(partner);
    const entry: CommonWord = {
      word, pos, ...noun, plural: one, partners, otherPlurals, otherPartners, ipa,
      es: meaningsOf(es, pos === "noun"), en: meaningsOf(en, false),
    };
    if (!words.entries.has(word)) push(words.letters, lettersOf(word, learnt), word);
    push(words.entries, word, entry);
    for (const lang of ["es", "en"] as const) entry[lang].forEach(({ term }, place) => push(words.said[lang], keyOf(term), { entry, place }));
  }
  if (learnt === "pt") addForms(words);
  return words;
}

function addForms({ entries, said, forms, formLetters, saidForms, saidLetters }: Words): void {
  for (const form of [...entries.values()].flat().flatMap((entry) => formsOfWord(entry, (word) => entries.has(word)))) {
    if (!forms.has(form.word)) push(formLetters, lettersOf(form.word, "pt"), form.word);
    push(forms, form.word, form);
    for (const lang of ["es", "en"] as const) {
      for (const [place, own] of form.entry[lang].entries()) {
        const meaning = inForm(own, form, lang);
        if (meaning && meaning.term !== own.term) push(saidForms[lang], keyOf(meaning.term), { form, place, base: own.term, meaning });
      }
    }
  }
  for (const lang of ["es", "en"] as const) for (const key of new Set([...said[lang].keys(), ...saidForms[lang].keys()])) push(saidLetters[lang], foldForSearch(key), key);
}

/** The entries of a word that is learnt, the usual one first; none when it is not one of the common words. */
export const commonEntries = (word: string, learnt: Listed = "fr"): CommonWord[] => all(learnt).entries.get(plain(word)) ?? [];

const same = (term: string, said: string, other: OwnLang) => {
  const bare = (text: string) => foldForSearch(other === "en" ? text.replace(/^(?:to|the|an?)\s+(?=\S)/i, "") : text);
  return bare(term) === bare(said);
};

/**
 * The entry a card is about: its translation tells livre (libro) from livre (libra). Without a translation the usual one;
 * undefined for a translation that is not in the list, which the dictionary may know.
 */
export function commonEntry(word: string, meaning: string, other: OwnLang, wanted = "", learnt: Listed = "fr"): CommonWord | undefined {
  const entries = commonEntries(word, learnt);
  const said = learnt === "pt" && other === "en" ? british(meaning) : meaning;
  const meant = said ? entries.filter((entry) => entry[other].some(({ term }) => same(term, said, other))) : entries;
  return meant.find((entry) => entry.pos === wanted) ?? (meaning || !wanted ? meant[0] : undefined);
}

/** What the list says about the other side of a card: el libro, la libra. */
function commonMeaning(term: string, word: string, other: OwnLang, wanted: string, learnt: Listed): { entry: CommonWord; meaning: CommonMeaning } | undefined {
  const entry = commonEntry(word, term, other, wanted, learnt);
  const said = learnt === "pt" && other === "en" ? british(term) : term;
  const meaning = entry?.[other].find((one) => same(one.term, said, other));
  return entry && meaning && { entry, meaning };
}

/** The same for a plural or a feminine: las cosas, of as coisas. */
function formDetails(word: string, said: string, other: OwnLang, side: "learnt" | "other"): CommonDetails | undefined {
  const text = other === "en" ? british(said) : said;
  for (const form of typedForms(word)) {
    const meaning = form.entry[other].map((one) => inForm(one, form, other)).find((one) => one && (!text || same(one.term, text, other)));
    if (!meaning) continue;
    const own = side === "learnt";
    const noun = own ? nounOfForm(form) : meaning;
    const af = own || other === "es" ? commonFacts(noun, side) : undefined;
    return { pos: form.entry.pos, ...nounFacts(noun), hAspire: false, plural: own ? pluralOfForm(form) : "", femForm: "", ipa: own ? ipaOfForm(form) : "", af };
  }
  return undefined;
}

const nounFacts = ({ gender, epicene, pluralOnly }: Noun): Noun => ({ gender, epicene, pluralOnly });

/**
 * The grammar of a word on a card, in the language `lang`, when the list has that word with the `meaning` on the other
 * side. Undefined for all others, which are for the dictionary.
 */
export function commonDetails(term: string, lang: Lang, wanted: string, other: Lang, meaning: string): CommonDetails | undefined {
  const learnt = learntOf(lang, other);
  if (learnt === "en") return englishDetails(term, lang, wanted, meaning);
  if (lang === learnt) {
    if (other === learnt) return undefined;
    const entry = commonEntry(term, meaning, other as OwnLang, wanted, learnt);
    if (!entry) return learnt === "pt" ? formDetails(term, meaning, other as OwnLang, "learnt") : undefined;
    const { word, pos, gender, epicene, pluralOnly, ipa } = entry;
    const femForm = gender === "f" ? "" : (entry.partners[0] ?? "");
    return { pos, gender, epicene, pluralOnly, hAspire: learnt === "fr" && hasAspiratedH(word), plural: entry.plural === word ? "" : entry.plural, femForm: femForm === word ? "" : femForm, ipa, af: commonFacts(entry, "learnt") };
  }
  const found = commonMeaning(term, meaning, lang as OwnLang, wanted, learnt);
  if (!found) return learnt === "pt" ? formDetails(meaning, term, lang as OwnLang, "other") : undefined;
  const { gender, epicene, pluralOnly } = found.meaning;
  return { pos: found.entry.pos, gender, epicene, pluralOnly, hAspire: false, plural: "", femForm: "", ipa: "", af: lang === "es" ? commonFacts(found.meaning, "other") : undefined };
}

/**
 * What the games on grammar can ask about the word being learnt on a card. The entry is the one with the meaning on the
 * card, or the only one that is the same kind of word with the same gender; null when there is none.
 */
export function commonGrammar(card: Pick<Card, "text" | "answer" | "pos" | "sourceGender" | "targetGender">, mode: Mode): Grammar | null {
  const learnt = learntLang(mode);
  if (learnt === "en") return englishGrammar(card, mode);
  const [typed, said, gender] = learntIsSource(mode) ? [card.text, card.answer, card.sourceGender] : [card.answer, card.text, card.targetGender];
  const other = otherLang(mode);
  const word = stripLeadingArticle(typed, learnt, true).word;
  const like = commonEntries(word, learnt).filter(({ pos, ...entry }) => pos === card.pos && (pos !== "noun" || entry.gender === gender));
  const meant = acceptedAnswers(said, other).map((term) => commonEntry(word, term, other, card.pos, learnt)).find(Boolean);
  const entry = meant ?? (like.length === 1 ? like[0] : undefined);
  if (!entry || (card.pos !== "" && (card.pos === "noun") !== (entry.pos === "noun"))) return null;
  const { partners, plural, otherPartners, otherPlurals } = entry;
  return { word: entry.word, noun: entry.pos === "noun", gender: entry.gender, partners, plural, otherPartners, otherPlurals };
}

/** How much more frequent the word with accents has to be than the one that was typed (ca: ça). */
const FAR_MORE_FREQUENT = 6;

/** Words that are something else than what the list has for them: may is no month, and any depends on its sentence. */
const NOT_FROM_HERE = new Set(["any", "may", "march", "rock"]);

/** The word of the list that was typed: with an article, with a capital, or without its accents. */
function typedWord(typed: string, learnt: Listed): string {
  const { entries, letters } = all(learnt);
  const small = typed.toLowerCase();
  if (typed !== small && entries.has(typed) && nameMeant(typed, learnt) === typed) return typed; // Peru is no peru
  const known = entries.has(small) ? small : entries.has(typed) ? typed : "";
  if (known) return known;
  if (learnt === "pt") {
    // Económico and idéia are other ways to write it; se lembrar and lembrar are lembrar-se.
    const ways = [brazilian(small), pronounBehind(small), `${small}-se`, withoutSe(small)];
    const other = ways.find((way) => entries.has(way));
    if (other) return other;
  }
  const near = letters.get(lettersOf(typed, learnt)) ?? [];
  // An accent that was typed counts: donné is never donne.
  if (near.length !== 1) return "";
  if (near[0]!.toLowerCase() === small) return near[0]!; // noël, bd
  if (foldForSearch(typed) !== small.replace(/’/g, "'")) return "";
  const rank = wordRank(small, learnt);
  return rank === 0 || rank >= FAR_MORE_FREQUENT * (wordRank(near[0]!, learnt) || Infinity) ? near[0]! : "";
}

/** The forms of the list that were typed, those of the most frequent word first. */
function typedForms(typed: string): Form[] {
  const { forms, formLetters } = all("pt");
  const small = keyOf(typed);
  const near = foldForSearch(small) === small ? (formLetters.get(lettersOf(small, "pt")) ?? []) : [];
  const found = [plain(typed), small, brazilian(small), ...(near.length === 1 ? near : [])].map((word) => forms.get(word)).find(Boolean) ?? [];
  const rank = ({ entry }: Form) => wordRank(entry.word, "pt") || 20_000;
  return [...found].sort((a, b) => rank(a) - rank(b));
}

/** What forms mean is what their word does, in the same form: coisas, cosas; boa, buena. */
const meaningsOfForms = (forms: Form[], other: OwnLang): string[] => forms.flatMap((form) => form.entry[other].flatMap((one) => inForm(one, form, other)?.term ?? []));

function fromForm(typed: string, other: OwnLang, isNoun: boolean): CommonAnswer | null {
  const all = typedForms(typed);
  // A judia is somebody, and judia alone also an adjective.
  const forms = isNoun ? [...all.filter(({ entry }) => entry.pos === "noun"), ...all.filter(({ entry }) => entry.pos !== "noun")] : all;
  const meanings = [...new Set(meaningsOfForms(forms, other))];
  if (meanings.length === 0) return null;
  const noun = nounOfForm(forms[0]!);
  return { word: forms[0]!.word, gender: noun.gender, af: commonFacts(noun, "learnt"), ipa: ipaOfForm(forms[0]!), meanings: meanings.map((term) => ({ term, context: "" })) };
}

function fromLearnt(typed: string, other: OwnLang, learnt: Listed): CommonAnswer | null {
  const whole = typedWord(typed, learnt);
  const article = stripLeadingArticle(typed, learnt, true);
  const bare = article.stripped && !keepsItsArticle(typed, learnt) ? article.word : typed;
  const word = whole || (bare === typed ? "" : typedWord(bare, learnt));
  if (!word) return learnt === "pt" ? fromForm(bare, other, bare !== typed) : null;
  let entries = commonEntries(word, learnt);
  // La livre is the pound: the noun of that gender comes first.
  if (!whole) {
    const nouns = entries.filter((entry) => entry.pos === "noun" && (!article.gender || entry.gender === article.gender || entry.epicene));
    entries = [...nouns, ...entries.filter((entry) => !nouns.includes(entry))];
  }
  const first = entries[0]!;
  const meanings = new Map<string, string>();
  for (const entry of entries) {
    // Which word this is, when it is not the one everybody thinks of: la livre, le devoir.
    const context = entries.length > 1 && entry.pos === "noun" && entry.gender && !entry.pluralOnly ? withArticle(entry.word, learnt, entry.gender, "definite") : "";
    for (const { term } of entry[other]) if (!meanings.has(term)) meanings.set(term, context);
  }
  // Seca is the drought, and also the feminine of seco.
  const forms = learnt === "pt" ? typedForms(word).filter((form) => form.entry.word !== word) : [];
  for (const term of meaningsOfForms(forms, other)) if (!meanings.has(term)) meanings.set(term, "");
  return { word, gender: first.gender, af: commonFacts(first, "learnt"), ipa: first.ipa, meanings: [...meanings].map(([term, context]) => ({ term, context })) };
}

const place = ({ entry, place }: Said<CommonWord>, learnt: Listed) => [place, wordRank(entry.word, learnt) || 20_000] as const;

/** What was typed as the list writes it. In Portuguese it may lack its accents (arbol), or be written as in America (color). */
function saidAs(typed: string, lang: OwnLang, learnt: Listed): string {
  const { said, saidForms, saidLetters } = all(learnt);
  const key = keyOf(typed);
  if (learnt === "fr" || said[lang].has(key)) return key;
  const near = foldForSearch(key) === key ? (saidLetters[lang].get(key) ?? []).filter((one) => one !== key) : [];
  const rank = (word: string) => wordRank(word, lang) || 20_000;
  // Ingles is the plural of ingle, and hardly ever meant.
  if (saidForms[lang].has(key)) return near.find((one) => said[lang].has(one) && rank(one) < rank(key)) ?? key;
  if (near.length === 1) return near[0]!;
  const there = british(key);
  return lang === "en" && (said.en.has(there) || saidForms.en.has(there)) ? there : key;
}

/** Llama and works are rather forms of a verb, which the lists of the other languages have as such: the dictionary knows of which. */
const isVerbForm = (word: string, lang: OwnLang) => (["fr", "es", "en"] as const).some((other) => other !== lang && firstTranslation(word, lang, other) === "");

/** The translation that was checked by hand; "" for a form of a verb, undefined for a word that is not among them. */
const checkedFor = (word: string, lang: OwnLang, learnt: Listed) => firstTranslation(word, lang, learnt) ?? (learnt === "pt" && isVerbForm(word, lang) ? "" : undefined);
/** An English noun that is not rather a verb: things, and not looks. */
const isRatherNoun = (word: string) => englishEntries(word).find(({ pos }) => pos === "noun" || pos === "verb")?.pos !== "verb";

/** The Portuguese forms that mean a plural or a feminine: coisas for cosas and things, boa for buena. */
function formsFor(asked: string, lang: OwnLang, whole: boolean): SaidForm[] {
  if (checkedFor(asked, lang, "pt") === "") return [];
  const rank = ({ form }: SaidForm) => wordRank(form.entry.word, "pt") || 20_000;
  return (all("pt").saidForms[lang].get(asked) ?? [])
    .filter(({ form, base }) => (whole || form.entry.pos === "noun") && (lang === "es" || isRatherNoun(base)))
    .sort((a, b) => a.place - b.place || rank(a) - rank(b));
}

function toForm(asked: string, typed: string, lang: OwnLang, whole: boolean): CommonAnswer | null {
  const found = formsFor(asked, lang, whole);
  const checked = firstTranslation(asked, lang, "pt");
  if (found.length === 0) {
    // Else is mais. What gender a Spanish noun has only the dictionary knows.
    const known = checked ? commonEntries(checked, "pt") : [];
    if (!checked || known.length === 0 || (lang === "es" && known[0]!.pos === "noun")) return null;
    return { word: asked, gender: "", ipa: "", meanings: [{ term: checked, context: "" }] };
  }
  const terms = [...new Set([...(checked ? [checked] : []), ...found.map(({ form }) => form.word)])];
  const own = (found.find(({ form }) => form.word === terms[0]) ?? found[0]!).meaning;
  return {
    word: lang === "en" && british(keyOf(typed)) !== keyOf(typed) ? keyOf(typed) : own.term,
    gender: own.gender, af: lang === "es" ? commonFacts(own, "other") : undefined, ipa: "",
    meanings: terms.map((term) => ({ term, context: "" })),
  };
}

/** The words whose translation this is: those that usually mean it first, the most frequent of them before the others. */
function toLearnt(typed: string, lang: OwnLang, learnt: Listed, loose: boolean): CommonAnswer | null {
  if (lang === "en" && learnt === "fr" && NOT_FROM_HERE.has(typed)) return null;
  const { said } = all(learnt);
  const verb = lang === "en" ? /^to\s+(\S.*)$/i.exec(typed)?.[1] : undefined;
  const article = stripLeadingArticle(typed, lang, true);
  const whole = said[lang].has(saidAs(typed, lang, learnt));
  const bare = article.stripped && !keepsItsArticle(typed, lang) ? article.word : typed;
  const asked = saidAs(whole ? typed : (verb ?? bare), lang, learnt);
  if (learnt === "pt" && !verb && !said[lang].has(asked)) return toForm(asked, bare, lang, bare === typed);
  const checked = checkedFor(whole || !verb ? asked : keyOf(typed), lang, learnt);
  if (checked === "") return null; // a form of a verb
  const found = (said[lang].get(asked) ?? [])
    .filter(({ entry }) => whole || entry.pos === (verb ? "verb" : "noun"))
    .map((one) => ({ one, order: place(one, learnt) }))
    .sort((a, b) => a.order[0] - b.order[0] || a.order[1] - b.order[1])
    .map(({ one }) => one);
  // The dictionaries know less of Portuguese than the list does.
  if (found.length === 0 || (!loose && learnt === "fr" && !checked && found[0]!.place > 0)) return null;
  // Judía is a bean, and also the feminine of judío.
  const forms = learnt === "pt" && !verb ? formsFor(asked, lang, whole) : [];
  const terms = [...new Set([...(checked ? [checked] : []), ...found.map(({ entry }) => entry.word), ...forms.map(({ form }) => form.word)])];
  const first = found.find(({ entry }) => entry.word === terms[0]) ?? found[0]!;
  const own = first.entry[lang][first.place]!;
  const american = learnt === "pt" && lang === "en" && british(keyOf(bare)) !== keyOf(bare);
  return {
    word: verb && !whole ? `to ${plain(verb).toLowerCase()}` : american ? keyOf(bare) : own.term,
    gender: own.gender, af: lang === "es" ? commonFacts(own, "other") : undefined, ipa: "",
    meanings: terms.map((term) => ({ term, context: "" })),
  };
}

/**
 * What the list answers to a word as it was typed; null when it is not in it. From Spanish or English it only answers
 * when a word usually means that; `loose` also takes the others, for when the dictionary cannot be asked.
 */
export function commonLookup(typed: string, mode: Mode, loose = false): CommonAnswer | null {
  const { source, target } = MODE_LANGS[mode];
  const text = plain(typed);
  if (!text) return null;
  const learnt = learntLang(mode);
  const answer = learnt === "en" ? englishLookup(text, source, loose) : source === learnt ? fromLearnt(text, target as OwnLang, learnt) : toLearnt(text, source as OwnLang, learnt, loose);
  // The apostrophe stays as it was typed: aujourd'hui.
  return answer && !/’/.test(typed) ? { ...answer, word: answer.word.replace(/’/g, "'") } : answer;
}
