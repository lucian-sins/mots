/**
 * Parsing for the "add words" box: one word, a pasted list, or pairs such as
 * "le chat = el gato". Pure functions so they run on the client and in tests.
 */

import { keepsItsArticle } from "./articles";
import { type Gender, type Lang, MODE_LANGS, type Mode, learntLang } from "./lang";

export interface ParsedEntry {
  /** The word in the language the user typed in, without its article. */
  word: string;
  /** Gender read from a leading article ("la maison" → f), "" if unknown. */
  gender: Gender;
  /** Translation given on the same line, "" when it must be looked up. */
  translation: string;
  /** Gender of the translation, read from its article. */
  translationGender: Gender;
}

export const MAX_ENTRIES = 100;

const BULLET = /^\s*(?:[-*•·▪►✓]|\d{1,3}[.)-]|[a-z][.)])\s+/i;
// "=", tab, "|", ":", ";" or a dash with spaces around it. A bare hyphen is
// part of words like "arc-en-ciel", so it never splits.
const PAIR = /\t|\s*[=|:;→]\s*|\s+[-–—]\s+/;

const ARTICLES: Record<Lang, Array<[RegExp, Gender]>> = {
  fr: [
    [/^(?:le|un)\s+/i, "m"],
    [/^(?:la|une)\s+/i, "f"],
    [/^l['’]\s*/i, ""],
    [/^(?:les|des)\s+/i, ""],
  ],
  es: [
    [/^(?:el|un)\s+/i, "m"],
    [/^(?:la|una)\s+/i, "f"],
    [/^(?:los|unos)\s+/i, "m"],
    [/^(?:las|unas)\s+/i, "f"],
  ],
  // English has no grammatical gender: the article is dropped and says nothing.
  en: [[/^(?:the|an|a)\s+/i, ""]],
  pt: [
    [/^(?:o|um)\s+/i, "m"],
    [/^(?:a|uma)\s+/i, "f"],
    [/^(?:os|uns)\s+/i, "m"],
    [/^(?:as|umas)\s+/i, "f"],
  ],
};

/** Remove a leading article and report the gender it implies. */
export function stripArticle(phrase: string, lang: Lang): { word: string; gender: Gender } {
  const clean = phrase.trim();
  if (keepsItsArticle(clean, lang)) return { word: clean, gender: "" };
  for (const [pattern, gender] of ARTICLES[lang]) {
    const rest = clean.replace(pattern, "");
    // Keep a lone article ("la") as a word: it may be the note, not an article.
    if (rest !== clean && rest.trim()) return { word: rest.trim(), gender };
  }
  return { word: clean, gender: "" };
}

/** Gender markers written after the word: "maison (f)", "chat, m.", "livre [m]". */
function stripGenderMark(phrase: string): { word: string; gender: Gender } {
  const match = /^(.*?)[\s,]*[([]?\b(m|f|masc|fém|fem|nm|nf)\.?[)\]]?$/i.exec(phrase.trim());
  if (match && match[1] && match[1].trim()) {
    const g = match[2]!.toLowerCase();
    return { word: match[1].trim(), gender: g.startsWith("f") || g === "nf" ? "f" : "m" };
  }
  return { word: phrase.trim(), gender: "" };
}

function splitItems(input: string): string[] {
  const text = input.replace(/\r\n?/g, "\n").trim();
  if (!text) return [];
  if (text.includes("\n")) return text.split("\n");
  // One line: a comma list ("chat, chien, maison") unless it is a pair.
  const strongPair = /\t|=|\||:|→|\s[-–—]\s/.test(text);
  if (!strongPair && /[,;]/.test(text)) return text.split(/[,;]/);
  return [text];
}

/**
 * The language of the texts a deck takes words from: the one being learnt, or English where the front of the cards is
 * in it.
 */
export const harvestLang = (mode: Mode): Lang => (MODE_LANGS[mode].source === "en" ? "en" : learntLang(mode));

/**
 * Parse whatever the user typed or pasted. `typed` is the language of the
 * words on the left; the right side of a pair is the other language
 * (`other`: Spanish unless the deck is French ↔ English).
 */
export function parseEntries(input: string, typed: Lang, other: Lang = typed === "fr" ? "es" : "fr"): ParsedEntry[] {
  const seen = new Set<string>();
  const out: ParsedEntry[] = [];
  for (const raw of splitItems(input)) {
    const line = raw.replace(BULLET, "").trim();
    if (!line) continue;
    const [rawLeft = "", ...rest] = line.split(PAIR);
    const left = rawLeft.replace(/\s+/g, " ");
    const right = rest.join(" ").replace(/\s+/g, " ").trim();
    const marked = stripGenderMark(left);
    const main = stripArticle(marked.word, typed);
    const trans = stripArticle(right, other);
    const word = main.word.replace(/[.,;]+$/, "").trim();
    if (!word || word.length > 120) continue;
    const key = word.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      word,
      gender: main.gender || marked.gender,
      translation: trans.word.replace(/[.,;]+$/, "").trim(),
      translationGender: trans.gender,
    });
    if (out.length >= MAX_ENTRIES) break;
  }
  return out;
}

/** Does this input look like more than one word (so we show a preview list)? */
export function isList(input: string): boolean {
  return splitItems(input).filter((s) => s.trim()).length > 1;
}
