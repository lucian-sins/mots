/**
 * Deck identity: the colour palette, the derived colour and initial, and the
 * validation of the user-chosen emoji / colour / description.
 *
 * A deck stores a colour *key* (not a hex) so the palette can be retuned.
 * Decks with no stored colour get one derived from their id, so old decks look
 * varied and stable without any backfill.
 */

import { parseDeckIcon } from "./deck-icons";
import { parseIconSet } from "./icon-set";

export const DECK_COLORS = {
  terracotta: "#c4553d",
  amber: "#c98a2b",
  olive: "#7d8a3a",
  sage: "#5f7a61",
  teal: "#3f8079",
  slate: "#5b6b7a",
  mauve: "#8a5a7c",
  umber: "#7a5a43",
} as const;

export type DeckColorKey = keyof typeof DECK_COLORS;

/** The palette keys in display order. */
export const DECK_COLOR_KEYS = Object.keys(DECK_COLORS) as DeckColorKey[];

export const MAX_DECK_DESCRIPTION = 120;

/** Longest emoji sequence we accept in UTF-16 units (a four-person ZWJ family with skin tones is 19). */
const MAX_EMOJI_UNITS = 32;

export function isDeckColor(value: unknown): value is DeckColorKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(DECK_COLORS, value);
}

/** FNV-1a: small, stable across runtimes, spreads similar ids well. */
function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** The colour key shown for a deck: the stored one, else derived from the id. */
export function deckColorFor(deck: { id: string; color?: string | null }): DeckColorKey {
  if (isDeckColor(deck.color)) return deck.color;
  return DECK_COLOR_KEYS[hashString(deck.id) % DECK_COLOR_KEYS.length];
}

export function deckColorHex(key: DeckColorKey): string {
  return DECK_COLORS[key];
}

/** The letter shown on the tile when the deck has no emoji: first letter or digit of the name, upper-cased. */
export function deckInitial(name: string): string {
  const match = name.match(/[\p{L}\p{N}]/u);
  if (!match) return "?";
  return match[0].toLocaleUpperCase().charAt(0) || "?";
}

/**
 * The tint / ink rules, written in terms of `--deck-c` so they are ready to
 * assign to CSS custom properties:
 *  - tint: 16% colour on white (never a full-saturation fill) + a 1px ring at 28%;
 *  - wash: 14% behind the deck page header;
 *  - ink:  initials and glyphs. The raw colour is never used as text on paper
 *          (amber 2.75:1, olive 3.53:1, terracotta 4.17:1), so it is mixed 60%
 *          into the ink colour.
 */
export const DECK_TINT_RULES = {
  tint: "color-mix(in srgb, var(--deck-c) 16%, white)",
  ring: "color-mix(in srgb, var(--deck-c) 28%, transparent)",
  wash: "color-mix(in srgb, var(--deck-c) 14%, white)",
  ink: "color-mix(in srgb, var(--deck-c) 60%, var(--color-ink))",
} as const;

/** Custom properties for one colour key: spread them on an element's `style`. */
export function deckColorVars(key: DeckColorKey): Record<string, string> {
  return {
    "--deck-c": DECK_COLORS[key],
    "--deck-tint": DECK_TINT_RULES.tint,
    "--deck-ring": DECK_TINT_RULES.ring,
    "--deck-wash": DECK_TINT_RULES.wash,
    "--deck-ink": DECK_TINT_RULES.ink,
  };
}

/** The same custom properties as a `style="…"` string (for .astro attributes). */
export function deckColorStyle(key: DeckColorKey): string {
  return Object.entries(deckColorVars(key))
    .map(([name, value]) => `${name}:${value}`)
    .join(";");
}

// -- validation -----------------------------------------------------------------

const PICTOGRAPHIC = /\p{Extended_Pictographic}/u;
const REGIONAL_INDICATOR_PAIR = /^\p{Regional_Indicator}{2}$/u;
const KEYCAP = /^[0-9#*]\uFE0F?\u20E3$/u;

function graphemes(value: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value), (part) => part.segment);
  }
  return Array.from(value);
}

/** True for a single emoji (one grapheme that is pictographic, a flag or a keycap) — letters and digits are not emoji. */
export function isSingleEmoji(value: string): boolean {
  if (!value || value.length > MAX_EMOJI_UNITS) return false;
  const parts = graphemes(value);
  if (parts.length !== 1) return false;
  return PICTOGRAPHIC.test(value) || REGIONAL_INDICATOR_PAIR.test(value) || KEYCAP.test(value);
}

/** True for a drawn deck icon (`icon:<key>`) or an illustrated one (`img:<key>`). */
export function isDeckIconValue(value: string): boolean {
  return parseDeckIcon(value) !== null || parseIconSet(value) !== null;
}

export interface DeckIdentity {
  emoji: string;
  /** A palette key, or '' for "auto". */
  color: DeckColorKey | "";
  description: string;
}

export interface DeckIdentityResult {
  /** Only the fields that were given (undefined = leave unchanged). */
  value: Partial<DeckIdentity>;
  /** Set when the emoji was given but is not exactly one emoji; `value.emoji` is then left out. */
  error: "emoji" | null;
}

/**
 * Validate the identity fields of a deck.
 *  - emoji: '' (none), exactly one emoji grapheme, `icon:<key>` for a known line icon, or `img:<key>` for a known illustrated one; anything else is an error;
 *  - color: a palette key, otherwise '' (auto);
 *  - description: whitespace collapsed, trimmed, cut at 120 characters.
 */
export function normalizeDeckIdentity(input: {
  emoji?: unknown;
  color?: unknown;
  description?: unknown;
}): DeckIdentityResult {
  const value: Partial<DeckIdentity> = {};
  let error: DeckIdentityResult["error"] = null;

  if (input.emoji !== undefined && input.emoji !== null) {
    const emoji = typeof input.emoji === "string" ? input.emoji.trim() : null;
    if (emoji !== null && (emoji === "" || isSingleEmoji(emoji) || isDeckIconValue(emoji))) value.emoji = emoji;
    else error = "emoji";
  }

  if (input.color !== undefined && input.color !== null) {
    const color = typeof input.color === "string" ? input.color.trim().toLowerCase() : "";
    value.color = isDeckColor(color) ? color : "";
  }

  if (input.description !== undefined && input.description !== null) {
    const text = typeof input.description === "string" ? input.description : "";
    value.description = Array.from(text.replace(/\s+/g, " ").trim())
      .slice(0, MAX_DECK_DESCRIPTION)
      .join("")
      .trim();
  }

  return { value, error };
}
