/**
 * Deck covers: illustrated scenes (`public/decks/covers/<key>.webp`), eleven for every language and
 * five of its own for each language that can be learnt. Each has a badge
 * (`public/decks/badges/<key>.webp`) and a printed paper (`public/decks/papers/<key>.svg`), all
 * drawn by `scripts/build-art.mjs`. What moves in a scene is in `scene-life.ts`.
 *
 * A deck stores the key in `decks.cover` ('' = no cover: the deck keeps its
 * emoji / icon tile). The display names are proper names of the scenes and are
 * the same in every language, so they live here; the accessible labels and the
 * picker texts live in the i18n dictionaries. This module imports next to nothing (the
 * build script imports it too) and ships in every client chunk that draws a tile.
 */

import { DRAWN } from "./drawn.ts";
import type { LearntLang } from "./lang.ts";

export const COVER_KEYS = [
  "cafe-matinal",
  "bibliotheque",
  "fenetre",
  "marche",
  "jardin",
  "bouquinistes",
  "atelier",
  "train",
  "port",
  "montagne",
  "plage",
  "boulangerie",
  "montmartre",
  "cinema",
  "moulin",
  "montgolfiere",
  "london",
  "tea",
  "pier",
  "newyork",
  "diner",
  "rio",
  "salvador",
  "quiosque",
  "amazonia",
  "junina",
] as const;

export type CoverKey = (typeof COVER_KEYS)[number];

/** Titles of the scenes (proper names, not translated). */
export const COVER_NAMES: Record<CoverKey, string> = {
  "cafe-matinal": "Café Matinal",
  bibliotheque: "La Bibliothèque",
  fenetre: "Fenêtre Parisienne",
  marche: "Le Marché",
  jardin: "Jardin Secret",
  bouquinistes: "Les Bouquinistes",
  atelier: "Atelier d'Écriture",
  train: "Voyage en Train",
  port: "Le Vieux Port",
  montagne: "Chalet des Alpes",
  plage: "La Plage",
  boulangerie: "La Boulangerie",
  montmartre: "Escaliers de Montmartre",
  cinema: "Le Petit Cinéma",
  moulin: "Le Moulin",
  montgolfiere: "En Montgolfière",
  london: "London Street",
  tea: "Afternoon Tea",
  pier: "Seaside Pier",
  newyork: "New York Street",
  diner: "Desert Diner",
  rio: "Rio de Janeiro",
  salvador: "Pelourinho",
  quiosque: "Quiosque na Praia",
  amazonia: "Amazônia",
  junina: "Festa Junina",
};

/** Scenes that show one country at first sight: a deck of another language never gets them by chance. */
const SCENE_LANG: Partial<Record<CoverKey, "fr" | "en" | "pt">> = {
  fenetre: "fr", bouquinistes: "fr", montmartre: "fr", boulangerie: "fr", montgolfiere: "fr",
  london: "en", tea: "en", pier: "en", newyork: "en", diner: "en",
  rio: "pt", salvador: "pt", quiosque: "pt", amazonia: "pt", junina: "pt",
};

/** What a deck of `lang` can get: the scenes of every language and its own. */
export function scenesOf(lang: LearntLang): CoverKey[] {
  return COVER_KEYS.filter((key) => (SCENE_LANG[key] ?? lang) === lang);
}

/** The picker's "choose for me" value. It is never stored: the server turns it into a key. */
export const RANDOM_COVER = "random";

export function isCoverKey(value: unknown): value is CoverKey {
  return typeof value === "string" && (COVER_KEYS as readonly string[]).includes(value);
}

/** The scene at 1280 px wide (1280 × 800). Its subject stands in the middle: that is the part a card shows. */
export function coverSrc(key: CoverKey): string {
  return `/decks/covers/${key}.webp${DRAWN}`;
}

/** The scene at 640 px wide (deck list cards, pickers). */
export function coverSrcSmall(key: CoverKey): string {
  return `/decks/covers/${key}-640.webp${DRAWN}`;
}

export function coverSrcSet(key: CoverKey): string {
  return `${coverSrcSmall(key)} 640w, ${coverSrc(key)} 1280w`;
}

/** Intrinsic size of the scene files (both sizes keep this 16:10 ratio). */
export const COVER_WIDTH = 1280;
export const COVER_HEIGHT = 800;

export function badgeSrc(key: CoverKey): string {
  return `/decks/badges/${key}.webp${DRAWN}`;
}

/** The small repeating pattern of the scene, for the band behind the card on the deck's page. */
export function paperSrc(key: CoverKey): string {
  return `/decks/papers/${key}.svg${DRAWN}`;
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
 * and unknown keys ignored), so every cover is used once before any repeats. `rng` returns [0, 1); inject it in tests.
 */
export function pickLeastUsedCover(inUse: readonly string[], rng: () => number = Math.random, lang: LearntLang = "fr"): CoverKey {
  const scenes = scenesOf(lang);
  const counts = new Map<CoverKey, number>(scenes.map((key) => [key, 0]));
  for (const key of inUse) if (isCoverKey(key) && counts.has(key)) counts.set(key, counts.get(key)! + 1);
  const least = Math.min(...counts.values());
  const pool = scenes.filter((key) => counts.get(key) === least);
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)));
  return pool[index];
}
