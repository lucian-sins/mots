/**
 * The sounds of the app by name: what the games and the interface ask for.
 *
 * sound-synth.ts draws them, audio-engine.ts plays them on time (or not at all) and the settings
 * of this device decide which ones are wanted. Every function takes the moment it should be heard
 * (`at`, a performance.now() time, usually from `beat()`); without it the sound plays at once.
 */

import { type Playing, audioRate, beat as nextBeat, installAudio, playBuffer, setEffectsVolume, toBuffer } from "./audio-engine";
import { FX_DEFAULTS, FX_EVENT, adoptAccountSounds, readFx } from "./motion";
import { SOUNDS, type SoundName, drawSound, hitOffset } from "./sound-synth";
import { FLIP_MS, SHUFFLE_MS, SLIDE_MS } from "./timeline";

/** Semitone steps of the combo chime: a major pentatonic climb, then it stays on the octave. */
const COMBO_STEPS = [0, 2, 4, 7, 9, 12];

/** Semitones above the base chime for a combo level (x3 = 0, capped at one octave). */
export function comboSemitones(combo: number): number {
  return COMBO_STEPS[Math.max(0, Math.min(COMBO_STEPS.length - 1, Math.floor(combo) - 3))];
}

/** Frequency ratio of the combo chime (1 .. 2). */
export function comboPitch(combo: number): number {
  return 2 ** (comboSemitones(combo) / 12);
}

/** The volume slider (0-100) as a gain: 1 at the default, up to about +5 dB, silent at 0. */
export function volumeGain(volume: number): number {
  return (Math.max(0, Math.min(100, volume)) / FX_DEFAULTS.volume) ** 1.6;
}

/**
 * The sounds of the interface (they have their own switch) and how much each one says. One gesture,
 * one sound: of two that come together, like a button and the sheet it opens, the one that says more
 * is heard.
 */
const SAYS: Partial<Record<SoundName, number>> = {
  tap: 1, soft: 1, tab: 1, select: 1, on: 1, off: 1,
  toast: 2,
  open: 3, close: 3,
  trash: 4, sent: 4,
};
const TOGETHER_MS = 90;
/**
 * How late a sound may come, in milliseconds, when the output has to wake up first: a phone needs a moment for that. What
 * tells something (right, wrong, sent) is worth it, and the answer of a button only just. A card that has already landed
 * makes no sound any more (audio-engine.ts).
 */
const PATIENCE: Partial<Record<SoundName, number>> = {
  correct: 400, combo: 400, almost: 400, wrong: 400, fanfare: 400, levelUp: 400,
  toast: 400, trash: 400, sent: 400,
  tap: 300, soft: 300, tab: 300, select: 300, on: 300, off: 300, open: 300, close: 300,
};
export const INTERFACE_SOUNDS: ReadonlySet<SoundName> = new Set(Object.keys(SAYS) as SoundName[]);
let latest: { says: number; at: number; sound: Playing } | null = null;

/** Is an interface sound that says `says` heard now? It takes the place of a lesser one that has just begun. */
function hasTheWord(says: number, now: number): boolean {
  if (!latest || now - latest.at >= TOGETHER_MS) return true;
  if (says <= latest.says) return false;
  latest.sound.stop(15);
  return true;
}

export function soundWanted(name: SoundName, fx = readFx()): boolean {
  return fx.volume > 0 && (INTERFACE_SOUNDS.has(name) ? fx.ui : fx.sounds);
}

// ---------------------------------------------------------------------------
// Buffers
// ---------------------------------------------------------------------------

const buffers = new Map<string, AudioBuffer>();

function bufferOf(name: SoundName): AudioBuffer | null {
  const rate = audioRate();
  const key = `${name}@${rate}`;
  const known = buffers.get(key);
  if (known) return known;
  const buffer = toBuffer(drawSound(name, rate));
  if (buffer) buffers.set(key, buffer);
  return buffer;
}

/** Draw the sounds ahead of time, one per idle moment: none is drawn in the middle of an animation. */
export function warmSounds(): void {
  const names = (Object.keys(SOUNDS) as SoundName[]).filter((name) => soundWanted(name));
  const idle = window.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 60));
  const step = () => {
    const name = names.pop();
    if (!name || !bufferOf(name)) return;
    idle(step);
  };
  idle(step);
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

interface CueOptions {
  at?: number;
  rate?: number;
  gain?: number;
  /** Milliseconds of picture the sound follows (audio-engine.ts). */
  join?: number;
}

export function cue(name: SoundName, { at, rate = 1, gain = 1, join }: CueOptions = {}): Playing | null {
  if (typeof window === "undefined") return null;
  const fx = readFx();
  if (!soundWanted(name, fx)) return null;
  setEffectsVolume(volumeGain(fx.volume));
  const late = PATIENCE[name];
  if (at === undefined) {
    const says = SAYS[name];
    const now = performance.now();
    if (says !== undefined && !hasTheWord(says, now)) return null;
    const sound = playBuffer(() => bufferOf(name), { rate, gain, join, late });
    if (says !== undefined) latest = { says, at: now, sound };
    return sound;
  }
  // A sound with a way to its hit (a card sliding in) may lose its beginning, never the moment of the hit.
  const lead = hitOffset(name) / rate;
  return playBuffer(() => bufferOf(name), { at: at - lead, rate, gain, join: join ?? (lead || undefined), late });
}

/** The start of a move that has sound (see audio-engine.ts); now when sounds are off. */
export function beat(): number {
  const now = performance.now();
  return readFx().sounds ? Math.max(now, nextBeat()) : now;
}

/** The same thing never sounds exactly the same twice in a row. */
const VARIATIONS = [1, 1.05, 0.96, 1.08, 0.98];
let turn = 0;
const varied = () => VARIATIONS[(turn = (turn + 1) % VARIATIONS.length)];

export const sfx = {
  /** The whole opening shuffle; it follows the picture of moves.ts `riffle`. */
  shuffle: (at?: number) => cue("shuffle", { at, join: SHUFFLE_MS }),
  /** A card lands at `at`. */
  deal: (at?: number, i?: number) => cue("deal", { at, rate: i === undefined ? varied() : VARIATIONS[i % VARIATIONS.length] }),
  /** A card starts turning over at `at`. */
  flip: (at?: number) => cue("flip", { at, join: FLIP_MS }),
  slide: (at?: number) => cue("slide", { at, rate: varied(), join: SLIDE_MS }),
  correct: (at?: number) => cue("correct", { at }),
  /** The correct chime climbing with the run, with a third note from the fifth in a row. */
  combo: (combo: number, at?: number) => cue(combo >= 5 ? "combo" : "correct", { at, rate: comboPitch(combo) }),
  almost: (at?: number) => cue("almost", { at }),
  wrong: (at?: number) => cue("wrong", { at }),
  snap: (at?: number) => cue("snap", { at, rate: varied() }),
  /** One bead of a counter; `step` climbs the scale. */
  tick: (at?: number, step = 0) => cue("tick", { at, rate: 2 ** (COMBO_STEPS[step % COMBO_STEPS.length] / 12) }),
  fanfare: (at?: number) => cue("fanfare", { at }),
  levelUp: (at?: number) => cue("levelUp", { at }),
};

// ---------------------------------------------------------------------------
// Vibration
// ---------------------------------------------------------------------------

const BUZZ = { light: 8, right: 14, wrong: [22, 45, 22], big: [18, 60, 18, 60, 30] } as const;

/** Does this device vibrate? (iPhones do not offer it to web apps; desktops only pretend.) */
export function canVibrate(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.vibrate === "function" && !!window.matchMedia?.("(pointer: coarse)").matches;
}

/** Felt at `at` (performance.now()), like the sound it goes with; now when there is none. */
export function buzz(kind: keyof typeof BUZZ, at = 0): void {
  if (!canVibrate() || !readFx().haptics) return;
  const run = () => {
    try {
      navigator.vibrate(BUZZ[kind] as number | number[]);
    } catch {
      // optional
    }
  };
  const wait = at - performance.now();
  if (wait > 8) setTimeout(run, wait);
  else run();
}

// ---------------------------------------------------------------------------
// Set-up
// ---------------------------------------------------------------------------

let started = false;

/** Once per document, from the global script: open the output at the first tap and keep the volume in step. */
export function installSounds(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  adoptAccountSounds();
  const wanted = () => {
    const fx = readFx();
    return fx.volume > 0 && (fx.sounds || fx.ui);
  };
  installAudio(wanted);
  window.addEventListener(FX_EVENT, () => setEffectsVolume(volumeGain(readFx().volume)));
  const warm = () => {
    if (!wanted()) return;
    window.removeEventListener("click", warm);
    warmSounds();
  };
  window.addEventListener("click", warm);
}
