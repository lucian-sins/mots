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

/**
 * The word list is kept as one UTF-8 buffer of sorted words plus a Uint32Array of start offsets
 * (about 9 MB instead of hundreds of small strings), searched by binary search. A small bit filter
 * answers "not a word" for most candidates without touching the buffer.
 */
interface Dictionary {
  buf: Buffer;
  /** offsets[i] .. offsets[i + 1] - 1 is word i (offsets has count + 1 entries). */
  offsets: Uint32Array;
  filter: Uint8Array;
  /** Bit filter over the accent-free spelling of words that have accents or ligatures. */
  foldedFilter: Uint8Array;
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

const FILTER_BITS = 1 << 23; // 1 MB

/** Two hash positions in the filter for a string (FNV-1a and a rotated variant over UTF-16 units). */
function hashes(word: string): [number, number] {
  let h1 = 0x811c9dc5;
  let h2 = 0x9747b28c;
  for (let i = 0; i < word.length; i++) {
    const c = word.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul((h2 << 5) | (h2 >>> 27), 0x85ebca6b) ^ c;
  }
  return [(h1 >>> 0) & (FILTER_BITS - 1), (h2 >>> 0) & (FILTER_BITS - 1)];
}

function dictionary(): Dictionary {
  if (loaded) return loaded;
  const buf = gunzipSync(Buffer.from(wordsGz, "base64"));
  let count = 1;
  for (let i = 0; i < buf.length; i++) if (buf[i] === 10) count++;
  const offsets = new Uint32Array(count + 1);
  const filter = new Uint8Array(FILTER_BITS >> 3);
  const foldedFilter = new Uint8Array(FILTER_BITS >> 3);
  let n = 0;
  let start = 0;
  for (let i = 0; i <= buf.length; i++) {
    if (i < buf.length && buf[i] !== 10) continue;
    offsets[n++] = start;
    const word = buf.toString("utf8", start, i);
    const [x, y] = hashes(word);
    filter[x >> 3] |= 1 << (x & 7);
    filter[y >> 3] |= 1 << (y & 7);
    if (/[^a-z'-]/.test(word)) {
      const [fx, fy] = hashes(foldWord(word));
      foldedFilter[fx >> 3] |= 1 << (fx & 7);
      foldedFilter[fy >> 3] |= 1 << (fy & 7);
    }
    start = i + 1;
  }
  offsets[n] = buf.length + 1;
  loaded = { buf, offsets, filter, foldedFilter };
  return loaded;
}

/** Load the dictionary now (the first check pays for it once per server instance). */
export function warmSpellDictionary(): void {
  dictionary();
}

/** True when some accented word probably folds to this accent-free spelling. */
function maybeAccented(folded: string): boolean {
  const d = dictionary();
  const [x, y] = hashes(folded);
  return !!(d.foldedFilter[x >> 3] & (1 << (x & 7))) && !!(d.foldedFilter[y >> 3] & (1 << (y & 7)));
}

/** Exact membership of a lowercase word. */
function has(word: string): boolean {
  const d = dictionary();
  const [x, y] = hashes(word);
  if (!(d.filter[x >> 3] & (1 << (x & 7))) || !(d.filter[y >> 3] & (1 << (y & 7)))) return false;
  const key = Buffer.from(word, "utf8");
  let lo = 0;
  let hi = d.offsets.length - 2;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const start = d.offsets[mid];
    const end = d.offsets[mid + 1] - 1;
    const order = d.buf.compare(key, 0, key.length, start, end); // slice of the dictionary vs the key
    if (order === 0) return true;
    if (order < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

export function isFrenchWord(word: string): boolean {
  return has(word.toLowerCase().replace(/[’ʼ]/g, "'"));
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

function edits1(word: string, alphabet: string[]): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i <= word.length; i++) {
    const head = word.slice(0, i);
    const tail = word.slice(i);
    if (tail) out.add(head + tail.slice(1)); // deletion
    if (tail.length > 1) out.add(head + tail[1] + tail[0] + tail.slice(2)); // transposition
    for (const c of alphabet) {
      if (tail) out.add(head + c + tail.slice(1)); // substitution
      out.add(head + c + tail); // insertion
    }
  }
  out.delete(word);
  return out;
}

const ACCENT_VARIANTS: Record<string, string> = { a: "aàâä", e: "eéèêë", i: "iîï", o: "oôö", u: "uùûü", c: "cç", y: "yÿ" };
const MAX_ACCENT_CHANGES = 3;

/** Spellings of the same letters with accents / ligatures added or fixed: "ecole" → "école", "coeur" → "cœur". */
function accentForms(typed: string): Set<string> {
  const out = new Set<string>();
  const bases = new Set([typed, typed.replace(/oe/g, "œ"), typed.replace(/ae/g, "æ")]);
  for (const base of bases) {
    const chars = [...base];
    const options = chars.map((ch) => {
      const plain = foldWord(ch);
      return plain.length === 1 ? [...new Set([ch, ...(ACCENT_VARIANTS[plain] ?? plain)])] : [ch]; // œ and æ stay as they are
    });
    const walk = (i: number, changes: number, acc: string) => {
      if (out.size > 5000) return;
      if (i === chars.length) {
        out.add(acc);
        return;
      }
      for (const option of options[i]) {
        const changed = option !== chars[i] ? 1 : 0;
        if (changes + changed <= MAX_ACCENT_CHANGES) walk(i + 1, changes + changed, acc + option);
      }
    };
    walk(0, 0, "");
  }
  out.delete(typed);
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
/** Fresh suggestion searches per API request (a distance-2 search can take ~50 ms). */
export const SPELL_SUGGEST_BUDGET = 40;

/**
 * Up to three corrections, best first. If the same letters with accents fixed make a word
 * ("ecole" → "école") only those are returned; otherwise words one edit away; only when there are
 * none and the word has 5+ letters, words two edits away.
 */
export function suggestFrench(word: string): string[] {
  const lower = word.toLowerCase().replace(/[’ʼ]/g, "'");
  const cached = suggestionCache.get(lower);
  if (cached) return cached;
  const key = foldWord(lower);
  // Words in the list that a candidate spelling stands for: itself, or the accented words that fold to it.
  const realWords = (candidates: Iterable<string>): string[] => {
    const out: string[] = [];
    for (const c of candidates) {
      if (has(c)) out.push(c);
      if (maybeAccented(c)) for (const f of accentForms(c)) if (has(f)) out.push(f);
    }
    return out;
  };
  let found = rank([...accentForms(lower)].filter(has), lower, key);
  if (found.length === 0) {
    const ones = edits1(key, ALPHABET);
    found = rank(realWords(ones), lower, key);
    if (found.length === 0 && key.length >= 5 && key.length <= 14) {
      const twos = new Set<string>();
      for (const one of ones) for (const two of edits1(one, ALPHABET)) twos.add(two);
      twos.delete(key);
      found = rank(realWords(twos), lower, key);
    }
  }
  const result = found.slice(0, MAX_SUGGESTIONS);
  if (suggestionCache.size >= SUGGESTION_CACHE_MAX) suggestionCache.clear();
  suggestionCache.set(lower, result);
  return result;
}

/** Closest first: keeps the first letter, then fewer edits as typed (accents count), then fewer without accents, then shorter. */
function rank(candidates: string[], typed: string, typedFold: string): string[] {
  const scored = [...new Set(candidates)].map((w) => ({
    w,
    first: w[0] === typed[0] ? 0 : 1,
    exact: damerauDistance(typed, w, 4),
    folded: damerauDistance(typedFold, foldWord(w), 4),
    // plain words before compounds and apostrophe forms
    plain: /['-]/.test(w) && !/['-]/.test(typed) ? 1 : 0,
  }));
  scored.sort((a, b) => a.first - b.first || a.folded - b.folded || a.plain - b.plain || a.exact - b.exact || a.w.length - b.w.length || (a.w < b.w ? -1 : 1));
  return scored.map((s) => s.w);
}

/** Shared cap on fresh (uncached) suggestion searches, so one request cannot keep the CPU busy. */
export interface SuggestBudget {
  left: number;
}

/** Cached suggestions are free; a fresh search spends one unit; with none left the word is still flagged, without suggestions. */
function suggestWithin(word: string, budget?: SuggestBudget): string[] {
  if (!budget) return suggestFrench(word);
  const cached = suggestionCache.get(word.toLowerCase().replace(/[’ʼ]/g, "'"));
  if (cached) return cached;
  if (budget.left <= 0) return [];
  budget.left -= 1;
  return suggestFrench(word);
}

// --------------------------------------------------------------------- check

/** Spelling issues of a message: each unknown word with start/end offsets and up to three suggestions. */
export function checkFrench(text: string, budget?: SuggestBudget): SpellIssue[] {
  const issues: SpellIssue[] = [];
  if (/^\s*\/reto\b/i.test(text)) return issues; // chat command
  for (const piece of checkablePieces(text)) {
    if (exempt(piece)) continue;
    const lower = piece.text.toLowerCase().replace(/[’ʼ]/g, "'");
    if (has(lower)) continue;
    if (collapsedForms(lower).some((form) => has(form))) continue; // "bravooo"
    if (lower.includes("-")) {
      // A hyphenated form that is not a word on its own: every part must be one (single letters are clitics).
      const parts = lower.split("-").filter(Boolean);
      const bad = parts.filter((p) => p.length > 1 && !has(p) && !INTERJECTIONS.has(p));
      const capitalAfterHyphen = piece.text.split("-").slice(1).some((p) => p && hasUpper(p));
      if (bad.length === 0 || capitalAfterHyphen) continue;
      issues.push({ word: piece.text, start: piece.start, end: piece.end, suggestions: suggestWithin(bad[0], budget).map((s) => parts.map((p) => (p === bad[0] ? s : p)).join("-")) });
      continue;
    }
    issues.push({ word: piece.text, start: piece.start, end: piece.end, suggestions: suggestWithin(lower, budget) });
  }
  return issues;
}
