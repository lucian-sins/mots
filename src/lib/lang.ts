/** Language, direction, gender and article-mode vocabulary shared across the app. */

/** "pt" is always the Portuguese of Brazil. */
export type Lang = "es" | "fr" | "en" | "pt";
/** The languages that can be learnt here: French and Portuguese, and English for people who speak Spanish. */
export type LearntLang = "fr" | "en" | "pt";
/** The languages the people who learn here speak: the ones of the interface. */
export type OwnLang = "es" | "en";
/** Deck directions. One side is the language being learnt, the other one the learner's own (Spanish or English). */
export type Mode = "esfr" | "fres" | "enfr" | "fren" | "esen" | "enes" | "espt" | "ptes" | "enpt" | "pten";
export type Gender = "" | "m" | "f";
export type ArticleMode = "none" | "definite" | "indefinite";

export const MODE_LANGS: Record<Mode, { source: Lang; target: Lang }> = {
  esfr: { source: "es", target: "fr" },
  fres: { source: "fr", target: "es" },
  enfr: { source: "en", target: "fr" },
  fren: { source: "fr", target: "en" },
  esen: { source: "es", target: "en" },
  enes: { source: "en", target: "es" },
  espt: { source: "es", target: "pt" },
  ptes: { source: "pt", target: "es" },
  enpt: { source: "en", target: "pt" },
  pten: { source: "pt", target: "en" },
};

export const MODES: Mode[] = ["fres", "esfr", "fren", "enfr", "enes", "esen", "ptes", "espt", "pten", "enpt"];

export const LEARNT_LANGS: readonly LearntLang[] = ["fr", "en", "pt"];

/** The languages someone can start here: nobody learns their own. */
export const learnable = (own: OwnLang): LearntLang[] => LEARNT_LANGS.filter((lang) => lang !== own);

/** The same for the two languages of a card. English is learnt only next to Spanish: with the others it is the learner's own. */
export const learntOf = (one: Lang, other: Lang): LearntLang =>
  one === "fr" || other === "fr" ? "fr" : one === "pt" || other === "pt" ? "pt" : "en";

/** The language a deck teaches. */
export const learntLang = (mode: Mode): LearntLang => learntOf(MODE_LANGS[mode].source, MODE_LANGS[mode].target);

/** The deck direction for a pair of languages, with the word being learnt on the front. English is only learnt from Spanish. */
export const modeOf = (learnt: LearntLang, other: OwnLang): Mode => (learnt === "en" ? "enes" : `${learnt}${other}`);

/** What a new deck shows in front of its nouns: le and la, o and a are half of the word; the says nothing. */
export const defaultArticles = (mode: Mode): ArticleMode => (learntLang(mode) === "en" ? "none" : "definite");

/** SQL: the language learnt with the deck direction in `column` (the same as `learntLang`). */
export const learntSql = (column: string): string =>
  `CASE WHEN ${column} IN ('esen', 'enes') THEN 'en' WHEN ${column} IN ('espt', 'ptes', 'enpt', 'pten') THEN 'pt' ELSE 'fr' END`;

/** The learner's own language in a deck (Spanish or English). Stored in the *_es columns; the *_fr ones hold the language being learnt. */
export function otherLang(mode: Mode): OwnLang {
  const { source, target } = MODE_LANGS[mode];
  return (source === learntLang(mode) ? target : source) as OwnLang;
}

/** True when the word being learnt is on the front of the card. */
export function learntIsSource(mode: Mode): boolean {
  return MODE_LANGS[mode].source === learntLang(mode);
}

/** The same pair of languages the other way round (Español → Français ⇄ Français → Español). */
export function flipMode(mode: Mode): Mode {
  const { source, target } = MODE_LANGS[mode];
  return `${target}${source}` as Mode;
}

export const LANG_NAMES: Record<Lang, string> = { es: "Spanish", fr: "French", en: "English", pt: "Brazilian Portuguese" };

export const MODE_LABELS: Record<Mode, string> = {
  esfr: "Español → Français",
  fres: "Français → Español",
  enfr: "English → Français",
  fren: "Français → English",
  esen: "Español → English",
  enes: "English → Español",
  espt: "Español → Português",
  ptes: "Português → Español",
  enpt: "English → Português",
  pten: "Português → English",
};

export const ARTICLE_MODES: ArticleMode[] = ["none", "definite", "indefinite"];

export function isMode(value: unknown): value is Mode {
  return typeof value === "string" && Object.hasOwn(MODE_LANGS, value);
}

export function isLearntLang(value: unknown): value is LearntLang {
  return value === "fr" || value === "en" || value === "pt";
}

export function isLang(value: unknown): value is Lang {
  return value === "es" || value === "fr" || value === "en" || value === "pt";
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
