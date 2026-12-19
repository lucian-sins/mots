/** Gender-aware articles for French and Spanish, shown next to single words. */

import type { ArticleMode, Gender, Lang } from "./lang";

/** French: vowel or mute-h starts take l' — except words with an aspirated h. */
const FRENCH_ELISION = /^[aeiouyàâäéèêëîïôöùûüÿœæh]/i;

/**
 * Common French words whose initial h is "aspiré": no elision, no liaison
 * (le héros, la honte, le hibou). Derived forms share the property
 * (hauteur, hâtif…), so we also match these stems as prefixes.
 */
const H_ASPIRE_WORDS = new Set([
  "hache", "haie", "haillon", "haine", "haïr", "hall", "halle", "halte", "hamac", "hamburger",
  "hameau", "hamster", "hanche", "handball", "handicap", "hangar", "hanneton", "hanter", "happer",
  "harceler", "hardi", "hareng", "hargne", "haricot", "harnais", "harpe", "hasard", "hâte", "hausse",
  "haut", "haute", "hauteur", "havre", "hennir", "hérisson", "hernie", "héron", "héros", "hêtre",
  "heurter", "hibou", "hic", "hideux", "hiérarchie", "hippie", "hisser", "hobby", "hockey", "hollande",
  "homard", "hongrie", "honte", "hoquet", "hors", "hotte", "houblon", "houle", "housse", "houx",
  "hublot", "huer", "huit", "huitième", "hurler", "hutte", "hyène",
]);

/** Stems whose derivatives are also aspirated (haut → hauteur, honte → honteux). */
const H_ASPIRE_STEMS = ["haut", "hont", "hasard", "hâti", "hard", "hiérarch", "hurl", "hach", "harcel"];

export function hasAspiratedH(word: string): boolean {
  const first = word.trim().toLowerCase().split(/[\s-]/)[0] ?? "";
  if (!first.startsWith("h")) return false;
  if (H_ASPIRE_WORDS.has(first)) return true;
  // plural forms: héros is invariable, but hiboux / haricots
  if (H_ASPIRE_WORDS.has(first.replace(/(x|s)$/, ""))) return true;
  return H_ASPIRE_STEMS.some((stem) => first.startsWith(stem));
}

export function articleFor(word: string, lang: Lang, gender: Gender, mode: ArticleMode): string {
  if (mode === "none" || gender === "") return "";
  if (lang === "fr") {
    if (mode === "definite") {
      if (FRENCH_ELISION.test(word) && !hasAspiratedH(word)) return "l'";
      return gender === "m" ? "le" : "la";
    }
    return gender === "m" ? "un" : "une";
  }
  // Spanish
  if (mode === "definite") return gender === "m" ? "el" : "la";
  return gender === "m" ? "un" : "una";
}

/** e.g. withArticle("gato", "es", "m", "definite") -> "el gato". */
export function withArticle(
  word: string,
  lang: Lang,
  gender: Gender,
  mode: ArticleMode,
): string {
  const article = articleFor(word, lang, gender, mode);
  if (!article) return word;
  return article.endsWith("'") ? `${article}${word}` : `${article} ${word}`;
}

export function articleModeLabel(mode: ArticleMode): string {
  switch (mode) {
    case "definite":
      return "Definite (le/la · el/la)";
    case "indefinite":
      return "Indefinite (un/une · un/una)";
    default:
      return "No articles";
  }
}

/** Article and word separately, so the article can be coloured by gender. */
export function articleParts(
  word: string,
  lang: Lang,
  gender: Gender,
  mode: ArticleMode,
): { article: string; joiner: string; word: string } {
  const article = articleFor(word, lang, gender, mode);
  return { article, joiner: article && !article.endsWith("'") ? " " : "", word };
}

/** CSS class for a grammatical gender ("g-m" / "g-f"), empty when unknown. */
export function genderClass(gender: Gender): string {
  return gender ? `g-${gender}` : "";
}
