/**
 * The word foundation: a card holds one dictionary headword per side, never an article, and a
 * short translation. Pure helpers shared by every way a card is created (quick add, lookup, chat,
 * import, copy, edit) so the rules live in one place.
 */

import { isSingleWord, stripLeadingArticle } from "./articles";
import { type Gender, MODE_LANGS, type Mode } from "./lang";

export interface EntryInput {
  text: string;
  answer: string;
  sourceGender?: Gender;
  targetGender?: Gender;
  note?: string;
}

/** Message shown (es/en through translateMessage) when a phrase is refused. */
export const PHRASE_REFUSED = "Only single words can be added. Phrases are not supported.";

/** The refusal for a list of phrases: "Only single words can be added. Phrases are not supported: a b c". */
export function phraseRefusal(refused: string[]): string {
  const shown = refused.slice(0, 3).join(", ");
  return `${PHRASE_REFUSED.replace(/\.$/, "")}${shown ? `: ${shown}` : ""}`;
}

/** A gloss rather than an answer: more than this many words in total. */
const CONCISE_MAX_WORDS = 4;
/** Parts kept as the answer: short synonyms, at most this many words each. */
const CONCISE_PART_WORDS = 2;
const CONCISE_MAX_PARTS = 3;

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * "con, en colaboración con, en compañía de o junto con" → "con". Only the leading short
 * synonyms stay as the answer; the full gloss is returned as `gloss` so it can be kept as a
 * note. Short answers, and glosses with no short leading part, are returned unchanged.
 */
export function conciseAnswer(answer: string): { answer: string; gloss: string } {
  const clean = answer.replace(/\s+/g, " ").trim();
  if (wordCount(clean) <= CONCISE_MAX_WORDS) return { answer: clean, gloss: "" };
  const parts = clean.split(/\s*[,;]\s*/).filter(Boolean);
  const kept: string[] = [];
  for (const part of parts) {
    if (wordCount(part) > CONCISE_PART_WORDS || kept.length >= CONCISE_MAX_PARTS) break;
    kept.push(part);
  }
  if (kept.length === 0 || kept.length === parts.length) return { answer: clean, gloss: "" };
  return { answer: kept.join(", "), gloss: clean };
}

/**
 * The card as it is stored: no leading article on either side (it only becomes a gender hint for
 * a side that has none), and a short answer on the non-French side (the longer gloss moves to the
 * note when that is empty). `frenchOnly` skips the concise-answer step (used for copies/edits).
 */
export function normalizeEntry<T extends EntryInput>(input: T, mode: Mode, opts: { concise?: boolean } = {}): T {
  const { source, target } = MODE_LANGS[mode];
  const text = stripLeadingArticle(input.text, source);
  const answer = stripLeadingArticle(input.answer, target);
  const out: T = { ...input, text: text.word, answer: answer.word };
  if (text.stripped && !input.sourceGender && source !== "en") out.sourceGender = text.gender;
  if (answer.stripped && !input.targetGender && target !== "en") out.targetGender = answer.gender;
  if (opts.concise) {
    const otherIsTarget = source === "fr";
    const side = otherIsTarget ? out.answer : out.text;
    const short = conciseAnswer(side);
    if (short.gloss) {
      if (otherIsTarget) out.answer = short.answer;
      else out.text = short.answer;
      if (!out.note) out.note = short.gloss.slice(0, 300);
    }
  }
  return out;
}

/** The French side of a card, bare (the dictionary headword the card is about). */
export function frenchSide(input: EntryInput, mode: Mode): string {
  return MODE_LANGS[mode].source === "fr" ? input.text : input.answer;
}

/**
 * Split entries into those that may be added and those refused as phrases. A French side that is
 * one word is fine; several words only count when `hasEntry` says the dictionary has that
 * headword (pomme de terre, tout à fait). If the dictionary cannot be asked the entry is refused.
 */
export async function screenHeadwords<T extends EntryInput>(
  items: T[],
  mode: Mode,
  hasEntry: (word: string) => Promise<boolean>,
): Promise<{ accepted: T[]; refused: T[]; refusedAt: number[] }> {
  const accepted: T[] = [];
  const refused: T[] = [];
  const refusedAt: number[] = [];
  const verdicts = new Map<string, Promise<boolean>>();
  const ask = (word: string) => {
    let verdict = verdicts.get(word);
    if (!verdict) {
      verdict = hasEntry(word).catch(() => false);
      verdicts.set(word, verdict);
    }
    return verdict;
  };
  for (const [index, item] of items.entries()) {
    const word = frenchSide(item, mode).replace(/\s+/g, " ").trim();
    if (isSingleWord(word) || (await ask(word))) accepted.push(item);
    else {
      refused.push(item);
      refusedAt.push(index);
    }
  }
  return { accepted, refused, refusedAt };
}
