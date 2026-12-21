/** Gender-aware articles for French and Spanish (plus the/a/an for English), shown next to single words. */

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

/** Spanish feminine nouns whose first letter is also a letter name keep la/una (la a, la hache). */
const SPANISH_LETTER_NAMES = new Set(["a", "alfa", "hache"]);

function syllableCount(word: string): number {
  const isVowel = (ch: string) => "aeiouüáéíóú".includes(ch);
  const isStrong = (ch: string) => "aeoáéó".includes(ch);
  const isWeak = (ch: string) => "iuüíú".includes(ch);
  let count = 0;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (!isVowel(ch)) continue;
    const prev = i > 0 ? word[i - 1] : "";
    if (!isVowel(prev)) {
      count += 1;
      continue;
    }
    // Two strong vowels (aorta, área) open a new syllable; a weak vowel joins a diphthong.
    if (isStrong(ch) && isStrong(prev)) count += 1;
    else if (isWeak(ch) && isWeak(prev)) count += 1;
  }
  return count;
}

/** Spanish uses el/un before feminine singular nouns with stressed initial a-/ha- (el agua, el hacha). */
function spanishTakesEl(word: string): boolean {
  const raw = word.trim();
  if (!raw || /^\p{Lu}/u.test(raw)) return false; // proper names keep la/una (la Ana)
  const lower = raw.toLowerCase();
  if (SPANISH_LETTER_NAMES.has(lower)) return false;
  const body = lower.startsWith("h") ? lower.slice(1) : lower;
  if (!body.startsWith("a") && !body.startsWith("á")) return false;
  if (body.startsWith("á")) return true;
  if (/[áéíóú]/.test(body.slice(1))) return false; // stress is marked on a later syllable
  const syllables = syllableCount(body);
  if (syllables <= 1) return true;
  const llana = /[aeiouáéíóúüns]$/.test(body);
  return llana && syllables === 2;
}

/** English: "an" before a vowel sound (an apple, an hour), "a" otherwise (a university). */
export function englishIndefinite(word: string): string {
  const first = word.trim().toLowerCase().split(/[\s-]/)[0] ?? "";
  if (!first) return "a";
  if (/^(hour|honest|honou?r|heir)/.test(first)) return "an";
  if (/^(uni(?![mnd])|use|usu|uti|eu|one|once|ubiq)/.test(first)) return "a";
  return /^[aeiou]/.test(first) ? "an" : "a";
}

export function articleFor(word: string, lang: Lang, gender: Gender, mode: ArticleMode): string {
  if (mode === "none") return "";
  // English has no grammatical gender: the article never depends on it.
  if (lang === "en") return mode === "definite" ? "the" : englishIndefinite(word);
  if (gender === "") return "";
  if (lang === "fr") {
    if (mode === "definite") {
      if (FRENCH_ELISION.test(word) && !hasAspiratedH(word)) return "l'";
      return gender === "m" ? "le" : "la";
    }
    return gender === "m" ? "un" : "une";
  }
  // Spanish: feminine nouns with stressed initial a/ha take el/un (el agua, un hacha).
  if (gender === "f" && spanishTakesEl(word)) return mode === "definite" ? "el" : "un";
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
      return "Definite (le/la · el/la · the)";
    case "indefinite":
      return "Indefinite (un/une · un/una · a/an)";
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

/**
 * Does this word take an article? Nouns do; verbs, adjectives, adverbs, pronouns and
 * proper names never do. Cards without a part of speech follow the gender the user set.
 * The one rule behind every article shown in the app (old stored genders of verbs are ignored).
 */
export function showsArticle(card: { pos: string; gender: Gender }): boolean {
  return card.pos === "noun" || (card.pos === "" && card.gender !== "");
}

/** Gender the article hides (l'eau, el agua): shown as a small "m." / "f." tag. Empty when the article already tells. */
export function genderTag(word: string, lang: Lang, gender: Gender, mode: ArticleMode): Gender {
  if (lang === "en") return "";
  const article = articleFor(word, lang, gender, mode);
  if (!article) return "";
  const hidden = article === "l'" || (lang === "es" && gender === "f" && (article === "el" || article === "un"));
  return hidden ? gender : "";
}

/** How the games treat articles (per device): show them, require them for nouns, or hide them. */
export type GameArticles = "show" | "practice" | "hide";
