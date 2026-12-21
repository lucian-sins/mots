/** Instant card filtering for the deck page: accents, articles and spacing are forgiving. */

export interface SearchableCard {
  text: string;
  answer: string;
  plural?: string;
  femForm?: string;
  note?: string;
}

/** French/Spanish/English leading articles (l' takes no space; the rest take whitespace). */
const LEADING_ARTICLE = /^(?:l'|(?:les|le|la|los|las|unos|unas|une|un|el|the|an|a)\s+)/;

/** Lowercase, strip accents/diacritics, drop a leading article and collapse spaces. */
export function normalizeForSearch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(LEADING_ARTICLE, "")
    .trim();
}

/** True when the (normalized) query appears in the card text, answer, plural, feminine form or note. */
export function matchesCard(card: SearchableCard, query: string): boolean {
  const q = normalizeForSearch(query ?? "");
  if (!q) return true;
  return [card.text, card.answer, card.plural, card.femForm, card.note].some(
    (field) => typeof field === "string" && normalizeForSearch(field).includes(q),
  );
}
