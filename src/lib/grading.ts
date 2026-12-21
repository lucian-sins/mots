/**
 * Tolerant answer checking for the typing games.
 *
 *   exact        → correct
 *   accent / 1 typo → "almost" (graded Hard, the difference is highlighted)
 *   right word, wrong article/gender → "gender" (graded Hard, counted as a gender error)
 *   anything else → wrong (graded Again)
 */

export type Verdict = "correct" | "almost" | "gender" | "wrong";

const ARTICLES = /^(?:el|la|los|las|un|una|unos|unas|le|les|une|des|du|de la|l')\s*/;
/** English articles only apply to English answers: Spanish "a" and French "a" are not articles. */
const EN_ARTICLES = /^(?:the|an|a)\s+/;

function articlesFor(lang?: string): RegExp {
  return lang === "en" ? EN_ARTICLES : ARTICLES;
}

export function stripAccents(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

export function normalizeAnswer(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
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

const FEM_ARTICLES = new Set(["la", "une", "las", "unas"]);
const MASC_ARTICLES = new Set(["le", "un", "el", "los", "unos"]);

function articleGender(article: string): "m" | "f" | "" {
  if (FEM_ARTICLES.has(article)) return "f";
  if (MASC_ARTICLES.has(article)) return "m";
  return "";
}

/**
 * Compare a typed answer with the accepted answers (e.g. "chat", "le chat").
 * Several meanings can be separated by "/" or ";" or "," in the card.
 * With `requireArticle`, the right word without its article is only "almost".
 */
export function gradeAnswer(typed: string, accepted: string[], requireArticle = false, lang?: string): Verdict {
  const t = normalizeAnswer(typed);
  if (!t) return "wrong";
  const options = accepted
    .flatMap((answer) => answer.split(/\s*[/;]\s*/))
    .map(normalizeAnswer)
    .filter(Boolean);
  const typedBare = withoutArticle(t, lang);
  const typedArticle = articleOf(t, lang);

  let best: Verdict = "wrong";
  for (const option of options) {
    const bare = withoutArticle(option, lang);
    const article = articleOf(option, lang);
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
      if (a && b && a !== b) best = "gender";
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
