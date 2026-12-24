/**
 * The per-device effect settings (sounds, words, vibration, animations) and the small decisions
 * around them. The animations themselves are in moves.ts.
 * `prefers-reduced-motion` forces "reduced": fades only, no shake, particles, shuffle or wobble.
 */

import type { GameArticles } from "./articles";

export type MotionPref = "full" | "reduced";
export interface FxSettings {
  /** Game sounds: cards, chimes, fanfare. */
  sounds: boolean;
  /** Interface sounds: buttons, tabs, sheets, switches. */
  ui: boolean;
  /** Loudness of both, 0-100. */
  volume: number;
  /** Say the word after an answer without being asked. Listening games always speak. */
  voice: boolean;
  /** Short vibrations, on phones that have them. */
  haptics: boolean;
  motion: MotionPref;
  /** Articles in the games: French nouns are asked with theirs (default), only shown with it, or without. */
  articles: GameArticles;
}

export const FX_KEY = "mots:fx";
export const FX_DEFAULTS: FxSettings = {
  sounds: true,
  ui: true,
  volume: 70,
  voice: true,
  haptics: true,
  motion: "full",
  articles: "practice",
};
/** Written with the settings. 2: the account's own sound switch is merged into them. 3: "show" was chosen, and is not the old default. */
const FX_VERSION = 3;
/** Fired on window when the settings change, so open islands can follow. */
export const FX_EVENT = "mots:fx-change";

type Store = Pick<Storage, "getItem" | "setItem">;

function deviceStore(): Store | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** The account's old "sounds" switch, off: the layout says so on <body> (Base.astro). */
const accountSounds = (): boolean => typeof document === "undefined" || document.body?.dataset?.sounds !== "off";

/**
 * Stored JSON -> settings; anything missing or malformed falls back to the defaults.
 *
 * Sounds used to have two switches, one of the account and one of the device, and both had to be
 * on. Until this device saves the merged settings, the account's switch still counts, and somebody
 * who had turned sounds off does not get the new interface sounds either.
 */
export function parseFx(raw: string | null | undefined, account = accountSounds()): FxSettings {
  const flag = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);
  try {
    const data = JSON.parse(raw ?? "null") as (Partial<FxSettings> & { v?: number }) | null;
    const sounds = flag(data?.sounds, FX_DEFAULTS.sounds) && ((data?.v ?? 0) >= 2 || account);
    return {
      sounds,
      ui: flag(data?.ui, sounds),
      volume: typeof data?.volume === "number" && data.volume >= 0 && data.volume <= 100 ? data.volume : FX_DEFAULTS.volume,
      voice: flag(data?.voice, FX_DEFAULTS.voice),
      haptics: flag(data?.haptics, FX_DEFAULTS.haptics),
      motion: data?.motion === "reduced" ? "reduced" : FX_DEFAULTS.motion,
      articles: data?.articles === "hide" || (data?.articles === "show" && (data.v ?? 0) >= 3) ? data.articles : FX_DEFAULTS.articles,
    };
  } catch {
    return { ...FX_DEFAULTS };
  }
}

export function readFx(store: Store | null = deviceStore()): FxSettings {
  try {
    return parseFx(store?.getItem(FX_KEY));
  } catch {
    return { ...FX_DEFAULTS };
  }
}

export function writeFx(patch: Partial<FxSettings>, store: Store | null = deviceStore()): FxSettings {
  const next = { ...readFx(store), ...patch };
  try {
    store?.setItem(FX_KEY, JSON.stringify({ v: FX_VERSION, ...next }));
  } catch {
    // private mode / quota: the choice then lasts for this page only
  }
  if (typeof window !== "undefined") {
    applyMotionAttr();
    window.dispatchEvent(new CustomEvent(FX_EVENT));
  }
  return next;
}

/** The first page that says the account's old switch is off settles it for this device: not every page says it. */
export function adoptAccountSounds(store: Store | null = deviceStore()): void {
  if (accountSounds()) return;
  try {
    const kept = JSON.parse(store?.getItem(FX_KEY) ?? "null") as { v?: number } | null;
    if ((kept?.v ?? 0) < 2) writeFx({}, store);
  } catch {
    writeFx({}, store);
  }
}

/** The OS setting wins over the user's choice; a user can always choose "reduced" on their own. */
export function resolveMotion(pref: MotionPref, prefersReduced: boolean): MotionPref {
  return prefersReduced ? "reduced" : pref;
}

export function motionMode(): MotionPref {
  const os = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return resolveMotion(readFx().motion, os);
}

/** CSS hook: `html[data-fx="reduced"]` switches the decorative animations off. */
export function applyMotionAttr(): void {
  if (typeof document !== "undefined") document.documentElement.dataset.fx = motionMode();
}

/** 0 below x3, then 1 (x3), 2 (x5), 3 (x10): colour and pop size of the combo counter. */
export function comboTier(combo: number): 0 | 1 | 2 | 3 {
  return combo >= 10 ? 3 : combo >= 5 ? 2 : combo >= 3 ? 1 : 0;
}

/** Particle layout: n dots (10-16 px) spread around the circle with a stable pseudo-random spread. */
export function particleVectors(count: number): { dx: number; dy: number; size: number; spin: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * 2.399963 + 0.4; // golden angle: even spread, never a regular star
    const reach = 64 + ((i * 29) % 56);
    return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach - 14, size: 10 + ((i * 7) % 7), spin: ((i * 53) % 240) - 120 };
  });
}
