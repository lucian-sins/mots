/**
 * The hand-drawn deck icons: original line art on the same 24px grid, 1.75
 * stroke and round caps as `components/ui/icons.tsx`.
 *
 * A deck stores either one emoji or `icon:<key>` in the existing `decks.emoji`
 * column, so no schema change is needed. Labels live in the i18n dictionaries
 * and are re-exported here in both languages.
 */

import { es } from "../i18n/es";
import { en } from "../i18n/en";

export const DECK_ICONS = {
  speech: {
    path: "M5 4.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6.5L8 19v-3.5H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 14l1.7-5 1.7 5M7.6 12.4h2.2M16.7 10.6a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 0 0 0-3.8zM18.6 10.6v3.8",
    label_es: es.deckUi.iconNames.speech,
    label_en: en.deckUi.iconNames.speech,
  },
  book: {
    path: "M12 6.5C10 4.8 7 4.5 4 5v12.5c3-.5 6-.2 8 1.5 2-1.7 5-2 8-1.5V5c-3-.5-6-.2-8 1.5zM12 6.5v12.5M6.5 8.6c1.1-.1 2.2 0 3.2.3M6.5 11.6c1.1-.1 2.2 0 3.2.3M17.5 8.6c-1.1-.1-2.2 0-3.2.3M17.5 11.6c-1.1-.1-2.2 0-3.2.3",
    label_es: es.deckUi.iconNames.book,
    label_en: en.deckUi.iconNames.book,
  },
  notebook: {
    path: "M5.5 4.5h7a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5h-7A2 2 0 0 1 3.5 17.5V6.5a2 2 0 0 1 2-2zM7 4.5v15M9.5 9h2M9.5 12.5h2M15 15l5-5 1.5 1.5-5 5-2 .5.5-2zM18.5 11.5l1.5 1.5",
    label_es: es.deckUi.iconNames.notebook,
    label_en: en.deckUi.iconNames.notebook,
  },
  flashcards: {
    path: "M7.5 4.5h11a1 1 0 0 1 1 1V16M4.5 7.5h11a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1zM7.5 12h5.5M7.5 15.5h3.5",
    label_es: es.deckUi.iconNames.flashcards,
    label_en: en.deckUi.iconNames.flashcards,
  },
  ear: {
    path: "M5.5 9.5a4 4 0 1 1 7.5 2.2c-.6 1.1-1.6 1.5-1.9 2.7-.3 1.1-.2 2.3-1 3.2-1.1 1.3-3.1 1.1-3.7-.5M7.5 10.5a2 2 0 0 1 4 .4c0 1.1-1.1 1.5-1.6 2.4M16.5 8.5a4.3 4.3 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 10",
    label_es: es.deckUi.iconNames.ear,
    label_en: en.deckUi.iconNames.ear,
  },
  mic: {
    path: "M12 3.5a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0v-5a3 3 0 0 0-3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5M8.5 20.5h7",
    label_es: es.deckUi.iconNames.mic,
    label_en: en.deckUi.iconNames.mic,
  },
  pencil: {
    path: "M4.5 19.5l1-4.2L15.8 5a1.3 1.3 0 0 1 1.9 0l1.3 1.3a1.3 1.3 0 0 1 0 1.9L8.7 18.5l-4.2 1zM14 6.8l3.2 3.2M5.5 15.3l3.2 3.2",
    label_es: es.deckUi.iconNames.pencil,
    label_en: en.deckUi.iconNames.pencil,
  },
  chat: {
    path: "M5 4.5h9a1.5 1.5 0 0 1 1.5 1.5v5.5A1.5 1.5 0 0 1 14 13h-6l-3.2 2.7V13H5a1.5 1.5 0 0 1-1.5-1.5V6A1.5 1.5 0 0 1 5 4.5zM12 10.5h7a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 1-1.5 1.5h-.5v2.7L15.7 18.5H12a1.5 1.5 0 0 1-1.5-1.5v-5a1.5 1.5 0 0 1 1.5-1.5z",
    label_es: es.deckUi.iconNames.chat,
    label_en: en.deckUi.iconNames.chat,
  },
  globe: {
    path: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c2.4 2.3 3.7 5.2 3.7 8.5s-1.3 6.2-3.7 8.5c-2.4-2.3-3.7-5.2-3.7-8.5S9.6 5.8 12 3.5z",
    label_es: es.deckUi.iconNames.globe,
    label_en: en.deckUi.iconNames.globe,
  },
  croissant: {
    path: "M3.5 15.5C2.5 11.5 4.3 7.7 7.5 6.1 9 5.3 10.5 5.5 12 6.3c1.5-.8 3-1 4.5-.2 3.2 1.6 5 5.4 4 9.4-1.2-1.8-3.4-2.4-5.2-1.2-1 .7-2.2 1.2-3.3 1.2s-2.3-.5-3.3-1.2c-1.8-1.2-4-.6-5.2 1.2zM8.5 7c-.5 2.4-.2 4.7.8 6.5M15.5 7c.5 2.4.2 4.7-.8 6.5M12 6.3V12",
    label_es: es.deckUi.iconNames.croissant,
    label_en: en.deckUi.iconNames.croissant,
  },
  cafe: {
    path: "M5 9h12v4.5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V9zM17 10.5h1.5a2.5 2.5 0 0 1 0 5H17M4 20h13M8.5 3.5c-.8 1.2.8 1.8 0 3M12 3.5c-.8 1.2.8 1.8 0 3",
    label_es: es.deckUi.iconNames.cafe,
    label_en: en.deckUi.iconNames.cafe,
  },
  ticket: {
    path: "M4 6.5h16a1 1 0 0 1 1 1v2.2a2.3 2.3 0 0 0 0 4.6v2.2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.2a2.3 2.3 0 0 0 0-4.6V7.5a1 1 0 0 1 1-1zM15 7v1.3M15 10.1v1.7M15 13.8v1.7M15 17.2V18.5M6.5 10.5h4.5M6.5 13.5h3",
    label_es: es.deckUi.iconNames.ticket,
    label_en: en.deckUi.iconNames.ticket,
  },
  home: {
    path: "M3.5 11.5L12 4l8.5 7.5M5.5 10v9.5h13V10M9.5 19.5v-5h5v5",
    label_es: es.deckUi.iconNames.home,
    label_en: en.deckUi.iconNames.home,
  },
  cutlery: {
    path: "M6.5 3.5v4.5a2.5 2.5 0 0 0 5 0V3.5M9 3.5v5M9 10.5v10M17 3.5c2 1.5 3.2 4 3.2 6.5 0 2-1.3 3.5-3.2 4V20.5M17 3.5c-1.4 1.4-2.2 3.3-2.2 5.3 0 2.1.7 3.9 2.2 5.2",
    label_es: es.deckUi.iconNames.cutlery,
    label_en: en.deckUi.iconNames.cutlery,
  },
  music: {
    path: "M9 17.5V6.5l10-2V16M6.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM16.5 18.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z",
    label_es: es.deckUi.iconNames.music,
    label_en: en.deckUi.iconNames.music,
  },
  star: {
    path: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z",
    label_es: es.deckUi.iconNames.star,
    label_en: en.deckUi.iconNames.star,
  },
  accent: {
    path: "M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM8.8 13.2h6.4M15.2 13.2a3.2 3.2 0 1 0-1.1 2.45M12.2 7.5l2.3-2.4",
    label_es: es.deckUi.iconNames.accent,
    label_en: en.deckUi.iconNames.accent,
  },
  bulb: {
    path: "M8.7 13.8a5.2 5.2 0 1 1 6.6 0c-.5.5-.8 1.1-.8 1.8V17h-5v-1.4c0-.7-.3-1.3-.8-1.8zM9.8 19.2h4.4M10.8 21h2.4",
    label_es: es.deckUi.iconNames.bulb,
    label_en: en.deckUi.iconNames.bulb,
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
