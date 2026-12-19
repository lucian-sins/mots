/** Gender-aware articles for French and Spanish, shown next to single words. */

import type { ArticleMode, Gender, Lang } from "./lang";

/** French: vowel or mute-h starts take l' (approximation for aspirated h). */
const FRENCH_ELISION = /^[aeiouyàâäéèêëîïôöùûüÿœæh]/i;

export function articleFor(word: string, lang: Lang, gender: Gender, mode: ArticleMode): string {
  if (mode === "none" || gender === "") return "";
  if (lang === "fr") {
    if (mode === "definite") {
      if (FRENCH_ELISION.test(word)) return "l'";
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
