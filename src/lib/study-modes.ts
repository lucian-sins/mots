/**
 * Which study modes a set of cards can feed. Modes that only suit some cards
 * (gender, cloze, morph, conjugation) are counted per deck on the server; the
 * mode sheet adds the counts of the selected decks and disables a tile with a
 * reason when the total is 0.
 */

import { type CardGame, type GameMode, type PlayableCard, canPlay } from "./games";
import { type Mode, frenchIsSource } from "./lang";
import { articleFacts } from "./articles";
import type { Card, Deck } from "./decks";

export const FILTERED_MODES = ["gender", "cloze", "morph", "conjugation"] as const;
export type FilteredMode = (typeof FILTERED_MODES)[number];
export type Eligible = Record<FilteredMode, number>;

export const EMPTY_ELIGIBLE: Eligible = { gender: 0, cloze: 0, morph: 0, conjugation: 0 };

/** A deck card as the games see it (French side depends on the deck direction). */
export function toPlayable(card: Card, mode: Mode): PlayableCard {
  const frenchIsText = frenchIsSource(mode);
  return {
    id: card.id,
    isNew: !card.fsrs,
    stability: 0,
    frenchGender: frenchIsText ? card.sourceGender : card.targetGender,
    french: frenchIsText ? card.text : card.answer,
    pos: card.pos,
    af: articleFacts(card),
    femForm: card.femForm,
    exampleFr: card.exampleFr,
  };
}

/** How many cards of a deck each filtered mode can play. */
export function eligibleCounts(cards: readonly Card[], deck: Pick<Deck, "mode">): Eligible {
  const counts = { ...EMPTY_ELIGIBLE };
  for (const card of cards) {
    const playable = toPlayable(card, deck.mode);
    for (const mode of FILTERED_MODES) if (canPlay(mode as CardGame, playable)) counts[mode]++;
  }
  return counts;
}

/** Sum the counts of the selected decks. */
export function sumEligible(list: readonly Eligible[]): Eligible {
  const total = { ...EMPTY_ELIGIBLE };
  for (const e of list) for (const mode of FILTERED_MODES) total[mode] += e[mode];
  return total;
}

/** The i18n key of why a mode is unavailable for these cards, or null when it can be played. */
export function modeUnavailable(mode: GameMode, eligible: Eligible): FilteredMode | null {
  return (FILTERED_MODES as readonly string[]).includes(mode) && eligible[mode as FilteredMode] === 0 ? (mode as FilteredMode) : null;
}

/**
 * Whether this browser exposes speech recognition (Chrome/Edge, Safari 14.5+ including iOS).
 * Both the standard and the webkit-prefixed constructor count, so iOS Safari is not hidden.
 */
export function speechRecognitionSupported(scope: Record<string, unknown> | null | undefined): boolean {
  return Boolean(scope && (scope.SpeechRecognition || scope.webkitSpeechRecognition));
}
