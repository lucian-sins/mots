/**
 * Game modes and the "smart mix" that picks a game for each card from how
 * well the learner knows it (the mastery ladder: discover → recognise →
 * recall → produce → use).
 */

import { showsArticle } from "./articles";
import { isConjugable } from "./conjugate";

export const GAME_MODES = [
  "mix",
  "write",
  "choice",
  "pairs",
  "gender",
  "dictation",
  "cloze",
  "morph",
  "conjugation",
  "flip",
  "audio",
  "survival",
  "speak",
] as const;

export type GameMode = (typeof GAME_MODES)[number];
/** What a single card is played as inside a round. */
export type CardGame =
  | "discover"
  | "choice"
  | "write"
  | "write-rev"
  | "gender"
  | "dictation"
  | "cloze"
  | "morph"
  | "conjugation"
  | "flip"
  | "audio"
  | "speak";

export function isGameMode(value: unknown): value is GameMode {
  return typeof value === "string" && (GAME_MODES as readonly string[]).includes(value);
}

/** Recognition games never earn "Easy" and earn less XP than production games. */
export const RECOGNITION: ReadonlySet<string> = new Set(["choice", "pairs", "gender", "discover", "flip"]);
export const PRODUCTION: ReadonlySet<string> = new Set([
  "write",
  "write-rev",
  "dictation",
  "cloze",
  "morph",
  "conjugation",
  "speak",
]);

export interface PlayableCard {
  id: string;
  isNew: boolean;
  stability: number;
  frenchGender: "" | "m" | "f";
  french: string;
  pos: string;
  femForm: string;
  exampleFr: string;
}

export function canPlay(game: CardGame, card: PlayableCard): boolean {
  switch (game) {
    case "gender":
      return showsArticle({ pos: card.pos, gender: card.frenchGender }) && card.frenchGender !== "" && !card.french.includes(" ");
    case "cloze":
      return card.exampleFr !== "" && card.exampleFr.toLowerCase().includes(card.french.toLowerCase());
    case "morph":
      return card.femForm !== "" && card.femForm !== card.french;
    case "conjugation":
      return card.pos === "verb" && isConjugable(card.french) && /(er|ir|re)$/.test(card.french);
    default:
      return true;
  }
}

/** Deterministic pseudo-random in [0,1) from a string (stable per card and day). */
export function seeded(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10_000) / 10_000;
}

/** The mastery ladder: which game fits this card best right now. */
export function pickGame(card: PlayableCard, seed = ""): CardGame {
  const r = seeded(card.id + seed);
  const options = (games: CardGame[]) => games.filter((g) => canPlay(g, card));
  let ladder: CardGame[];
  if (card.isNew) ladder = ["discover"];
  else if (card.stability < 3) ladder = r < 0.5 ? options(["gender", "choice"]) : ["choice"];
  else if (card.stability < 10) ladder = r < 0.5 ? ["write"] : options(["dictation", "write"]);
  else if (card.stability < 21) ladder = r < 0.5 ? options(["cloze", "write-rev"]) : ["write-rev"];
  else ladder = options(r < 0.33 ? ["conjugation", "morph", "cloze"] : r < 0.66 ? ["morph", "cloze"] : ["write-rev"]);
  return ladder[0] ?? "write";
}

/** Fixed game for a single-game round (falls back when the card cannot be played that way). */
export function gameFor(mode: GameMode, card: PlayableCard, seed = ""): CardGame {
  switch (mode) {
    case "mix":
    case "survival":
      return pickGame(card, seed);
    case "pairs":
      return "choice";
    case "write":
    case "choice":
    case "dictation":
    case "flip":
    case "audio":
    case "speak":
      return mode;
    default:
      return canPlay(mode as CardGame, card) ? (mode as CardGame) : "write";
  }
}

/** Interleave cards so that neighbours come from different decks when possible. */
export function interleave<T extends { deckId: string }>(cards: T[]): T[] {
  const byDeck = new Map<string, T[]>();
  for (const card of cards) byDeck.set(card.deckId, [...(byDeck.get(card.deckId) ?? []), card]);
  const queues = [...byDeck.values()];
  const out: T[] = [];
  while (out.length < cards.length) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) out.push(next);
    }
  }
  return out;
}
