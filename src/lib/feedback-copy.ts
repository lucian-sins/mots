import type { CardGame } from "./games";
import { acceptedAnswers, gradeAnswer } from "./grading";

/** Most alternatives the feedback lists. */
export const MAX_ALTERNATIVES = 3;

/**
 * A card answer that lists several meanings, for the feedback: the alternative the learner typed
 * (null when none matched) and the others, so the feedback shows "También: …" instead of the whole gloss.
 * `alts` is empty when the answer is a single expression.
 */
export function answerAlternatives(raw: string, lang: string, typed: string): { alts: string[]; matched: string | null; others: string[] } {
  const alts = acceptedAnswers(raw, lang);
  if (alts.length < 2) return { alts: [], matched: null, others: [] };
  const matched = typed.trim() ? alts.find((a) => gradeAnswer(typed, [a], false, lang) === "correct") ?? null : null;
  const others = alts.filter((a) => a !== matched).slice(0, MAX_ALTERNATIVES);
  return { alts, matched, others };
}

/** Which "your answer" wording fits the game: tapped answers were not typed, spoken ones were said. */
export function yourAnswerLabel<L extends { youTyped: string; youChose: string; youSaid: string }>(game: CardGame, labels: L): string {
  if (game === "choice" || game === "gender") return labels.youChose;
  if (game === "speak") return labels.youSaid;
  return labels.youTyped;
}
