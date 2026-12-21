import type { Locale } from "../i18n";
import { otherLang, type Mode } from "./lang";

/** Direction tiles in display order: the UI language's two directions come first. */
export function directionsFor(uiLocale: Locale): Mode[] {
  return uiLocale === "en" ? ["enfr", "fren", "esfr", "fres"] : ["esfr", "fres", "enfr", "fren"];
}

/** French → the learner's language, used as the new-deck default. */
export function uiPairMode(uiLocale: Locale): Mode {
  return uiLocale === "en" ? "fren" : "fres";
}

/** Preselect the latest deck's direction when one exists, otherwise the UI language's pair. */
export function defaultDeckMode(uiLocale: Locale, latestMode?: Mode | null): Mode {
  return latestMode ?? uiPairMode(uiLocale);
}

/**
 * Offer the other interface language only when every own deck teaches it.
 * Mixed users (decks for both languages) and users without decks get null.
 */
export function offeredUiLocale(uiLocale: Locale, deckModes: Mode[]): Locale | null {
  if (deckModes.length === 0) return null;
  const target: Locale = uiLocale === "es" ? "en" : "es";
  return deckModes.every((mode) => otherLang(mode) === target) ? target : null;
}

/** localStorage key that remembers "keep the current interface" for one offered language. */
export function offerStorageKey(lang: Locale): string {
  return `mots-ui-lang-offer-${lang}`;
}
