import type { Locale } from "../i18n";
import { flipMode, type LearntLang, modeOf, otherLang, type Mode } from "./lang";

/** The learner's own language → the one they learn: the direction a new deck starts with. */
export function defaultDeckMode(uiLocale: Locale, learnt: LearntLang): Mode {
  return flipMode(modeOf(learnt, uiLocale));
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
