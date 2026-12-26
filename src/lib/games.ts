/**
 * Game modes and the "smart mix" that picks a game for each card from how
 * well the learner knows it (the mastery ladder: discover → recognise →
 * recall → produce → use).
 */

import { AF_LEARNS_ENGLISH, sideArticle } from "./articles";
import { isConjugable } from "./conjugate";
import { type Grammar, grammarTasks } from "./grammar";
import type { LearntLang } from "./lang";

export const GAME_MODES = [
  "mix",
  "write",
  "choice",
  "pairs",
  "gender",
  "article",
  "dictation",
  "cloze",
  "morph",
  "plural",
  "conjugation",
  "flip",
  "audio",
  "survival",
] as const;

export type GameMode = (typeof GAME_MODES)[number];
/** What a single card is played as inside a round. */
export type CardGame =
  | "discover"
  | "choice"
  | "write"
  | "write-rev"
  | "gender"
  | "article"
  | "dictation"
  | "cloze"
  | "morph"
  | "plural"
  | "conjugation"
  | "flip"
  | "audio";

export function isGameMode(value: unknown): value is GameMode {
  return typeof value === "string" && (GAME_MODES as readonly string[]).includes(value);
}

/** English has no le and la, and no feminine to type. */
const ONLY_FRENCH: ReadonlySet<string> = new Set(["gender", "article", "morph"]);

export const isPlayedIn = (mode: GameMode, lang: LearntLang): boolean => lang === "fr" || !ONLY_FRENCH.has(mode);

/** Recognition games never earn "Easy" and earn less XP than production games. */
export const RECOGNITION: ReadonlySet<string> = new Set(["choice", "pairs", "gender", "discover", "flip"]);
export const PRODUCTION: ReadonlySet<string> = new Set([
  "write",
  "write-rev",
  "article",
  "dictation",
  "cloze",
  "morph",
  "plural",
  "conjugation",
]);

export interface PlayableCard {
  id: string;
  isNew: boolean;
  stability: number;
  frenchGender: "" | "m" | "f";
  french: string;
  pos: string;
  /** Article facts (articleFacts in articles.ts); absent = verified, no special facts. */
  af?: number;
  /** What our own word list knows about the word (commonGrammar); without it the games on grammar leave it out. */
  grammar?: Grammar | null;
  exampleFr: string;
}

/** Where a sentence says the word itself, or its plural (les huîtres); -1 when it is only a part of another word (souvent has an "en"). */
export function findWord(sentence: string, word: string): number {
  const [text, wanted] = [sentence, word].map((one) => one.toLowerCase().replace(/’/g, "'")) as [string, string];
  if (!wanted) return -1;
  // Short words are never taken for their plural: les is not le.
  const goesOn = [/^\p{L}/u, ...(wanted.length > 2 ? [/^(?!(?:e?s|x)(?!\p{L}))\p{L}/u] : [])];
  for (const letters of goesOn) {
    for (let at = text.indexOf(wanted); at !== -1; at = text.indexOf(wanted, at + 1)) {
      if (!/\p{L}$/u.test(text.slice(0, at)) && !letters.test(text.slice(at + wanted.length))) return at;
    }
  }
  return -1;
}

/** Is the word of this card an English one? */
export const isEnglish = (card: Pick<PlayableCard, "af">): boolean => ((card.af ?? 0) & AF_LEARNS_ENGLISH) !== 0;

export function canPlay(game: CardGame, card: PlayableCard): boolean {
  if (isEnglish(card) && ONLY_FRENCH.has(game)) return false;
  switch (game) {
    case "gender":
      // Le or la? Only for a verified noun that shows one single-gender article (not épicène, not plural-only).
      return sideArticle({ word: card.french, lang: "fr", gender: card.frenchGender, pos: card.pos, af: card.af }).gender !== "" && !card.french.includes(" ");
    case "cloze":
      return findWord(card.exampleFr, card.french) !== -1;
    case "article":
    case "morph":
    case "plural":
      return grammarTasks(game, card).length > 0;
    case "conjugation":
      if (isEnglish(card)) return grammarTasks(game, card).length > 0;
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
  else if (card.stability < 10) ladder = r < 0.4 ? ["write"] : options(r < 0.7 ? ["article", "write"] : ["dictation", "write"]);
  else if (card.stability < 21) ladder = r < 0.5 ? options(["cloze", "write-rev"]) : ["write-rev"];
  else ladder = options(r < 0.25 ? ["conjugation", "morph", "plural", "cloze"] : r < 0.5 ? ["plural", "morph", "cloze"] : r < 0.7 ? ["morph", "cloze"] : ["write-rev"]);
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
