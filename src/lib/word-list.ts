/**
 * What our word lists share, those of French and Portuguese (common-words.ts) and the English one (common-english.ts):
 * how a line is read, and what the lists tell the lookup and the cards. All of it stays on the server.
 */

import { AF_EPICENE, AF_OTHER_EPICENE, AF_OTHER_PLURAL, AF_PLURAL_ONLY, AF_VERIFIED } from "./articles";
import type { Gender } from "./lang";

export interface Noun {
  gender: Gender;
  /** One form for both genders: un/une élève. */
  epicene: boolean;
  /** Only used in the plural: les vacances. An English noun without a or an: trousers, advice. */
  pluralOnly: boolean;
}

export interface CommonMeaning extends Noun {
  term: string;
}

export interface CommonDetails extends Noun {
  pos: string;
  hAspire: boolean;
  /** "" also when it is the word itself: le bras. */
  plural: string;
  /** The feminine of an adjective or of a noun: "" for a word that is feminine itself. */
  femForm: string;
  /** Only of the word being learnt. */
  ipa: string;
  af?: number;
}

export interface CommonAnswer {
  /** The word as the list writes it: école for ecole and l'école. */
  word: string;
  gender: Gender;
  af?: number;
  ipa: string;
  /** What each one means, and for a word that is two words, which one it is (la livre, to book). */
  meanings: { term: string; context: string }[];
}

/** The place of a meaning in the entry it belongs to: 0 for the usual one. */
export interface Said<Entry> {
  entry: Entry;
  place: number;
  /** What the list has in another form: casarse, of casarse con; zapatos, of zapato. */
  form?: { said: string; plural: boolean };
}

export const plain = (word: string) => word.normalize("NFC").replace(/['`´]/g, "’").replace(/\s+/g, " ").trim();
export const keyOf = (term: string) => plain(term).toLowerCase();

/** m, f, mf, mp, fp; "" for all that is no noun. */
export const nounOf = (mark: string): Noun => {
  const gender = mark.replace("p", "");
  return { gender: gender === "m" || gender === "f" ? gender : "", epicene: gender === "mf", pluralOnly: mark.endsWith("p") };
};

/** "libro m,libra f" and, of all that is no noun, "hablar,decir". */
export const meaningsOf = (field: string, isNoun: boolean): CommonMeaning[] =>
  field.split(",").map((said) => {
    const [, term = said, mark = ""] = (isNoun && /^(.+) (mf|mp|fp|m|f)$/.exec(said)) || [];
    return { term, ...nounOf(mark) };
  });

/** "maximums,(maxima)": the forms to learn, and in brackets those that are right too. */
export function formsOf(field: string): [string[], string[]] {
  const forms = field ? field.split(",") : [];
  return [forms.filter((form) => !form.startsWith("(")), forms.filter((form) => form.startsWith("(")).map((form) => form.slice(1, -1))];
}

export function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const values = map.get(key);
  if (values) values.push(value);
  else map.set(key, [value]);
}

/** The article facts of a noun, as in WordInfo: none for all other words. */
export function commonFacts(noun: Noun, side: "learnt" | "other"): number | undefined {
  if (!noun.gender && !noun.epicene && !noun.pluralOnly) return undefined;
  const [plural, both] = side === "learnt" ? [AF_PLURAL_ONLY, AF_EPICENE] : [AF_OTHER_PLURAL, AF_OTHER_EPICENE];
  return AF_VERIFIED | (noun.pluralOnly ? plural : 0) | (noun.epicene ? both : 0);
}
