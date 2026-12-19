/** Language, direction, gender and article-mode vocabulary shared across the app. */

export type Lang = "es" | "fr";
export type Mode = "esfr" | "fres";
export type Gender = "" | "m" | "f";
export type ArticleMode = "none" | "definite" | "indefinite";

export const MODE_LANGS: Record<Mode, { source: Lang; target: Lang }> = {
  esfr: { source: "es", target: "fr" },
  fres: { source: "fr", target: "es" },
};

export const LANG_NAMES: Record<Lang, string> = { es: "Spanish", fr: "French" };

export const MODE_LABELS: Record<Mode, string> = {
  esfr: "Español → Français",
  fres: "Français → Español",
};

export const ARTICLE_MODES: ArticleMode[] = ["none", "definite", "indefinite"];

export function isMode(value: unknown): value is Mode {
  return value === "esfr" || value === "fres";
}

export function isLang(value: unknown): value is Lang {
  return value === "es" || value === "fr";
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
