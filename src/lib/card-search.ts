/** Instant card filtering for the deck page: accents, articles and spacing are forgiving. */

import { foldForSearch } from "./fold";

export interface SearchableCard {
  text: string;
  answer: string;
  plural?: string;
  femForm?: string;
  note?: string;
}

/** What a search looks for: the letters anywhere in the card, or only the words that begin with them. */
export type SearchMatch = "contains" | "starts";

/** French/Spanish/English leading articles (l' takes no space; the rest take whitespace). */
const LEADING_ARTICLE = /^(?:l'|(?:les|le|la|los|las|unos|unas|une|un|el|the|an|a)\s+)/;
/** What stands before a verb: people look for "laver", not for "se laver". */
const LEADING_PARTICLE = /^(?:s'|(?:se|to)\s+)/;

/** Fold (case, accents, œ/æ, apostrophes, spaces), then drop a leading article. */
export function normalizeForSearch(s: string): string {
  return foldForSearch(s).replace(LEADING_ARTICLE, "").trim();
}

interface SearchIndex {
  /** Every text of the card, for "contains". */
  texts: string[];
  /** What the card can be looked up by from its first letter, for "starts". */
  words: string[];
}

/** Folding every card again for each letter typed would be slow in a big deck: it is done once per card. */
const indexes = new WeakMap<SearchableCard, SearchIndex>();

const filled = (fields: (string | undefined)[]) => fields.filter((field): field is string => typeof field === "string" && field !== "");

/** Each translation of "en, dentro de" on its own, with and without what may stand before the word. Notes in brackets do not count. */
function beginnings(field: string): string[] {
  return foldForSearch(field.replace(/\([^()]*\)/g, " "))
    .split(/\s*[,;/]\s*/)
    .flatMap((entry) => {
      const word = entry.replace(LEADING_ARTICLE, "");
      return [entry, word, word.replace(LEADING_PARTICLE, "")];
    })
    .filter(Boolean);
}

function indexOf(card: SearchableCard): SearchIndex {
  let index = indexes.get(card);
  if (!index) {
    const words = filled([card.text, card.answer, card.plural, card.femForm]);
    index = {
      texts: [...words, ...filled([card.note])].map(normalizeForSearch),
      words: [...new Set(words.flatMap(beginnings))],
    };
    indexes.set(card, index);
  }
  return index;
}

/** True when the (normalized) query appears in the card text, answer, plural, feminine form or note. */
export function matchesCard(card: SearchableCard, query: string): boolean {
  const q = normalizeForSearch(query ?? "");
  return !q || indexOf(card).texts.some((text) => text.includes(q));
}

/** 0: the very word; 1: begins with it; 2: a word inside does; 3: somewhere else. -1: not found. */
function rank({ texts, words }: SearchIndex, q: string, match: SearchMatch): number {
  if (words.includes(q)) return 0;
  if (words.some((word) => word.startsWith(q))) return 1;
  if (match === "starts" || !texts.some((text) => text.includes(q))) return -1;
  return texts.some((text) => ` ${text.replace(/['-]/g, " ")}`.includes(` ${q}`)) ? 2 : 3;
}

/**
 * The cards a search finds, the closest first: "en" gives the card "en" before "encore", and both
 * before "comprendre". Cards that fit equally well keep the order of the deck.
 */
export function searchCards<T extends SearchableCard>(cards: readonly T[], query: string, match: SearchMatch = "contains"): T[] {
  const q = normalizeForSearch(query ?? "");
  if (!q) return [...cards];
  return cards
    .map((card) => ({ card, at: rank(indexOf(card), q, match) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)
    .map(({ card }) => card);
}
