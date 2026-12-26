/** Experience points, levels and the streak freeze. */

import type { LearntLang } from "./lang";

export type Verdict = "correct" | "almost" | "gender" | "wrong";

/** XP for one answer. Production games are worth more; a combo adds a bonus. */
export function xpFor(_game: string, verdict: Verdict, combo: number, production: boolean): number {
  if (verdict === "wrong") return 0;
  const base = verdict === "correct" ? 10 : 5;
  const bonus = production ? 5 : 0;
  const comboBonus = combo >= 10 ? 5 : combo >= 5 ? 3 : combo >= 3 ? 1 : 0;
  return base + bonus + comboBonus;
}

/** Most XP one answer can earn (base 10 + production 5 + combo 5). */
export const MAX_ANSWER_XP = 20;
/** Longest combo the server believes in one answer (rounds hold at most 50 cards). */
export const MAX_COMBO = 50;
/** Answers faster than this are not humanly possible; their duration counts as unknown (never Easy). */
export const MIN_PLAUSIBLE_MS = 400;
/** Longest duration stored for one answer. */
export const MAX_DURATION_MS = 3_600_000;
/**
 * XP per day that answers outside the schedule (practice on cards that are not
 * due) can earn. Scheduled reviews are limited by FSRS itself, so they are not capped.
 */
export const PRACTICE_XP_DAILY_CAP = 400;

/** FSRS grade (1–4) for a game answer; recognition games cap at Good. */
export function gradeFor(verdict: Verdict, durationMs: number, recognition: boolean): 1 | 2 | 3 | 4 {
  if (verdict === "wrong") return 1;
  if (verdict === "almost" || verdict === "gender") return 2;
  if (!recognition && durationMs > 0 && durationMs < 6000) return 4;
  return 3;
}

/** The levels of each language have their names in that language. */
export const LEVELS = [
  { xp: 0, fr: "Débutant", en: "Beginner", pt: "Iniciante" },
  { xp: 300, fr: "Curieux", en: "Curious", pt: "Curioso" },
  { xp: 1000, fr: "Voyageur", en: "Traveller", pt: "Viajante" },
  { xp: 2500, fr: "Bavard", en: "Chatterbox", pt: "Tagarela" },
  { xp: 5000, fr: "Flâneur", en: "Explorer", pt: "Andarilho" },
  { xp: 9000, fr: "Parisien", en: "Londoner", pt: "Carioca" },
  { xp: 15000, fr: "Académicien", en: "Scholar", pt: "Acadêmico" },
] as const;

export function levelFor(totalXp: number, lang: LearntLang = "fr"): { index: number; name: string; floor: number; next: number | null } {
  let index = 0;
  for (let i = 0; i < LEVELS.length; i++) if (totalXp >= LEVELS[i].xp) index = i;
  return {
    index,
    name: LEVELS[index][lang],
    floor: LEVELS[index].xp,
    next: index + 1 < LEVELS.length ? LEVELS[index + 1].xp : null,
  };
}

/**
 * Streak with freezes: a single missed day is bridged when a freeze is
 * available. One freeze is earned per 7 consecutive days (max 2 saved).
 * When yesterday was the missed one, it is bridged before they practise today:
 * the number never drops and comes back.
 * `days` is the set of local days (YYYY-MM-DD) with at least one round/review,
 * `today` the current local day, `prev(day)` gives the previous day key.
 */
export function streakWithFreezes(
  days: Set<string>,
  today: string,
  prev: (day: string) => string,
): { streak: number; freezesUsed: number; freezesLeft: number } {
  // Walk back from today (or yesterday) and collect the run, allowing bridged gaps.
  let cursor = days.has(today) ? today : prev(today);
  const none = { streak: 0, freezesUsed: 0, freezesLeft: 0 };
  // Yesterday was missed too: with a freeze to pay for it, today can still go on from the day before.
  const held = !days.has(cursor);
  if (held) cursor = prev(cursor);
  if (!days.has(cursor)) return none;
  // First find the chronological run so freezes are earned before they are used.
  const run: string[] = [];
  const gaps: number[] = []; // indexes in `run` after which a single day was missing
  let misses = 0;
  while (true) {
    if (days.has(cursor)) {
      run.push(cursor);
      misses = 0;
    } else {
      misses++;
      if (misses > 1) break;
      const before = prev(cursor);
      if (!days.has(before)) break;
      gaps.push(run.length);
    }
    cursor = prev(cursor);
    if (run.length > 1500) break;
  }
  // Replay oldest → newest: earn a freeze every 7 days, spend one per gap.
  const chronological = run.slice().reverse();
  const gapAfter = new Set(gaps.map((g) => run.length - g)); // positions in chronological order
  let freezes = 0;
  let streak = 0;
  let used = 0;
  for (let i = 0; i < chronological.length; i++) {
    if (gapAfter.has(i)) {
      if (freezes > 0) {
        freezes--;
        used++;
      } else {
        streak = 0;
      }
    }
    streak++;
    if (streak % 7 === 0) freezes = Math.min(2, freezes + 1);
  }
  if (!held) return { streak, freezesUsed: used, freezesLeft: freezes };
  return freezes > 0 ? { streak, freezesUsed: used + 1, freezesLeft: freezes - 1 } : none;
}
