/**
 * Built-in French spelling check for the group chat. The word list (src/data/fr-words.txt.gz,
 * built by scripts/build-fr-words.mjs from the Dicollecte dictionary, MPL-2.0) ships with the app:
 * chat text never leaves the server. Spelling only, no grammar.
 */

import { gunzipSync } from "node:zlib";
import wordsGz from "../data/fr-words";

export interface SpellIssue {
  word: string;
  /** Offsets in the checked text: text.slice(start, end) === word. */
  start: number;
  end: number;
  suggestions: string[];
}

export const MAX_SUGGESTIONS = 3;

interface Dictionary {
  words: Set<string>;
  /** Folded form (no accents, œ→oe) → the real words that fold to it. */
  folded: Map<string, string[]>;
  /** Words grouped by folded length and first folded letter, for the distance-2 scan. */
  buckets: Map<string, string[]>;
}

let loaded: Dictionary | null = null;

/** Lowercase, no accents, œ→oe, æ→ae, curly apostrophes → '. */
export function foldWord(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc]/g, "'");
}

function dictionary(): Dictionary {
  if (loaded) return loaded;
  const base64 = wordsGz;
  const list = gunzipSync(Buffer.from(base64, "base64")).toString("utf8").split("\n");
  const words = new Set(list);
  const folded = new Map<string, string[]>();
  const buckets = new Map<string, string[]>();
  for (const word of list) {
    const key = foldWord(word);
    const same = folded.get(key);
    if (same) same.push(word);
    else folded.set(key, [word]);
  }
  for (const key of folded.keys()) {
    const bucket = `${key.length}${key[0]}`;
    const entries = buckets.get(bucket);
    if (entries) entries.push(key);
    else buckets.set(bucket, [key]);
  }
  loaded = { words, folded, buckets };
  return loaded;
}

/** Load the dictionary now (the first check pays for it once per server instance). */
export function warmSpellDictionary(): void {
  dictionary();
}

export function isFrenchWord(word: string): boolean {
  return dictionary().words.has(word.toLowerCase().replace(/[’ʼ]/g, "'"));
}

// ---------------------------------------------------------------- tokenizing

/** Chat interjections and abbreviations that are not in a dictionary but are not mistakes. */
const INTERJECTIONS = new Set(
  ("mdr ptdr lol lool haha hahaha hihi hehe ok okay oki okk bisous bisou bsx bjr bsr slt cc stp svp pk pq tkt jsp jpp " +
    "oklm ouais ouaip yo wesh hey hello hi bye wow oups ouf pff pfff bah beh bof hum humm euh ben mouais nan yep yup " +
    "gg xd mdrr thx ty omg wtf idk btw asap ps nb pdf sms mms wifi email emails").split(" "),
);
const INTERJECTION_SHAPES = /^(?:(?:ha|he|hi|ho|hu)+h?|a?(?:ha)+h?|lo+l|mdr+|ptdr+|x+d+|ah+|oh+|eh+|ou?ps+|hmm+|hum+|euh+|pff+|wow+|o+k+|bi+sous?)$/;

const ELISION = /^(?:jusqu|lorsqu|puisqu|quoiqu|qu|[ldjncsmt])['’ʼ](?=\p{L})/iu;
const SKIP_RANGES = /(?:https?:\/\/|www\.)\S+|[^\s@]+@[^\s@]+\.[^\s@]+|@[\p{L}\p{N}_.-]+|#[\p{L}\p{N}_]+/giu;
const WORD = /[\p{L}\p{N}_][\p{L}\p{M}\p{N}_'’ʼ-]*/gu;
const SENTENCE_END = /[.!?…:\n¿¡]/;

/** True when `index` starts a sentence: first letter of the text, or after . ! ? … : or a line break. */
function atSentenceStart(text: string, index: number): boolean {
  for (let i = index - 1; i >= 0; i--) {
    const ch = text[i];
    if (/[\s"“”«»'‘’(\[*_-]/.test(ch) && ch !== "\n") continue;
    return SENTENCE_END.test(ch);
  }
  return true;
}

export interface Piece {
  /** The checked text (an elided article or a hyphen's neighbours are not part of it). */
  text: string;
  start: number;
  end: number;
  /** Raw chat token it came from (for the whole-compound check and the sentence-start rule). */
  sentenceStart: boolean;
}

/** The words of a message that deserve a spelling check, with elisions split off and hyphens kept whole. */
export function checkablePieces(text: string): Piece[] {
  const skipped: [number, number][] = [];
  for (const m of text.matchAll(SKIP_RANGES)) skipped.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  const pieces: Piece[] = [];
  for (const match of text.matchAll(WORD)) {
    let start = match.index ?? 0;
    if (skipped.some(([a, b]) => start >= a && start < b)) continue;
    let raw = match[0];
    if (/[\p{N}_]/u.test(raw)) continue; // numbers and words with digits
    const rawStart = start;
    // strip dangling hyphens and apostrophes ("bonjour-", "'salut")
    const lead = raw.match(/^['’ʼ-]+/)?.[0].length ?? 0;
    raw = raw.slice(lead);
    start += lead;
    raw = raw.replace(/['’ʼ-]+$/, "");
    if (!raw) continue;
    // Whole token known (aujourd'hui, peut-être, s'il): nothing to check.
    if (isFrenchWord(raw)) continue;
    for (let n = 0; n < 2; n++) {
      const elided = raw.match(ELISION);
      if (!elided) break;
      raw = raw.slice(elided[0].length);
      start += elided[0].length;
    }
    if (!raw) continue;
    pieces.push({ text: raw, start, end: start + raw.length, sentenceStart: start === rawStart && atSentenceStart(text, rawStart) });
  }
  return pieces;
}

function collapsedForms(word: string): string[] {
  return [word.replace(/(.)\1{2,}/g, "$1$1"), word.replace(/(.)\1{2,}/g, "$1")];
}

/** Letters of a word that count for the capital-letter rules. */
const hasUpper = (s: string) => s !== s.toLowerCase();

/** True when this word needs no check: names, short capitals, interjections, stretched words. */
function exempt(piece: Piece): boolean {
  const word = piece.text;
  const letters = word.replace(/[^\p{L}]/gu, "");
  if (letters.length <= 1) return true;
  const lower = word.toLowerCase().replace(/[’ʼ]/g, "'");
  if (letters === letters.toUpperCase() && letters.length <= 4) return true; // OK, SMS, USA
  if (INTERJECTIONS.has(lower) || INTERJECTION_SHAPES.test(lower)) return true;
  const capital = hasUpper(word);
  if (capital) {
    const allCaps = word === word.toUpperCase();
    // A capital inside a word (iPhone, McDo) or after the start of a sentence is a name.
    if (!allCaps && (!piece.sentenceStart || hasUpper(word.slice(1)))) return true;
  }
  return false;
}

// -------------------------------------------------------------- suggestions

const ALPHABET = "abcdefghijklmnopqrstuvwxyz'-".split("");

function edits1(word: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i <= word.length; i++) {
    const head = word.slice(0, i);
    const tail = word.slice(i);
    if (tail) out.add(head + tail.slice(1)); // deletion
    if (tail.length > 1) out.add(head + tail[1] + tail[0] + tail.slice(2)); // transposition
    for (const c of ALPHABET) {
      if (tail) out.add(head + c + tail.slice(1)); // substitution
      out.add(head + c + tail); // insertion
    }
  }
  out.delete(word);
  return out;
}

/** Optimal-string-alignment (Damerau-Levenshtein) distance, giving up above `max`. */
export function damerauDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const rows: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    rows.push([i]);
  }
  for (let j = 1; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let best = max + 1;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, rows[i - 2][j - 2] + 1);
      rows[i][j] = v;
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
  }
  return rows[a.length][b.length];
}

const suggestionCache = new Map<string, string[]>();
const SUGGESTION_CACHE_MAX = 2000;

/** Up to three corrections, best first: same letters with accents fixed, then 1 edit, then 2. */
export function suggestFrench(word: string): string[] {
  const lower = word.toLowerCase().replace(/[’ʼ]/g, "'");
  const cached = suggestionCache.get(lower);
  if (cached) return cached;
  const dict = dictionary();
  const key = foldWord(lower);
  const found: string[] = [];
  const add = (w: string) => {
    if (!found.includes(w) && w !== lower) found.push(w);
  };
  // 1. Accent / ligature fixes ("ecole" → "école").
  for (const w of rank(dict.folded.get(key) ?? [], lower, key)) add(w);
  // 2. One edit on the folded form (typos, with or without accents).
  if (found.length < MAX_SUGGESTIONS) {
    const near: string[] = [];
    for (const candidate of edits1(key)) for (const w of dict.folded.get(candidate) ?? []) near.push(w);
    for (const w of rank(near, lower, key)) add(w);
  }
  // 3. Two edits, only among words of a similar length starting with the same letter.
  if (found.length < MAX_SUGGESTIONS && key.length >= 4) {
    const near: string[] = [];
    for (let len = key.length - 2; len <= key.length + 2; len++) {
      for (const k of dict.buckets.get(`${len}${key[0]}`) ?? []) {
        if (damerauDistance(key, k, 2) <= 2) for (const w of dict.folded.get(k) ?? []) near.push(w);
      }
    }
    for (const w of rank(near, lower, key)) add(w);
  }
  const result = found.slice(0, MAX_SUGGESTIONS);
  if (suggestionCache.size >= SUGGESTION_CACHE_MAX) suggestionCache.clear();
  suggestionCache.set(lower, result);
  return result;
}

/** Closest first: fewer edits as typed (accents count), then fewer without accents, then same first letter, then shorter. */
function rank(candidates: string[], typed: string, typedFold: string): string[] {
  const unique = [...new Set(candidates)];
  const scored = unique.map((w) => ({
    w,
    exact: damerauDistance(typed, w, 4),
    folded: damerauDistance(typedFold, foldWord(w), 4),
    first: w[0] === typed[0] ? 0 : 1,
    // plain words before compounds and apostrophe forms
    plain: /['-]/.test(w) && !/['-]/.test(typed) ? 1 : 0,
  }));
  scored.sort((a, b) => a.folded - b.folded || a.plain - b.plain || a.exact - b.exact || a.first - b.first || a.w.length - b.w.length || (a.w < b.w ? -1 : 1));
  return scored.map((s) => s.w);
}

// --------------------------------------------------------------------- check

/** Spelling issues of a message: each unknown word with start/end offsets and up to three suggestions. */
export function checkFrench(text: string): SpellIssue[] {
  const dict = dictionary();
  const issues: SpellIssue[] = [];
  if (/^\s*\/reto\b/i.test(text)) return issues; // chat command
  for (const piece of checkablePieces(text)) {
    if (exempt(piece)) continue;
    const lower = piece.text.toLowerCase().replace(/[’ʼ]/g, "'");
    if (dict.words.has(lower)) continue;
    if (collapsedForms(lower).some((form) => dict.words.has(form))) continue; // "bravooo"
    if (lower.includes("-")) {
      // A hyphenated form that is not a word on its own: every part must be one (single letters are clitics).
      const parts = lower.split("-").filter(Boolean);
      const bad = parts.filter((p) => p.length > 1 && !dict.words.has(p) && !INTERJECTIONS.has(p));
      const capitalAfterHyphen = piece.text.split("-").slice(1).some((p) => p && hasUpper(p));
      if (bad.length === 0 || capitalAfterHyphen) continue;
      issues.push({ word: piece.text, start: piece.start, end: piece.end, suggestions: suggestFrench(bad[0]).map((s) => parts.map((p) => (p === bad[0] ? s : p)).join("-")) });
      continue;
    }
    issues.push({ word: piece.text, start: piece.start, end: piece.end, suggestions: suggestFrench(lower) });
  }
  return issues;
}
