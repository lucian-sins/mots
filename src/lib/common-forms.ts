/**
 * The plurals and the feminines of the words in our Portuguese list, which have no line of their own: coisas, boa, boas.
 * With them cosas, buena and things are answered from the list as well, each with the same form of its translation. For
 * French the dictionaries do this; of Portuguese they know too little.
 */

import { englishPlural } from "./common-english";
import type { CommonWord } from "./common-words";
import type { OwnLang } from "./lang";
import { spanishFeminine, spanishPlural } from "./plurals";
import type { CommonMeaning, Noun } from "./word-list";

export interface Form {
  /** The word it is a form of. */
  entry: CommonWord;
  word: string;
  feminine: boolean;
  plural: boolean;
}

/** The word that changed for the feminine takes the plural: cheio de si, cheia de si, cheias de si. */
function severalOf(feminine: string, masculine: string, plural: string): string {
  if (feminine === masculine) return plural; // contente, contentes
  const own = masculine.split(" ");
  return feminine.split(" ").map((word, at) => (word === own[at] ? word : `${word}s`)).join(" ");
}

/**
 * The forms of a word, also those that are the word itself: lápis is lápices too, and contente is contenta. `hasOwnLine`
 * says that the feminine of a noun is in the list itself, with its own meanings: mulher, vizinha.
 */
export function formsOfWord(entry: CommonWord, hasOwnLine: (word: string) => boolean): Form[] {
  const { word, plural, partners: [partner = ""] } = entry;
  const feminine = entry.gender === "f" || (entry.pos !== "adj" && (partner === word || hasOwnLine(partner))) ? "" : partner;
  return [
    { entry, word: plural, feminine: false, plural: true },
    { entry, word: feminine, feminine: true, plural: false },
    { entry, word: feminine && plural && severalOf(feminine, word, plural), feminine: true, plural: true },
  ].filter((form) => form.word !== "");
}

export const pluralOfForm = ({ entry, feminine, plural, word }: Form): string => (feminine && !plural && entry.plural ? severalOf(word, entry.word, entry.plural) : "");

export const nounOfForm = ({ entry, feminine, plural }: Form): Noun =>
  entry.pos === "noun"
    ? { gender: feminine ? "f" : entry.gender, epicene: entry.epicene, pluralOnly: plural || entry.pluralOnly }
    : { gender: "", epicene: false, pluralOnly: false };

/** Coisas sounds like coisa with an s behind it. Of other endings, and of nova, the sound is not certain. */
export const ipaOfForm = ({ entry, feminine, plural, word }: Form): string =>
  plural && !feminine && word === `${entry.word}s` && /[aeiouɐɔɛẽĩõũ]$/.test(entry.ipa) ? `${entry.ipa}s` : "";

/** What a word means in the same form: cosa, cosas; bueno, buena. Undefined where that is not certain. */
export function inForm(meaning: CommonMeaning, { entry, feminine, plural }: Form, other: OwnLang): CommonMeaning | undefined {
  const noun = entry.pos === "noun";
  if (other === "en") {
    const term = noun && plural ? englishPlural(meaning.term) : meaning.term;
    return term ? { ...meaning, term } : undefined;
  }
  // Faldas azul claro, ropa de colores.
  if (/^(?:amarillo|azul|gris|marrón|rojo|rosa|verde) (?:claro|oscuro|marino)$|^(?:al?|con|de|del|en|para|por|sin) /.test(meaning.term)) return noun ? undefined : meaning;
  const one = feminine && !meaning.epicene && meaning.gender !== "f" ? spanishFeminine(meaning.term) : meaning.term;
  const term = one && plural && !meaning.pluralOnly ? spanishPlural(one) : one;
  if (!term) return undefined;
  return { term, gender: noun && feminine && meaning.gender ? "f" : meaning.gender, epicene: meaning.epicene, pluralOnly: noun && (plural || meaning.pluralOnly) };
}
