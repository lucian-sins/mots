/**
 * What the study picker remembers between visits (deck, game, round size).
 * Stored in localStorage as JSON; everything read back is validated, because
 * it is user-editable and a deck may have been deleted since.
 */

import { isGameMode, type GameMode } from "./games";
import { DEFAULT_STUDY_SIZE, isStudySize } from "./nav";

export const STUDY_PREFS_KEY = "mots.study.v1";

export interface StudyPrefs {
  /** '' = all decks. */
  deck: string;
  mode: GameMode;
  size: number;
}

export const DEFAULT_STUDY_PREFS: StudyPrefs = { deck: "", mode: "mix", size: DEFAULT_STUDY_SIZE };

/** Parse the stored string; anything invalid falls back to the default for that field. */
export function parseStudyPrefs(raw: string | null | undefined, knownDeckIds: readonly string[] = []): StudyPrefs {
  if (!raw) return { ...DEFAULT_STUDY_PREFS };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ...DEFAULT_STUDY_PREFS };
  }
  if (!data || typeof data !== "object") return { ...DEFAULT_STUDY_PREFS };
  const record = data as Record<string, unknown>;
  const deck = typeof record.deck === "string" && knownDeckIds.includes(record.deck) ? record.deck : "";
  const mode = isGameMode(record.mode) ? record.mode : DEFAULT_STUDY_PREFS.mode;
  const size = isStudySize(record.size) ? record.size : DEFAULT_STUDY_PREFS.size;
  return { deck, mode, size };
}

export function serializeStudyPrefs(prefs: StudyPrefs): string {
  return JSON.stringify({ deck: prefs.deck, mode: prefs.mode, size: prefs.size });
}

/** The picker groups (proposal §c.4): every mode appears exactly once. */
export const MODE_GROUPS: readonly { key: "recommended" | "writeListen" | "grammar" | "classics"; modes: readonly GameMode[] }[] = [
  { key: "recommended", modes: ["mix"] },
  { key: "writeListen", modes: ["write", "dictation", "cloze", "audio"] },
  { key: "grammar", modes: ["gender", "article", "morph", "plural", "conjugation"] },
  { key: "classics", modes: ["choice", "pairs", "flip", "survival"] },
];
