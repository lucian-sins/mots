/**
 * Shared by the speak game and the /api/speech/assess route: the shape of the answer, the pass
 * mark and how a recognised phrase plus a pronunciation score become a verdict. Pure.
 */

import { gradeAnswer, type Verdict } from "./grading";

export const ASSESS_ENDPOINT = "/api/speech/assess";

/** Longest recording the app makes and the server accepts (seconds). */
export const ASSESS_MAX_SECONDS = 6;

/**
 * Pronunciation accuracy (0-100) from which a correctly recognised word counts as correct.
 * Azure calls 80+ good and below 60 poor; a learner's single word usually lands at 60-90, so
 * 65 passes clear attempts and keeps "almost" for the recognised-but-mumbled ones.
 */
export const ASSESS_PASS_SCORE = 65;

export interface AssessWord {
  word: string;
  accuracy: number;
  /** Azure's miscue label: "None", "Omission", "Insertion", "Mispronunciation". */
  error: string;
}

export interface AssessResult {
  /** What Azure heard (displayed form), "" when nothing was recognised. */
  text: string;
  /** Other renderings of the same recognition (lexical form), for matching. */
  alternatives: string[];
  /** 0-100, null when nothing was recognised. */
  accuracy: number | null;
  fluency: number | null;
  completeness: number | null;
  words: AssessWord[];
}

/**
 * Correct: the recognised text matches an accepted answer AND accuracy reaches the pass mark.
 * Recognised but below the pass mark: "almost". Otherwise the plain grading of what was heard.
 */
export function assessVerdict(result: AssessResult, accepted: string[], lang: string): { verdict: Verdict; heard: string } {
  const candidates = [result.text, ...result.alternatives].filter(Boolean);
  const matched = candidates.find((c) => gradeAnswer(c, accepted, false, lang) !== "wrong");
  if (!matched) return { verdict: "wrong", heard: candidates[0] ?? "" };
  const verdict = gradeAnswer(matched, accepted, false, lang);
  const passed = (result.accuracy ?? 0) >= ASSESS_PASS_SCORE;
  if (verdict === "correct") return { verdict: passed ? "correct" : "almost", heard: matched };
  return { verdict, heard: matched };
}
