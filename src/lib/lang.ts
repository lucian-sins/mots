/** Language, direction, gender and article-mode vocabulary shared across the app. */

export type Lang = "es" | "fr" | "en";
/** Deck directions. French is always one side; the other side is Spanish or English. */
export type Mode = "esfr" | "fres" | "enfr" | "fren";
export type Gender = "" | "m" | "f";
export type ArticleMode = "none" | "definite" | "indefinite";

export const MODE_LANGS: Record<Mode, { source: Lang; target: Lang }> = {
  esfr: { source: "es", target: "fr" },
  fres: { source: "fr", target: "es" },
  enfr: { source: "en", target: "fr" },
  fren: { source: "fr", target: "en" },
};

export const MODES: Mode[] = ["fres", "esfr", "fren", "enfr"];

/** The non-French language of a deck (Spanish or English). Stored in the *_es columns. */
export function otherLang(mode: Mode): Exclude<Lang, "fr"> {
  const { source, target } = MODE_LANGS[mode];
  return (source === "fr" ? target : source) as Exclude<Lang, "fr">;
}

/** True when the French word is on the front of the card. */
export function frenchIsSource(mode: Mode): boolean {
  return MODE_LANGS[mode].source === "fr";
}

const FLIPPED: Record<Mode, Mode> = { esfr: "fres", fres: "esfr", enfr: "fren", fren: "enfr" };

/** The same pair of languages the other way round (Español → Français ⇄ Français → Español). */
export function flipMode(mode: Mode): Mode {
  return FLIPPED[mode];
}

export const LANG_NAMES: Record<Lang, string> = { es: "Spanish", fr: "French", en: "English" };

export const MODE_LABELS: Record<Mode, string> = {
  esfr: "Español → Français",
  fres: "Français → Español",
  enfr: "English → Français",
  fren: "Français → English",
};

export const ARTICLE_MODES: ArticleMode[] = ["none", "definite", "indefinite"];

export function isMode(value: unknown): value is Mode {
  return value === "esfr" || value === "fres" || value === "enfr" || value === "fren";
}

export function isLang(value: unknown): value is Lang {
  return value === "es" || value === "fr" || value === "en";
}

export function isArticleMode(value: unknown): value is ArticleMode {
  return value === "none" || value === "definite" || value === "indefinite";
}

/** Parse a gender coming from JSON or a form ("", "m", "f", or synonyms). null = invalid. */
export function parseGender(value: unknown): Gender | null {
  if (value === undefined || value === null) return "";
  const v = String(value).trim().toLowerCase();
  if (v === "" || v === "-") return "";
  if (["m", "masculine", "masc", "masculino", "masculin"].includes(v)) return "m";
  if (["f", "feminine", "fem", "femenino", "féminin", "feminin"].includes(v)) return "f";
  return null;
}

export function genderLabel(gender: Gender): string {
  return gender === "m" ? "masculine" : gender === "f" ? "feminine" : "";
}
