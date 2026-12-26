/**
 * Tolerant answer checking for the typing games.
 *
 *   exact        → correct
 *   accent / 1 typo → "almost" (graded Hard, the difference is highlighted)
 *   right word, wrong article/gender → "gender" (graded Hard, counted as a gender error)
 *   anything else → wrong (graded Again)
 */

import { keepsItsArticle } from "./articles";
import { americanToo, british } from "./english";
import { isLang } from "./lang";
import { brazilian, pronounBehind, withoutSe } from "./portuguese";

export type Verdict = "correct" | "almost" | "gender" | "wrong";

/** Followed by a space: the la of "laver" is no article. */
const ARTICLES = /^(?:(?:el|la|los|las|un|una|unos|unas|le|les|une|des|du|de la)\s+|l'\s*)/;
/** English articles only apply to English answers: Spanish "a" and French "a" are not articles. */
const EN_ARTICLES = /^(?:the|an|a)\s+/;
/** The same for the short Portuguese ones: "o" is "or" in Spanish. */
const PT_ARTICLES = /^(?:os?|as?|uma?|uns|umas)\s+/;

function articlesFor(lang?: string): RegExp {
  return lang === "en" ? EN_ARTICLES : lang === "pt" ? PT_ARTICLES : ARTICLES;
}

/** Final "or" connector per language, and words after it that make "o" part of one expression ("o sea"). */
const OR_WORD: Record<string, string> = { es: "o", en: "or", fr: "ou", pt: "ou" };
const OR_NOT_SPLIT = /^(?:sea|seja|melhor|bien|else|otherwise|so|más|menos|mejor|less|more|better|plutôt|moins|plus)(?![\p{L}])/iu;

/**
 * The alternatives a card answer lists: "con, en colaboración con, en compañía de o junto con" →
 * ["con", "en colaboración con", "en compañía de", "junto con"]. Splits on , ; / | and on a final
 * " o " / " or " / " ou " (not "o sea", "or else", "ou bien"); drops "(formal)" notes and trailing
 * punctuation; trims and dedupes. A single expression ("pomme de terre") stays whole.
 */
export function acceptedAnswers(raw: string, lang?: string): string[] {
  const clean = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ");
  const connector = lang ? OR_WORD[lang] : undefined;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const part of clean.split(/[,;/|]/)) {
    let pieces = [part];
    if (connector) {
      const marker = ` ${connector} `;
      const at = part.toLowerCase().lastIndexOf(marker);
      if (at > 0 && !OR_NOT_SPLIT.test(part.slice(at + marker.length).trim())) {
        pieces = [part.slice(0, at), part.slice(at + marker.length)];
      }
    }
    for (const piece of pieces) {
      const item = piece.replace(/^[\s.!?¡¿:"«»]+|[\s.!?¡¿:"«»]+$/g, "").trim();
      const key = item.toLowerCase();
      if (item && !seen.has(key)) {
        seen.add(key);
        out.push(item);
      }
    }
  }
  return out;
}

export function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeAnswer(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    // Most keyboards have no œ: soeur is right.
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[’`´]/g, "'")
    .replace(/[.,;:!?¡¿"«»()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function articleOf(text: string, lang?: string): string {
  return (text.match(articlesFor(lang))?.[0] ?? "").trim();
}

function withoutArticle(text: string, lang?: string): string {
  return text.replace(articlesFor(lang), "");
}

/** An English verb is the same with its "to" and without: to wash, wash. Not so "to the left". */
const withoutTo = (text: string, lang?: string) => (lang === "en" ? text.replace(/^to (?!(?:the|an?|my|your) )(?=\S)/, "") : text);

/** Two ways to write a word are the same answer: colour, color; fato, facto. Brazilians say se lembrar for lembrar-se. */
const oneSpelling = (text: string, lang?: string) => (lang === "en" ? british(text) : lang === "pt" ? brazilian(pronounBehind(text)) : text);

/** Without its last word it is something else: dejar de, dejar. */
const NEEDS_ITS_END =
  /^(?:algo de|más de|menos de|nada de|de acuerdo con|en casa de|en cuanto a|frente a|gracias a|junto (?:a|con)|(?:acabar|dejar|hablar|ser|tratar) de|(?:dar|ponerse|saber|volver) a|(?:contar|dar|meterse|quedarse|salir) con)$/;

/** Spanish without the word that has to follow: casarse con, casarse; debajo de, debajo. Either one is right. */
export const openEnd = (text: string): string => (NEEDS_ITS_END.test(text) ? text : text.replace(/^(.{3,}) (?:a|de|con|en|por)$/, "$1"));

/** Les deux (both) is not deux (two): the article of such an expression belongs to the answer. */
const isExpression = (text: string, lang?: string) => isLang(lang) && keepsItsArticle(text, lang);

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const temp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = temp;
    }
  }
  return prev[b.length];
}

const FEM_ARTICLES = new Set(["la", "une", "las", "unas", "a", "as", "uma", "umas"]);
const MASC_ARTICLES = new Set(["le", "un", "el", "los", "unos", "o", "os", "um", "uns"]);

function articleGender(article: string): "m" | "f" | "" {
  if (FEM_ARTICLES.has(article)) return "f";
  if (MASC_ARTICLES.has(article)) return "m";
  return "";
}

/**
 * Compare a typed answer with the accepted answers (e.g. "chat", "le chat").
 * Several meanings in one entry ("con, junto con") are alternatives: any one is accepted (`acceptedAnswers`).
 * With `requireArticle`, the right word without its article is only "almost".
 */
export function gradeAnswer(typed: string, accepted: string[], requireArticle = false, lang?: string, noArticle = false): Verdict {
  const normal = (text: string) => oneSpelling(withoutTo(normalizeAnswer(text), lang), lang);
  let t = normal(typed);
  if (!t) return "wrong";
  // A word that takes no article (dans, avec, un verbe): the right word with a typed article is only "almost".
  if (noArticle && articleOf(t, lang) && !accepted.some((answer) => isExpression(normal(answer), lang))) {
    const bare = gradeAnswer(withoutArticle(t, lang), accepted, false, lang);
    return bare === "correct" || bare === "almost" ? "almost" : "wrong";
  }
  // Any listed alternative is enough; the whole gloss typed out in full is fine too.
  const options = [...new Set(accepted.flatMap((answer) => [...acceptedAnswers(answer, lang), answer]).map(normal).filter(Boolean))];
  if (lang === "en") options.push(...options.map(americanToo).filter(Boolean)); // tyre, tire
  if (lang === "es") {
    options.push(...options.map(openEnd));
    if (!options.includes(t) && options.includes(openEnd(t))) t = openEnd(t);
  }
  if (lang === "pt") {
    // Eu lembro and eu me lembro: many leave the pronoun out.
    options.push(...options.map(withoutSe).filter(Boolean));
    if (!options.includes(t) && options.includes(withoutSe(t))) t = withoutSe(t);
  }
  const typedBare = withoutArticle(t, lang);
  const typedArticle = articleOf(t, lang);

  // A word the list also gives with its article: a typed article must then be the right one.
  const withArticles = new Set(options.filter((o) => articleOf(o, lang)).map((o) => withoutArticle(o, lang)));

  let best: Verdict = "wrong";
  for (const option of options) {
    const bare = withoutArticle(option, lang);
    const article = articleOf(option, lang);
    if (t !== option && typedBare === bare && isExpression(option, lang)) {
      best = "almost";
      continue;
    }
    if (!article && typedArticle && withArticles.has(bare)) continue;
    if (t === option || (typedBare === bare && (!typedArticle || !article || typedArticle === article))) {
      if (requireArticle && article && !typedArticle) {
        best = "almost";
        continue;
      }
      return "correct";
    }
    if (typedBare === bare && typedArticle && article) {
      const a = articleGender(typedArticle);
      const b = articleGender(article);
      // "le homme" / "la arbre": the full definite article where the word elides it (or "l'chat" for "le chat").
      const elision = (typedArticle === "l'") !== (article === "l'") && [typedArticle, article].some((x) => x === "le" || x === "la");
      if (elision || (a && b && a !== b)) best = "gender";
      else return "correct";
      continue;
    }
    if (stripAccents(typedBare) === stripAccents(bare)) {
      if (best === "wrong") best = "almost";
      continue;
    }
    const tolerance = bare.length >= 5 ? 1 : 0;
    if (tolerance > 0 && levenshtein(stripAccents(typedBare), stripAccents(bare)) <= tolerance) {
      if (best === "wrong") best = "almost";
    }
  }
  return best;
}

/** The word was right but it takes no article: true when `typed` has one and the bare word is acceptable. */
export function articleNotAllowed(typed: string, accepted: string[], lang?: string): boolean {
  const t = normalizeAnswer(typed);
  return !!t && articleOf(t, lang) !== "" && gradeAnswer(withoutArticle(t, lang), accepted, false, lang) !== "wrong";
}

/** True when the typed answer starts with an article (le, la, l', el, un…). */
export function hasArticle(typed: string, lang?: string): boolean {
  return articleOf(normalizeAnswer(typed), lang) !== "";
}

/** Characters of `typed` that differ from `expected` (for highlighting), by index. */
export function diffIndexes(typed: string, expected: string): number[] {
  const out: number[] = [];
  const max = Math.max(typed.length, expected.length);
  for (let i = 0; i < max; i++) if (typed[i] !== expected[i]) out.push(i);
  return out;
}
