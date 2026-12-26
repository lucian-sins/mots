/**
 * Flags for the languages the app talks about. The artwork lives once, in
 * the hidden SVG sprite in `layouts/Base.astro` (`<symbol id="flag-fr|es|en|pt">`);
 * `Flag.astro` and `Flag.tsx` only reference it with `<use>`. This module holds
 * the shared, framework-free parts: sizes, symbol ids and the aria rules.
 */

import type { Lang } from "./lang";

export type FlagLang = Lang;

export const FLAG_LANGS: readonly FlagLang[] = ["fr", "es", "en", "pt"];

/** Allowed widths in px (the height is 2/3 of the width). */
export const FLAG_SIZES = [16, 20, 24, 28, 36, 40, 64] as const;
export type FlagSize = (typeof FLAG_SIZES)[number];
export const DEFAULT_FLAG_SIZE: FlagSize = 20;

/** Snap any number to the nearest allowed size (so a size always has a CSS class). */
export function flagSize(width: number | undefined): FlagSize {
  if (width === undefined || !Number.isFinite(width)) return DEFAULT_FLAG_SIZE;
  return FLAG_SIZES.reduce((best, size) => (Math.abs(size - width) < Math.abs(best - width) ? size : best));
}

/** Id of the sprite symbol for a language. */
export function flagSymbolId(lang: FlagLang): string {
  return `flag-${lang}`;
}

export interface FlagA11y {
  role?: "img";
  "aria-label"?: string;
  "aria-hidden"?: "true";
}

/**
 * A flag always sits next to a text label, so by default it is decorative
 * (`aria-hidden`). Only when the caller gives an accessible `name` — a flag with
 * no adjacent text — does it become `role="img"` with that label.
 */
export function flagA11y(name?: string): FlagA11y {
  const label = name?.trim();
  return label ? { role: "img", "aria-label": label } : { "aria-hidden": "true" };
}

/** CSS classes for the wrapper span. */
export function flagClass(size?: number, extra?: string): string {
  return ["flag", `flag-${flagSize(size)}`, extra].filter(Boolean).join(" ");
}

/** Language names shown on the UI-language switch, always in their own language. */
export const NATIVE_NAMES: Record<FlagLang, string> = { fr: "Français", es: "Español", en: "English", pt: "Português" };
