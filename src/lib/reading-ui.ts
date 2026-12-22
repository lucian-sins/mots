/**
 * Pure helpers for the Mini readings page (create form and reading cards):
 * highlight splitting, focus labels and the deck preselection rule.
 *
 * READING_FOCI here is the display order of the server's focus list
 * (lib/ai.ts); tests check that both hold the same values.
 */

import type { Dict } from "../i18n";
import type { ReadingFocus, ReadingLevel } from "./ai";

export type { ReadingFocus, ReadingLevel };

export const READING_FOCI = [
  "present",
  "passe-compose",
  "imparfait",
  "futur",
  "conditionnel",
  "imperatif",
  "mix",
] as const satisfies readonly ReadingFocus[];

export const READING_LEVELS = ["A1", "A2", "B1"] as const satisfies readonly ReadingLevel[];

export const DEFAULT_READING_FOCUS: ReadingFocus = "mix";
export const DEFAULT_READING_LEVEL: ReadingLevel = "A2";
/** Same as MIN_STUDIED_WORDS in lib/readings.ts (checked by tests). */
export const MIN_READING_WORDS = 5;

export function isReadingFocus(value: unknown): value is ReadingFocus {
  return typeof value === "string" && (READING_FOCI as readonly string[]).includes(value);
}

export function isReadingLevel(value: unknown): value is ReadingLevel {
  return typeof value === "string" && (READING_LEVELS as readonly string[]).includes(value);
}

export interface ReadingDeckOption {
  id: string;
  name: string;
  emoji: string;
  color: string;
  cover: string;
  studied: number;
  known: number;
  eligible: boolean;
}

export interface ReadingUsed {
  word?: string;
  form: string;
  cardId?: string;
  known: boolean;
}

export interface FocusOption {
  id: ReadingFocus;
  label: string;
  hint: string;
}

export function readingFocusLabel(t: Pick<Dict, "reading">, focus: ReadingFocus): string {
  return t.reading.focus[focus];
}

export function readingFocusHint(t: Pick<Dict, "reading">, focus: ReadingFocus): string {
  return t.reading.focusHints[focus];
}

/** All focus choices in display order, with labels and one-line hints. */
export function readingFocusOptions(t: Pick<Dict, "reading">): FocusOption[] {
  return READING_FOCI.map((id) => ({
    id,
    label: readingFocusLabel(t, id),
    hint: readingFocusHint(t, id),
  }));
}

/** Eligible deck with the most known words (first one wins ties); "" when none is eligible. */
export function pickDefaultDeck(options: readonly ReadingDeckOption[]): string {
  let best: ReadingDeckOption | null = null;
  for (const option of options) {
    if (!option.eligible) continue;
    if (!best || option.known > best.known) best = option;
  }
  return best?.id ?? "";
}

export type HighlightKind = "plain" | "known" | "unknown";

export interface TextPart {
  text: string;
  kind: HighlightKind;
}

// A "word" character for whole-word matching. Accented letters and combining
// marks count, so "ete" never matches inside "été" and accents keep boundaries.
const WORD_CHAR = "[\\p{L}\\p{M}\\p{N}]";
const WORD_BEFORE = `(?<!${WORD_CHAR})`;
const WORD_AFTER = `(?!${WORD_CHAR})`;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Escape a used form and let straight/curly apostrophes match each other. */
function formSource(form: string): string {
  return form
    .trim()
    .split(/\s+/)
    .map((part) => escapeRegExp(part).replace(/['’]/g, "['’]"))
    .join("\\s+");
}

interface Candidate {
  start: number;
  end: number;
  known: boolean;
  order: number;
}

/**
 * Split a sentence into plain and highlighted parts. Used forms match
 * case-insensitively as whole words (including accented forms and elided
 * words such as "l'ami"); when forms overlap, the earliest then longest match
 * wins. The original text is preserved exactly.
 */
export function splitHighlighted(text: string, used: readonly ReadingUsed[]): TextPart[] {
  if (!text) return [];
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  let order = 0;
  for (const entry of used) {
    const raw = (entry.form ?? "").trim();
    if (!raw) continue;
    const key = raw.toLocaleLowerCase("fr").replace(/[’]/g, "'").replace(/\s+/g, " ");
    if (seen.has(key)) continue;
    seen.add(key);
    const regex = new RegExp(`${WORD_BEFORE}${formSource(raw)}${WORD_AFTER}`, "giu");
    for (const match of text.matchAll(regex)) {
      const start = match.index ?? 0;
      candidates.push({ start, end: start + match[0].length, known: entry.known, order });
    }
    order += 1;
  }

  if (candidates.length === 0) return [{ text, kind: "plain" }];

  candidates.sort(
    (a, b) => a.start - b.start || b.end - b.start - (a.end - a.start) || a.order - b.order,
  );
  const chosen: Candidate[] = [];
  let cursor = 0;
  for (const candidate of candidates) {
    if (candidate.start < cursor) continue;
    chosen.push(candidate);
    cursor = candidate.end;
  }

  const parts: TextPart[] = [];
  let position = 0;
  for (const candidate of chosen) {
    if (candidate.start > position) {
      parts.push({ text: text.slice(position, candidate.start), kind: "plain" });
    }
    parts.push({
      text: text.slice(candidate.start, candidate.end),
      kind: candidate.known ? "known" : "unknown",
    });
    position = candidate.end;
  }
  if (position < text.length) parts.push({ text: text.slice(position), kind: "plain" });
  return parts;
}

/**
 * The readings page, remembering the deck the learner came from (so its back link returns to
 * that deck). Anything that does not look like a deck id is dropped.
 */
export function readingsHref(deckId?: unknown): string {
  return typeof deckId === "string" && /^[A-Za-z0-9-]{1,64}$/.test(deckId)
    ? `/app/read?deck=${deckId}`
    : "/app/read";
}
