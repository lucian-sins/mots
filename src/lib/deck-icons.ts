/**
 * The hand-drawn deck icons: original line art on the same 24px grid, 1.75
 * stroke and round caps as `components/ui/icons.tsx`.
 *
 * A deck stores either one emoji or `icon:<key>` in the existing `decks.emoji`
 * column, so no schema change is needed. Labels live in the i18n dictionaries
 * (`deckUi.iconNames`); this module must not import them, because it ships in
 * every client chunk that draws a deck tile.
 */

import { ICON_SET_PREFIX, iconSetSrc, parseIconSet, type IconSetKey } from "./icon-set";

export const DECK_ICONS = {
  speech: {
    path: "M5 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8.5L7 19.5V16H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM6.5 12.5l2-5 2 5M7.3 10.8h2.4M15 9.4a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2zM16.6 9.4v3.1",
  },
  book: {
    path: "M12 6.5C10 4.8 7 4.5 4 5v12.5c3-.5 6-.2 8 1.5 2-1.7 5-2 8-1.5V5c-3-.5-6-.2-8 1.5zM12 6.5v12.5M6.5 8.6c1.1-.1 2.2 0 3.2.3M6.5 11.6c1.1-.1 2.2 0 3.2.3M17.5 8.6c-1.1-.1-2.2 0-3.2.3M17.5 11.6c-1.1-.1-2.2 0-3.2.3",
  },
  notebook: {
    path: "M5.5 4.5h7a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-7A2 2 0 0 1 3.5 17.5V6.5a2 2 0 0 1 2-2zM7 4.5v15M9.5 9h2M9.5 12.5h2M15 15l5-5 1.5 1.5-5 5-2 .5.5-2zM18.5 11.5l1.5 1.5",
  },
  flashcards: {
    path: "M7.5 4.5h11a1 1 0 0 1 1 1V16M4.5 7.5h11a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1zM7.5 12h5.5M7.5 15.5h3.5",
  },
  ear: {
    path: "M5.5 9.5a4 4 0 1 1 7.5 2.2c-.6 1.1-1.6 1.5-1.9 2.7-.3 1.1-.2 2.3-1 3.2-1.1 1.3-3.1 1.1-3.7-.5M7.5 10.5a2 2 0 0 1 4 .4c0 1.1-1.1 1.5-1.6 2.4M16.5 8.5a4.3 4.3 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 10",
  },
  mic: {
    path: "M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5M8.5 20.5h7",
  },
  pencil: {
    path: "M4.5 19.5l1-4.2L15.8 5a1.3 1.3 0 0 1 1.9 0l1.3 1.3a1.3 1.3 0 0 1 0 1.9L8.7 18.5l-4.2 1zM14 6.8l3.2 3.2M5.5 15.3l3.2 3.2",
  },
  chat: {
    path: "M15 8V6a2 2 0 0 0-2-2H5.5a2 2 0 0 0-2 2v4.5a2 2 0 0 0 2 2H6V15l2.5-2.5M12 9.5h6.5a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H18v3l-3.5-3H12a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2z",
  },
  globe: {
    path: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.4 2.3 3.7 5.2 3.7 8.5s-1.3 6.2-3.7 8.5c-2.4-2.3-3.7-5.2-3.7-8.5S9.6 5.8 12 3.5z",
  },
  croissant: {
    path: "M3.5 15.5C2.5 11.5 4.3 7.7 7.5 6.1 9 5.3 10.5 5.5 12 6.3c1.5-.8 3-1 4.5-.2 3.2 1.6 5 5.4 4 9.4-1.2-1.8-3.4-2.4-5.2-1.2-1 .7-2.2 1.2-3.3 1.2s-2.3-.5-3.3-1.2c-1.8-1.2-4-.6-5.2 1.2zM8.5 7c-.5 2.4-.2 4.7.8 6.5M15.5 7c.5 2.4.2 4.7-.8 6.5M12 6.3V12",
  },
  cafe: {
    path: "M5 9h12v4.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M4 20h13M8.5 3.5c-.8 1.2.8 1.8 0 3M12 3.5c-.8 1.2.8 1.8 0 3",
  },
  ticket: {
    path: "M4 6.5h16a1 1 0 0 1 1 1v2.2a2.3 2.3 0 0 0 0 4.6v2.2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.2a2.3 2.3 0 0 0 0-4.6V7.5a1 1 0 0 1 1-1zM15 7v1.3M15 10.1v1.7M15 13.8v1.7M15 17.2V18.5M6.5 10.5h4.5M6.5 13.5h3",
  },
  home: {
    path: "M3.5 11.5L12 4l8.5 7.5M5.5 10v9.5h13V10M9.5 19.5v-5h5v5",
  },
  cutlery: {
    path: "M6.5 3.5v4.5a2.5 2.5 0 0 0 5 0V3.5M9 3.5v5M9 10.5v10M17 3.5c2 1.5 3.2 4 3.2 6.5 0 2-1.3 3.5-3.2 4V20.5M17 3.5c-1.4 1.4-2.2 3.3-2.2 5.3 0 2.1.7 3.9 2.2 5.2",
  },
  music: {
    path: "M9 17.5V6.5l10-2V16M6.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM16.5 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
  },
  star: {
    path: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
  },
  accent: {
    path: "M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8.8 13.2h6.4M15.2 13.2a3.2 3.2 0 1 0-1.1 2.45M12.2 7.5l2.3-2.4",
  },
  bulb: {
    path: "M8.7 13.8a5.2 5.2 0 1 1 6.6 0c-.5.5-.8 1.1-.8 1.8V17h-5v-1.4c0-.7-.3-1.3-.8-1.8zM9.8 19.2h4.4M10.8 21h2.4",
  },
} as const;

export type DeckIconKey = keyof typeof DECK_ICONS;

export const DECK_ICON_KEYS = Object.keys(DECK_ICONS) as DeckIconKey[];

export const DECK_ICON_PREFIX = "icon:";

export function deckIconValue(key: DeckIconKey): string {
  return `${DECK_ICON_PREFIX}${key}`;
}

export function isDeckIconKey(value: unknown): value is DeckIconKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(DECK_ICONS, value);
}

/** The icon behind a stored `icon:<key>` value, or null for an emoji / unknown value. */
export function parseDeckIcon(value: string): { key: DeckIconKey; path: string } | null {
  if (!value.startsWith(DECK_ICON_PREFIX)) return null;
  const key = value.slice(DECK_ICON_PREFIX.length);
  return isDeckIconKey(key) ? { key, path: DECK_ICONS[key].path } : null;
}

export * from "./icon-set";

export type ResolvedIcon =
  | { kind: "image"; key: IconSetKey; src: string }
  | { kind: "line"; key: DeckIconKey; path: string }
  | { kind: "emoji"; text: string };

/**
 * What a stored value draws: an illustrated icon (`img:<key>`), an old line icon
 * (`icon:<key>`), or an emoji; null for '' and for an unknown `img:` / `icon:` key.
 */
export function resolveIcon(value: string): ResolvedIcon | null {
  const text = value.trim();
  if (!text) return null;
  const set = parseIconSet(text);
  if (set) return { kind: "image", key: set, src: iconSetSrc(set) };
  const line = parseDeckIcon(text);
  if (line) return { kind: "line", key: line.key, path: line.path };
  if (text.startsWith(ICON_SET_PREFIX) || text.startsWith(DECK_ICON_PREFIX)) return null;
  return { kind: "emoji", text };
}

/** The emoji to put in front of a plain-text label (an <option>), or '' when the value is an icon image. */
export function emojiPrefix(value: string): string {
  const icon = resolveIcon(value);
  return icon?.kind === "emoji" ? `${icon.text} ` : "";
}
