/** What a finished round may claim: never more than the answers the server actually has. */

import type { RoundInput } from "./study";

const GAME_MODE = /^[a-z][a-z0-9_-]{0,19}$/i;
const FAR_PAST_MS = 2 * 86_400_000;
const FUTURE_SLACK_MS = 5 * 60_000;

/**
 * Counters limited to the number of answers logged for this round (`answered`):
 * a round cannot have more correct answers, combos, new words or gender
 * errors than cards. XP is not a counter here; the server sums it from the log.
 */
export function clampRoundCounters(input: RoundInput, answered: number): RoundInput {
  const cap = Math.max(0, Math.min(1000, Math.floor(answered)));
  const cards = Math.min(input.cards, cap);
  return {
    ...input,
    cards,
    correct: Math.min(input.correct, cards),
    bestCombo: Math.min(input.bestCombo, cards),
    newLearned: Math.min(input.newLearned, cards),
    genderErrors: Math.min(input.genderErrors, cards),
  };
}

/** A known game-mode label, or "mix". */
export function cleanGameMode(value: string): string {
  return GAME_MODE.test(value) ? value : "mix";
}

/** The client's start time when it is a plausible ISO date (not in the future, not days old); else `now`. */
export function cleanStartedAt(value: string, now: Date): string {
  const t = Date.parse(value);
  if (Number.isNaN(t) || t > now.getTime() + FUTURE_SLACK_MS || t < now.getTime() - FAR_PAST_MS) return now.toISOString();
  return new Date(t).toISOString();
}
