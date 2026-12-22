/**
 * Deck covers: eight illustrated scenes (`public/decks/covers/<key>.webp`) each
 * paired with a badge (`public/decks/badges/<key>.webp`), built by
 * `scripts/build-deck-covers.mjs`.
 *
 * A deck stores the key in `decks.cover` ('' = no cover: the deck keeps its
 * emoji / icon tile). The display names are proper names of the scenes and are
 * the same in every language, so they live here; the accessible labels and the
 * picker texts live in the i18n dictionaries. This module has no imports (the
 * build script imports it too) and ships in every client chunk that draws a tile.
 */

export const COVER_KEYS = [
  "cafe-matinal",
  "bibliotheque",
  "fenetre",
  "marche",
  "jardin",
  "bouquinistes",
  "atelier",
  "train",
] as const;

export type CoverKey = (typeof COVER_KEYS)[number];

/** French titles of the scenes (proper names, not translated). */
export const COVER_NAMES: Record<CoverKey, string> = {
  "cafe-matinal": "Café Matinal",
  bibliotheque: "La Bibliothèque",
  fenetre: "Fenêtre Parisienne",
  marche: "Le Marché",
  jardin: "Jardin Secret",
  bouquinistes: "Les Bouquinistes",
  atelier: "Atelier d'Écriture",
  train: "Voyage en Train",
};

/** The picker's "choose for me" value. It is never stored: the server turns it into a key. */
export const RANDOM_COVER = "random";

export function isCoverKey(value: unknown): value is CoverKey {
  return typeof value === "string" && (COVER_KEYS as readonly string[]).includes(value);
}

/** The scene at 1280 px wide (1280 × 800 originals, built by scripts/build-deck-covers-hd.mjs). */
export function coverSrc(key: CoverKey): string {
  return `/decks/covers/${key}.webp`;
}

/** The scene at 640 px wide (deck list cards, pickers). */
export function coverSrcSmall(key: CoverKey): string {
  return `/decks/covers/${key}-640.webp`;
}

export function coverSrcSet(key: CoverKey): string {
  return `${coverSrcSmall(key)} 640w, ${coverSrc(key)} 1280w`;
}

/** Intrinsic size of the scene files (both sizes keep this 16:10 ratio). */
export const COVER_WIDTH = 1280;
export const COVER_HEIGHT = 800;

/**
 * Horizontal framing of each scene on the card (CSS object-position x, in %): the card shows a
 * near-square window of the 16:10 picture, placed so the subject is whole, as in the design
 * templates (the café table and chair, the lamp and cards, the open window, …).
 */
export const COVER_FOCUS: Record<CoverKey, number> = {
  "cafe-matinal": 65,
  bibliotheque: 85,
  fenetre: 71,
  marche: 82,
  jardin: 32,
  bouquinistes: 26,
  atelier: 35,
  train: 50,
};

export function badgeSrc(key: CoverKey): string {
  return `/decks/badges/${key}.webp`;
}

export type CoverChoice =
  | { ok: true; value: CoverKey | typeof RANDOM_COVER | "" }
  | { ok: false };

/**
 * Validate a cover as posted by a client.
 *  - undefined / null / '' → `""` (nothing was chosen; callers decide: a new deck gets a random one, an edit leaves it alone);
 *  - "random" → "random";
 *  - a known key → that key;
 *  - anything else → not ok (the API answers 400).
 */
export function parseCoverChoice(input: unknown): CoverChoice {
  if (input === undefined || input === null) return { ok: true, value: "" };
  if (typeof input !== "string") return { ok: false };
  const text = input.trim();
  if (text === "") return { ok: true, value: "" };
  if (text === RANDOM_COVER) return { ok: true, value: RANDOM_COVER };
  return isCoverKey(text) ? { ok: true, value: text } : { ok: false };
}

/**
 * Pick uniformly among the covers used least by `inUse` (one entry per deck, ''
 * and unknown keys ignored), so eight decks get eight different covers before
 * any repeats. `rng` returns [0, 1); inject it in tests.
 */
export function pickLeastUsedCover(inUse: readonly string[], rng: () => number = Math.random): CoverKey {
  const counts = new Map<CoverKey, number>(COVER_KEYS.map((key) => [key, 0]));
  for (const key of inUse) if (isCoverKey(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  const least = Math.min(...counts.values());
  const pool = COVER_KEYS.filter((key) => counts.get(key) === least);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[index];
}
