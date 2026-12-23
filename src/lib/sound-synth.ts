/**
 * The app's sounds, drawn in code: no audio files and nothing to download.
 *
 * Every recipe returns mono samples (-1..1) for a sample rate, so it runs anywhere: the engine
 * (audio-engine.ts) keeps the result in a buffer, and the unit tests measure it in Node.
 *
 * The palette is one small family, soft paper and little wooden bars, and every note belongs to
 * G major pentatonic (G A B D E), so two sounds that overlap always agree. Interface sounds are
 * quieter and shorter than game sounds. Levels are set by measured loudness, not by ear.
 */

import {
  DEAL_LAND_MS,
  FANFARE_CHORD_MS,
  FLIP_LAND_MS,
  LEVEL_UP_CHORD_MS,
  SHUFFLE_CARDS,
  SHUFFLE_MS,
  SHUFFLE_SPLIT_MS,
  SHUFFLE_SQUARE_MS,
  shuffleLanding,
} from "./timeline";

export type SoundName =
  // games
  | "shuffle"
  | "deal"
  | "flip"
  | "slide"
  | "correct"
  | "combo"
  | "almost"
  | "wrong"
  | "snap"
  | "tick"
  | "fanfare"
  | "levelUp"
  // interface
  | "tap"
  | "soft"
  | "tab"
  | "on"
  | "off"
  | "select"
  | "open"
  | "close"
  | "trash"
  | "toast"
  | "sent";

type Samples = Float32Array;

interface Recipe {
  /** Loudness of the loudest 50 ms, in dB (LUFS-like): games about -24, the interface about -34. */
  loud: number;
  /** Seconds from the first sample to the moment the ear takes as "now" (a card touching the table). */
  hit?: number;
  draw(rate: number): Samples;
}

// ---------------------------------------------------------------------------
// Notes of the key
// ---------------------------------------------------------------------------

const E4 = 329.63;
const G4 = 392;
const A4 = 440;
const B4 = 493.88;
const D5 = 587.33;
const G5 = 783.99;
const A5 = 880;
const B5 = 987.77;
const D6 = 1174.66;
const E6 = 1318.51;
const G6 = 1567.98;
const B6 = 1975.53;
const D7 = 2349.32;

// ---------------------------------------------------------------------------
// Tools
// ---------------------------------------------------------------------------

const TAU = Math.PI * 2;

const blank = (rate: number, seconds: number): Samples => new Float32Array(Math.ceil(rate * seconds));

/** Repeatable noise (-1..1): a sound is identical every time it is drawn. */
function noise(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1;
  };
}

/** One partial: a sine that starts fast and dies away. `ring` = seconds until it is 60 dB down. */
function partial(out: Samples, rate: number, at: number, freq: number, amp: number, ring: number, attack = 0.002): void {
  if (freq >= rate * 0.45) return;
  const cos = Math.cos((TAU * freq) / rate);
  const sin = Math.sin((TAU * freq) / rate);
  const fall = Math.exp(-6.908 / (ring * rate));
  const up = 1 - Math.exp(-1 / (attack * rate));
  const start = Math.round(at * rate);
  const end = Math.min(out.length, start + Math.ceil(ring * 1.2 * rate));
  let re = 1;
  let im = 0;
  let level = amp;
  let rise = 0;
  for (let i = start; i < end; i++) {
    rise += (1 - rise) * up;
    out[i] += im * level * rise;
    const next = re * cos - im * sin;
    im = re * sin + im * cos;
    re = next;
    level *= fall;
  }
}

/**
 * Filtered noise from `at` for `seconds`. `shape` gives the envelope for 0..1, the band-pass
 * moves from `from` to `to` Hz, and `rough` (0..1) breaks the noise up into fibres: paper is
 * never a smooth hiss. Everything above ~6 kHz is rounded off, so nothing sounds sharp.
 */
function rub(
  out: Samples,
  rate: number,
  at: number,
  seconds: number,
  seed: number,
  o: { from: number; to?: number; q?: number; amp: number; rough?: number; shape: (x: number) => number },
): void {
  const random = noise(seed);
  const n = Math.ceil(seconds * rate);
  const start = Math.round(at * rate);
  const to = o.to ?? o.from;
  const k = 1 / (o.q ?? 0.9);
  const rough = o.rough ?? 0;
  // The fibres: random steps at ~140 Hz, joined smoothly.
  const grain = Math.max(1, Math.round(rate / 140));
  let g0 = Math.abs(random());
  let g1 = Math.abs(random());
  const soft = 1 - Math.exp((-TAU * 6000) / rate);
  let round = 0;
  let ic1 = 0;
  let ic2 = 0;
  let a1 = 0;
  let a2 = 0;
  for (let i = 0; i < n && start + i < out.length; i++) {
    const x = i / n;
    if (i % 32 === 0) {
      const freq = Math.min(rate * 0.45, o.from * (to / o.from) ** x);
      const g = Math.tan((Math.PI * freq) / rate);
      a1 = 1 / (1 + g * (g + k));
      a2 = g * a1;
    }
    if (i % grain === 0) {
      g0 = g1;
      g1 = Math.abs(random());
    }
    const blend = (i % grain) / grain;
    const fibre = 1 - rough + rough * 1.6 * (g0 + (g1 - g0) * blend);
    // Band-pass (topology-preserving state variable filter), unity gain at the centre.
    const v3 = random() - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + (a2 * a2 * v3) / a1;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    round += (v1 * k - round) * soft;
    if (start + i >= 0) out[start + i] += round * o.amp * fibre * o.shape(x);
  }
}

/** Envelopes for `rub`: a hit that dies away, and a stroke that swells and leaves. */
const hit = (x: number) => (x < 0.02 ? x / 0.02 : Math.exp(-5.2 * (x - 0.02)) * (1 - x));
const stroke = (peak: number) => (x: number) => {
  const y = x < peak ? x / peak : 1 - (x - peak) / (1 - peak);
  return y * y * (3 - 2 * y);
};

/** A small wooden bar hit with a felt mallet: the note, two short inharmonic partials, the knock. */
function bar(out: Samples, rate: number, at: number, freq: number, amp: number, ring: number, hard = 0.5): void {
  partial(out, rate, at, freq, amp, ring, 0.0022);
  partial(out, rate, at, freq * 3.93, amp * 0.34 * hard, ring * 0.3, 0.0012);
  partial(out, rate, at, freq * 9.4, amp * 0.1 * hard, ring * 0.1, 0.0008);
  rub(out, rate, at, 0.022, Math.round(freq), { from: Math.min(2600, freq * 2.4), q: 0.7, amp: amp * 0.55 * hard, shape: hit });
}

/** A bar with a breath of a bell on top: the reward notes. */
function bell(out: Samples, rate: number, at: number, freq: number, amp: number, ring: number): void {
  bar(out, rate, at, freq, amp, ring, 0.45);
  partial(out, rate, at, freq * 2, amp * 0.24, ring * 0.75, 0.004);
  partial(out, rate, at, freq * 3, amp * 0.07, ring * 0.45, 0.004);
}

/** The edge of a card: a dry tick of paper with a little body. */
function edge(out: Samples, rate: number, at: number, seed: number, amp: number, freq = 2900): void {
  rub(out, rate, at, 0.028, seed, { from: freq, to: freq * 0.7, q: 0.8, amp, shape: hit });
  partial(out, rate, at, 520 + (seed % 5) * 34, amp * 0.16, 0.035, 0.0006);
}

/** A card put down on a wooden table: a flat slap, the air under it and the wood. */
function slap(out: Samples, rate: number, at: number, seed: number, amp: number): void {
  rub(out, rate, at, 0.075, seed, { from: 1750, to: 900, q: 0.6, amp, shape: hit });
  partial(out, rate, at, 214, amp * 0.55, 0.12, 0.0015);
  partial(out, rate, at, 431, amp * 0.42, 0.1, 0.001);
  partial(out, rate, at, 905, amp * 0.16, 0.05, 0.0008);
}

// ---------------------------------------------------------------------------
// The sounds
// ---------------------------------------------------------------------------

export const SOUNDS: Record<SoundName, Recipe> = {
  /** The whole opening shuffle, on the same timeline as the picture (timeline.ts). */
  shuffle: {
    loud: -23.5,
    draw(rate) {
      const out = blank(rate, SHUFFLE_MS / 1000 + 0.14);
      rub(out, rate, 0.01, SHUFFLE_SPLIT_MS / 1000 - 0.02, 11, { from: 1300, to: 2300, q: 0.6, amp: 0.34, rough: 0.7, shape: stroke(0.35) });
      for (let i = 0; i < SHUFFLE_CARDS; i++) {
        const at = shuffleLanding(i) / 1000;
        // Two edges per card: the thumb lets one go just before the pile takes it.
        edge(out, rate, at - 0.013, 40 + i * 7, 0.34 + (i % 3) * 0.05, 3500 + ((i * 431) % 900));
        edge(out, rate, at, 41 + i * 7, 0.62 + (i % 4) * 0.06, 2500 + ((i * 613) % 1100));
      }
      const square = SHUFFLE_SQUARE_MS / 1000;
      slap(out, rate, square, 5, 0.4);
      return out;
    },
  },

  /** A card slides in and lands. */
  deal: {
    loud: -24,
    hit: DEAL_LAND_MS / 1000,
    draw(rate) {
      const land = DEAL_LAND_MS / 1000;
      const out = blank(rate, land + 0.19);
      rub(out, rate, 0.03, land - 0.015, 21, { from: 1700, to: 3000, q: 0.7, amp: 0.3, rough: 0.6, shape: stroke(0.7) });
      slap(out, rate, land, 22, 0.9);
      return out;
    },
  },

  /** A card turned over: paper through the air, then flat on the table. */
  flip: {
    loud: -25,
    draw(rate) {
      const land = FLIP_LAND_MS / 1000;
      const out = blank(rate, land + 0.17);
      rub(out, rate, 0, land * 0.78, 31, { from: 950, to: 3200, q: 0.75, amp: 0.55, rough: 0.55, shape: stroke(0.55) });
      slap(out, rate, land, 32, 0.5);
      return out;
    },
  },

  /** A finished card pushed off the table. */
  slide: {
    loud: -28,
    draw(rate) {
      const out = blank(rate, 0.27);
      rub(out, rate, 0, 0.24, 61, { from: 2500, to: 1050, q: 0.7, amp: 0.6, rough: 0.65, shape: stroke(0.28) });
      return out;
    },
  },

  /** Right: a fourth up onto the home note's fifth, bright and short. */
  correct: {
    loud: -20,
    draw(rate) {
      const out = blank(rate, 0.95);
      bell(out, rate, 0, G5, 0.8, 0.55);
      bell(out, rate, 0.085, D6, 0.85, 0.85);
      return out;
    },
  },

  /** Right, from the fifth in a row: three notes. Played higher as the run grows. */
  combo: {
    loud: -19.5,
    draw(rate) {
      const out = blank(rate, 1.05);
      bell(out, rate, 0, G5, 0.75, 0.5);
      bell(out, rate, 0.075, D6, 0.8, 0.6);
      bell(out, rate, 0.15, G6, 0.75, 0.9);
      return out;
    },
  },

  /** Nearly: right word, small slip. One step down, no sparkle. */
  almost: {
    loud: -21.5,
    draw(rate) {
      const out = blank(rate, 0.6);
      bar(out, rate, 0, B4, 0.8, 0.32, 0.5);
      bar(out, rate, 0.11, A4, 0.75, 0.42, 0.45);
      return out;
    },
  },

  /** Wrong: two muted bars falling a third. Soft on purpose, and high enough for a phone speaker. */
  wrong: {
    loud: -21.5,
    draw(rate) {
      const out = blank(rate, 0.62);
      bar(out, rate, 0, G4, 0.8, 0.2, 0.8);
      partial(out, rate, 0, G4 * 2, 0.3, 0.11, 0.002);
      bar(out, rate, 0.12, E4, 0.95, 0.32, 0.8);
      partial(out, rate, 0.12, E4 * 2, 0.36, 0.17, 0.002);
      return out;
    },
  },

  /** Two tiles clicking together. */
  snap: {
    loud: -23,
    draw(rate) {
      const out = blank(rate, 0.2);
      bar(out, rate, 0, D6, 0.6, 0.06, 1);
      bar(out, rate, 0.026, G6, 0.8, 0.1, 1);
      edge(out, rate, 0.026, 71, 0.5, 3200);
      return out;
    },
  },

  /** One bead of a counter. */
  tick: {
    loud: -33,
    draw(rate) {
      const out = blank(rate, 0.09);
      bar(out, rate, 0, D7, 0.6, 0.06, 0.4);
      return out;
    },
  },

  /** End of a round: a run up the scale that lands on the open chord. */
  fanfare: {
    loud: -19,
    draw(rate) {
      const out = blank(rate, 1.9);
      [D5, G5, B5, D6].forEach((note, i) => bell(out, rate, i * 0.095, note, 0.5 + i * 0.05, 0.42));
      // The chord is rolled from the bottom, as a hand would.
      [G4, D5, G5, B5, D6, G6].forEach((note, i) => bell(out, rate, FANFARE_CHORD_MS / 1000 + i * 0.014, note, 0.42 - i * 0.02, 1.25));
      return out;
    },
  },

  /** A new level: the fanfare with a longer climb and a last glitter. */
  levelUp: {
    loud: -18.5,
    draw(rate) {
      const out = blank(rate, 2.5);
      [G4, B4, D5, G5, B5, D6].forEach((note, i) => bell(out, rate, i * 0.085, note, 0.44 + i * 0.03, 0.4));
      [G4, D5, G5, B5, D6, G6].forEach((note, i) => bell(out, rate, LEVEL_UP_CHORD_MS / 1000 + i * 0.016, note, 0.42 - i * 0.02, 1.4));
      [E6, G6, B6, D7, B6, D7].forEach((note, i) => partial(out, rate, 0.86 + i * 0.07, note, 0.1 - i * 0.009, 0.5, 0.004));
      return out;
    },
  },

  // ---- Interface: short, dry and quiet ----

  /** A main button. */
  tap: {
    loud: -31,
    draw(rate) {
      const out = blank(rate, 0.12);
      bar(out, rate, 0, D5, 0.8, 0.075, 0.7);
      return out;
    },
  },

  /** Any other button. */
  soft: {
    loud: -35,
    draw(rate) {
      const out = blank(rate, 0.08);
      bar(out, rate, 0, A5, 0.7, 0.045, 0.6);
      return out;
    },
  },

  /** A tab: the same wood, a page turning under it. Each tab has its own note. */
  tab: {
    loud: -32,
    draw(rate) {
      const out = blank(rate, 0.16);
      rub(out, rate, 0, 0.1, 81, { from: 1500, to: 2600, q: 0.7, amp: 0.2, rough: 0.6, shape: stroke(0.3) });
      bar(out, rate, 0, D5, 0.8, 0.1, 0.55);
      return out;
    },
  },

  /** A switch turned on (up a fourth) or off (down a fourth). */
  on: {
    loud: -31,
    draw(rate) {
      const out = blank(rate, 0.2);
      bar(out, rate, 0, D5, 0.6, 0.06, 0.8);
      bar(out, rate, 0.06, G5, 0.85, 0.11, 0.7);
      return out;
    },
  },
  off: {
    loud: -32,
    draw(rate) {
      const out = blank(rate, 0.2);
      bar(out, rate, 0, G5, 0.6, 0.055, 0.7);
      bar(out, rate, 0.06, D5, 0.8, 0.1, 0.6);
      return out;
    },
  },

  /** An option picked in a list or a segmented control. */
  select: {
    loud: -33,
    draw(rate) {
      const out = blank(rate, 0.1);
      bar(out, rate, 0, B5, 0.8, 0.06, 0.6);
      return out;
    },
  },

  /** A sheet of paper coming up, and going back down. */
  open: {
    loud: -33,
    draw(rate) {
      const out = blank(rate, 0.3);
      rub(out, rate, 0, 0.24, 91, { from: 800, to: 2500, q: 0.7, amp: 0.5, rough: 0.7, shape: stroke(0.45) });
      bar(out, rate, 0.2, D5, 0.16, 0.07, 0.4);
      return out;
    },
  },
  close: {
    loud: -34,
    draw(rate) {
      const out = blank(rate, 0.24);
      rub(out, rate, 0, 0.2, 92, { from: 2300, to: 800, q: 0.7, amp: 0.5, rough: 0.7, shape: stroke(0.3) });
      return out;
    },
  },

  /** Something thrown away: paper crumpled in two squeezes. */
  trash: {
    loud: -30,
    draw(rate) {
      const out = blank(rate, 0.36);
      const random = noise(101);
      for (let i = 0; i < 22; i++) {
        const x = i / 21;
        // Two squeezes: dense at 60 ms and again at 210 ms.
        const at = 0.004 + 0.3 * x + 0.012 * random();
        const press = Math.exp(-(((at - 0.06) / 0.045) ** 2)) + 0.75 * Math.exp(-(((at - 0.21) / 0.05) ** 2));
        rub(out, rate, Math.max(0, at), 0.02 + 0.014 * Math.abs(random()), 200 + i, {
          from: 1700 + 2600 * Math.abs(random()),
          q: 1.1,
          amp: 0.25 + 0.75 * press,
          rough: 0.5,
          shape: hit,
        });
      }
      return out;
    },
  },

  /** A notice appears. */
  toast: {
    loud: -31,
    draw(rate) {
      const out = blank(rate, 0.42);
      bar(out, rate, 0, B5, 0.55, 0.16, 0.35);
      bar(out, rate, 0.075, D6, 0.6, 0.28, 0.35);
      return out;
    },
  },

  /** A message leaves. */
  sent: {
    loud: -31,
    draw(rate) {
      const out = blank(rate, 0.42);
      rub(out, rate, 0, 0.17, 111, { from: 1100, to: 3400, q: 0.8, amp: 0.4, rough: 0.5, shape: stroke(0.6) });
      bar(out, rate, 0.13, D6, 0.5, 0.24, 0.35);
      return out;
    },
  },
};

// ---------------------------------------------------------------------------
// Loudness and finishing
// ---------------------------------------------------------------------------

/** Weigh samples like an ear does (ITU-R BS.1770): less bass, a little more treble. */
export function kWeighted(samples: Samples, rate: number): Samples {
  const out = new Float32Array(samples.length);
  const shelf = Math.tan((Math.PI * 1681.974) / rate);
  const vh = 10 ** (3.99984 / 20);
  const vb = vh ** 0.49966677;
  const s0 = 1 + shelf / 0.70717524 + shelf * shelf;
  const b0 = (vh + (vb * shelf) / 0.70717524 + shelf * shelf) / s0;
  const b1 = (2 * (shelf * shelf - vh)) / s0;
  const b2 = (vh - (vb * shelf) / 0.70717524 + shelf * shelf) / s0;
  const a1 = (2 * (shelf * shelf - 1)) / s0;
  const a2 = (1 - shelf / 0.70717524 + shelf * shelf) / s0;
  const high = Math.tan((Math.PI * 38.1355) / rate);
  const h0 = 1 + high / 0.50032704 + high * high;
  const c1 = (2 * (high * high - 1)) / h0;
  const c2 = (1 - high / 0.50032704 + high * high) / h0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
  for (let i = 0; i < samples.length; i++) {
    const x = samples[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    const z = y - 2 * y1 + y2 - c1 * z1 - c2 * z2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    z2 = z1;
    z1 = z;
    out[i] = z;
  }
  return out;
}

/** Loudness of the loudest `windowMs` of a sound, in dB. */
export function loudness(samples: Samples, rate: number, windowMs = 50): number {
  const weighted = kWeighted(samples, rate);
  const size = Math.min(weighted.length, Math.max(1, Math.round((rate * windowMs) / 1000)));
  let sum = 0;
  let best = 0;
  for (let i = 0; i < weighted.length; i++) {
    sum += weighted[i] * weighted[i];
    if (i >= size) sum -= weighted[i - size] * weighted[i - size];
    if (sum > best) best = sum;
  }
  return -0.691 + 10 * Math.log10(best / size + 1e-12);
}

const PEAK = 0.9;

/** A finished sound: at its level, never clipping, and silent at both ends (no clicks). */
export function drawSound(name: SoundName, rate: number): Samples {
  const recipe = SOUNDS[name];
  const out = recipe.draw(rate);
  // The last 8 ms fade out, whatever is still ringing.
  const fade = Math.min(out.length, Math.round(rate * 0.008));
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  out[0] = 0;
  let peak = 0;
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]));
  const gain = Math.min(10 ** ((recipe.loud - loudness(out, rate)) / 20), PEAK / (peak || 1));
  for (let i = 0; i < out.length; i++) out[i] *= gain;
  return out;
}

/** Milliseconds from the start of a sound to its hit (0 for most). */
export const hitOffset = (name: SoundName): number => (SOUNDS[name].hit ?? 0) * 1000;
