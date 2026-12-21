/**
 * Game sounds, all synthesised with WebAudio (no files, no network).
 *
 * One lazily created AudioContext, resumed on the first user gesture, master volume 0.35.
 * A sound is skipped while a pronunciation plays (`whileSpeaking` / speechSynthesis.speaking):
 * game sfx never talk over a word.
 */

import { readFx } from "./motion";

export const MASTER_VOLUME = 0.35;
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

// ---------------------------------------------------------------------------
// Context, gesture unlock, speech ducking
// ---------------------------------------------------------------------------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let enabled = true;
let speaking = 0;

/** The round decides (account setting AND this device's switch). */
export function setSfxEnabled(on: boolean) {
  enabled = on;
}

/** Track a pronunciation promise: while it is pending, sfx stay silent. */
export function whileSpeaking<T>(promise: Promise<T>): Promise<T> {
  speaking += 1;
  const done = () => {
    speaking = Math.max(0, speaking - 1);
  };
  promise.then(done, done);
  return promise;
}

function speechBusy(): boolean {
  try {
    return speaking > 0 || (typeof window !== "undefined" && "speechSynthesis" in window && window.speechSynthesis.speaking);
  } catch {
    return speaking > 0;
  }
}

function audio(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = MASTER_VOLUME;
    master.connect(ctx.destination);
    return ctx;
  } catch {
    return null;
  }
}

/** Create and resume the context on the first tap/key (browsers refuse before a gesture). */
export function unlockAudio(): () => void {
  if (typeof window === "undefined") return () => undefined;
  const go = () => {
    void audio()?.resume();
  };
  const events = ["pointerdown", "keydown", "touchend"] as const;
  events.forEach((e) => window.addEventListener(e, go, { once: true, passive: true }));
  return () => events.forEach((e) => window.removeEventListener(e, go));
}

/** Run `build` against the context when sounds are allowed right now. */
function sound(build: (c: AudioContext, out: AudioNode, t: number) => void) {
  if (!enabled || speechBusy() || !readFx().sounds) return;
  const c = audio();
  if (!c || !master) return;
  if (c.state === "suspended") void c.resume();
  try {
    build(c, master, c.currentTime + 0.01);
  } catch {
    // audio is optional
  }
}

// ---------------------------------------------------------------------------
// Building blocks
// ---------------------------------------------------------------------------

function env(c: AudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

/** A short filtered-noise tick: the paper of a card. */
function tick(c: AudioContext, out: AudioNode, t: number, freq: number, q: number, peak: number, decay: number, type: BiquadFilterType = "bandpass") {
  if (!noise) {
    noise = c.createBuffer(1, Math.floor(c.sampleRate * 0.4), c.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f).connect(env(c, out, t, peak, 0.003, decay));
  src.start(t, Math.random() * 0.2, decay + 0.05);
}

function note(c: AudioContext, out: AudioNode, t: number, freq: number, peak: number, decay: number, type: OscillatorType = "sine") {
  const g = env(c, out, t, peak, 0.012, decay);
  const o = c.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  o.connect(g);
  o.start(t);
  o.stop(t + decay + 0.05);
}

/** A bell-ish note: the tone plus a quiet octave and a twelfth above. */
function chime(c: AudioContext, out: AudioNode, t: number, freq: number, peak: number, decay: number) {
  note(c, out, t, freq, peak, decay);
  note(c, out, t, freq * 2, peak * 0.3, decay * 0.6);
  note(c, out, t, freq * 3, peak * 0.1, decay * 0.4);
}

// ---------------------------------------------------------------------------
// The sounds
// ---------------------------------------------------------------------------

export const sfx = {
  /** Riffle: a burst of short clicks that speeds up, like thumbing a deck. */
  shuffle() {
    sound((c, out, t) => {
      for (let i = 0; i < 16; i++) tick(c, out, t + i * 0.036 + (i % 3) * 0.004, 2200 + ((i * 457) % 1800), 3, 0.5, 0.03);
    });
  },
  /** One card slapped on the table. `i` varies the pitch a little. */
  deal(i = 0) {
    sound((c, out, t) => {
      tick(c, out, t, 1300 + (i % 4) * 140, 1.2, 0.7, 0.07);
      note(c, out, t, 120 + (i % 3) * 10, 0.25, 0.08);
    });
  },
  /** A card turned over: a soft rising swish. */
  flip() {
    sound((c, out, t) => {
      tick(c, out, t, 1800, 0.8, 0.45, 0.14, "highpass");
      tick(c, out, t + 0.06, 3200, 1.5, 0.3, 0.08);
    });
  },
  /** Bright two-note chime. */
  correct() {
    sound((c, out, t) => {
      chime(c, out, t, 784, 0.4, 0.32);
      chime(c, out, t + 0.09, 1175, 0.4, 0.4);
    });
  },
  /** Soft low thud: a falling sine and a muffled knock. Never harsh. */
  wrong() {
    sound((c, out, t) => {
      const g = env(c, out, t, 0.55, 0.01, 0.22);
      const o = c.createOscillator();
      o.type = "sine";
      o.frequency.setValueAtTime(170, t);
      o.frequency.exponentialRampToValueAtTime(80, t + 0.2);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.3);
      tick(c, out, t, 420, 0.7, 0.25, 0.06, "lowpass");
    });
  },
  /** The correct chime climbing a pentatonic scale with the combo, capped at an octave. */
  combo(combo: number) {
    sound((c, out, t) => {
      const base = 784 * comboPitch(combo);
      chime(c, out, t, base, 0.4, 0.3);
      chime(c, out, t + 0.08, base * 1.5, 0.4, 0.36);
      if (combo >= 5) chime(c, out, t + 0.16, base * 2, 0.3, 0.4);
    });
  },
  /** Two tiles clicking together. */
  snap() {
    sound((c, out, t) => {
      note(c, out, t, 520, 0.4, 0.06, "triangle");
      tick(c, out, t, 2600, 2, 0.5, 0.025);
    });
  },
  /** End of round: a rising arpeggio that lands on a held chord (~1.3 s). */
  fanfare() {
    sound((c, out, t) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(c, out, t + i * 0.12, f, 0.32, 0.3, "triangle"));
      const land = t + 0.5;
      [523.25, 659.25, 783.99, 1046.5].forEach((f) => chime(c, out, land, f, 0.22, 0.8));
    });
  },
  /** Tiny tick while XP counts up. */
  tick() {
    sound((c, out, t) => note(c, out, t, 1900, 0.18, 0.03));
  },
};
