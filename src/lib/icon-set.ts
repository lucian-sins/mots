/**
 * The illustrated icon set (`public/icons/set/<key>.webp`, built by
 * `scripts/build-art.mjs`) used for decks, groups and classes.
 *
 * Stored in the existing `decks.emoji` / `groups.emoji` columns as `img:<key>`
 * (not `icon:<key>`: the legacy line-art icons already own that prefix and share
 * the keys `globe`, `croissant`, `cafe` and `bulb`, which must keep rendering as
 * before). Labels live in the i18n dictionaries (`icons.names`); this module
 * must not import them, because it ships in every client chunk that draws a tile.
 */

import { DRAWN } from "./drawn.ts";

export const ICON_SET_KEYS = [
  "book-open",
  "books",
  "pen",
  "croissant",
  "coffee",
  "baguette",
  "beret",
  "bubbles",
  "globe",
  "bicycle",
  "cafe",
  "bulb",
  "sparkles",
  "headphones",
  "glasses",
  "map",
] as const;

export type IconSetKey = (typeof ICON_SET_KEYS)[number];

export const ICON_SET_PREFIX = "img:";

/** Defaults when the user does not pick one. */
export const DEFAULT_DECK_ICON: IconSetKey = "book-open";
export const DEFAULT_GROUP_ICON: IconSetKey = "bubbles";
export const DEFAULT_CLASS_ICON: IconSetKey = "books";

export function isIconSetKey(value: unknown): value is IconSetKey {
  return typeof value === "string" && (ICON_SET_KEYS as readonly string[]).includes(value);
}

export function iconSetValue(key: IconSetKey): string {
  return `${ICON_SET_PREFIX}${key}`;
}

/** The illustrated icon behind a stored `img:<key>` value, or null. */
export function parseIconSet(value: string): IconSetKey | null {
  if (!value.startsWith(ICON_SET_PREFIX)) return null;
  const key = value.slice(ICON_SET_PREFIX.length);
  return isIconSetKey(key) ? key : null;
}

export function iconSetSrc(key: IconSetKey): string {
  return `/icons/set/${key}.webp${DRAWN}`;
}

/**
 * Clean an icon / emoji for a group or class: a known `img:<key>` is kept as is,
 * any other `img:` / `icon:` value (unknown key, or a deck-only line icon) becomes
 * '' and anything else is a legacy emoji, cut at 2 graphemes as before.
 */
export function sanitizeGroupIcon(raw: unknown): string {
  const text = typeof raw === "string" ? raw.trim() : "";
  if (text.startsWith(ICON_SET_PREFIX)) return parseIconSet(text) ? text : "";
  if (text.startsWith("icon:")) return "";
  return [...text].slice(0, 2).join("");
}
