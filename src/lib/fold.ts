/**
 * One folding rule for every search in the app: case, accents and ligatures do not matter,
 * so "ecole", "ÉCOLE" and "école" are the same word, and "coeur" matches "cœur".
 */

/** Lowercase, strip accents, œ→oe, æ→ae, ß→ss, curly apostrophes → ', collapse spaces, trim. */
export function foldForSearch(s: string): string {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .replace(/ß/g, "ss")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`´]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** True when the folded needle appears in the folded haystack (an empty needle matches everything). */
export function foldIncludes(haystack: string, needle: string): boolean {
  const n = foldForSearch(needle);
  return !n || foldForSearch(haystack).includes(n);
}

/** True when the query (folded) appears in any of the fields (folded); an empty query matches. */
export function matchesAnyFolded(fields: readonly (string | null | undefined)[], query: string): boolean {
  const n = foldForSearch(query);
  return !n || fields.some((field) => typeof field === "string" && foldForSearch(field).includes(n));
}
