import type { CardGame } from "./games";
import { acceptedAnswers, gradeAnswer } from "./grading";
import type { Lang, LearntLang } from "./lang";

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

/** What is asked about the word on a card: what it means when it is in the language being learnt, how it is said there when it is in the learner's own. */
export function wordQuestion(shown: Lang, learnt: LearntLang, labels: { whichTranslation: string; whichFrench: string; whichEnglish: string }): string {
  if (shown === learnt) return labels.whichTranslation;
  return learnt === "en" ? labels.whichEnglish : labels.whichFrench;
}

/** Which "your answer" wording fits the game: tapped answers were not typed. */
export function yourAnswerLabel<L extends { youTyped: string; youChose: string }>(game: CardGame, labels: L): string {
  if (game === "choice" || game === "gender") return labels.youChose;
  return labels.youTyped;
}
