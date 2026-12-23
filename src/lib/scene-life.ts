import type { CoverKey } from "./deck-covers";
import { DRAWN } from "./drawn.ts";

/**
 * What moves in each scene of the deck covers, and where. The still picture (`coverSrc`) is drawn
 * without these parts; each is a small file of its own (`lifeSrc`), laid over it by Scene.tsx.
 * `scripts/build-art.mjs` reads this table too: a part is drawn (scripts/art/life.mjs) in the units
 * of the whole picture (1280 × 800) and cut to its `box`, so it always lands in its place.
 * The movements are the `life-*` animations of global.css; without them every part rests where it is
 * drawn, so a person who asks for less movement sees the same picture, still.
 */
export type LifeMove =
  /** Rises `by` units and fades: steam, smoke, dust in the light. */
  | "steam"
  /** Swings to and fro around `at`, `by` degrees each way. */
  | "sway"
  /** Floats `by` units up and down, leaning a little around `at`. */
  | "bob"
  /** Slides `by` units down and back: the last wave on the sand. */
  | "wash"
  /** Slides `by` units to the left and starts again; the drawing repeats every `by` units. */
  | "pass"
  /** The rows of a field seen from a train: the far end moves `by` units, the near end ten times as much. */
  | "rows"
  /** Grows light and dim. */
  | "glow"
  /** Lit and unlit in turns. */
  | "blink"
  /** Light on water: comes and goes, softly. */
  | "shimmer"
  /** Turns round and round. */
  | "turn"
  /** Goes `by` = [x, y] units and comes back. */
  | "travel"
  /** A leaf: comes down `by` = [x, y] units, lies there, is gone. */
  | "fall"
  /** A butterfly: here and there; its wings `flap`. */
  | "flutter"
  | "flap"
  /** Handwriting: the pen goes `by` units while the line behind it is uncovered (`wipe` with `unwipe` inside). */
  | "pen"
  | "jot"
  | "wipe"
  | "unwipe";

type Box = readonly [left: number, top: number, width: number, height: number];

export interface LifePart {
  /** The drawing: /decks/life/<scene>-<art>.svg. None = only a frame for what is inside. */
  art?: string;
  /** Where it is, in units of the picture. */
  box: Box;
  move?: LifeMove;
  /** How far (see LifeMove). */
  by?: number | readonly [number, number];
  /** The fixed point of what swings, leans or turns. */
  at?: readonly [number, number];
  /** Seconds of one round, and how many of them it is ahead. */
  time?: number;
  ahead?: number;
  /** Shows what is inside only within the box, with corners of this radius. */
  pane?: number;
  /** Degrees the whole part lies turned. */
  tilt?: number;
  inside?: readonly LifePart[];
}

/** The same drawing at another place: its box moved so that (x, y) is its middle. */
const spot = (size: number, x: number, y: number): Box => [x - size / 2, y - size / 2, size, size];

export const SCENE_LIFE: Record<CoverKey, readonly LifePart[]> = {
  "cafe-matinal": [
    { art: "wisp", box: [596, 384, 40, 98], move: "steam", by: 30, time: 5 },
    { art: "wisp", box: [574, 392, 40, 98], move: "steam", by: 30, time: 5, ahead: 1.7 },
    { art: "wisp", box: [618, 394, 40, 98], move: "steam", by: 30, time: 5, ahead: 3.4 },
  ],
  bibliotheque: [
    { art: "chain", box: [672, 442, 24, 98], move: "sway", by: 4, at: [684, 444], time: 4.4 },
    ...([[470, 632, 0], [548, 596, 4], [628, 650, 8], [706, 604, 2], [786, 644, 6], [588, 560, 10]] as const).map(
      ([x, y, ahead]): LifePart => ({ art: "mote", box: spot(10, x, y), move: "steam", by: 90, time: 12, ahead }),
    ),
  ],
  fenetre: [
    { art: "puff", box: [616, 292, 40, 34], move: "steam", by: 92, time: 9 },
    { art: "puff", box: [616, 292, 40, 34], move: "steam", by: 92, time: 9, ahead: 3 },
    { art: "puff", box: [616, 292, 40, 34], move: "steam", by: 92, time: 9, ahead: 6 },
    { art: "tail", box: [564, 638, 90, 64], move: "sway", by: 4, at: [580, 654], time: 5.2, inside: [{ art: "tip", box: [566, 670, 84, 88], move: "sway", by: 15, at: [633, 686], time: 5.2, ahead: 4.5 }] },
  ],
  marche: [
    ...([[610, 233], [342, 233], [422.4, 221.5], [529.6, 221.5], [690.4, 221.5], [797.6, 221.5], [958.4, 221.5], [1069.6, 221.5]] as const).map(
      ([x, y], i): LifePart => ({ art: "halo", box: spot(64, x, y), move: "glow", time: 3.6, ahead: (i * 1.3) % 3.6 }),
    ),
    { art: "needle", box: spot(48, 880, 214), move: "sway", by: 14, at: [880, 214], time: 3.4 },
  ],
  jardin: [
    { art: "water-a", box: [626, 340, 84, 74], move: "blink", time: 0.9 },
    { art: "water-b", box: [626, 340, 84, 74], move: "blink", time: 0.9, ahead: 0.45 },
    {
      box: [772, 560, 40, 32],
      move: "flutter",
      time: 19,
      inside: [
        { art: "wing-left", box: [772, 560, 20, 32], move: "flap", at: [792, 576], time: 0.42 },
        { art: "wing-right", box: [792, 560, 20, 32], move: "flap", at: [792, 576], time: 0.42 },
      ],
    },
  ],
  bouquinistes: [
    { art: "glints-a", box: [330, 228, 740, 118], move: "shimmer", time: 4.6 },
    { art: "glints-b", box: [330, 228, 740, 118], move: "shimmer", time: 4.6, ahead: 2.3 },
    { art: "leaf", box: spot(56, 930, 92), move: "fall", by: [-150, 560], time: 13, ahead: 11 },
    { art: "leaf", box: spot(46, 560, 40), move: "fall", by: [86, 640], time: 17, ahead: 5 },
  ],
  atelier: [
    {
      box: [404.8, 266, 543.2, 364.6],
      tilt: -7,
      inside: [
        { box: [758, 418, 118, 44], pane: 0, move: "wipe", time: 12, inside: [{ art: "ink", box: [758, 418, 118, 44], move: "unwipe", time: 12 }] },
        { box: [856, 212, 316, 272], move: "pen", by: 106, time: 12, inside: [{ art: "pen", box: [856, 212, 316, 272], move: "jot", time: 12 }] },
      ],
    },
  ],
  train: [
    {
      box: [340, 108, 656, 420],
      pane: 58,
      inside: [
        { art: "clouds", box: [340, 120, 1616, 110], move: "pass", by: 960, time: 420 },
        { art: "far", box: [340, 240, 1616, 190], move: "pass", by: 960, time: 280 },
        { art: "near", box: [340, 220, 1616, 200], move: "pass", by: 960, time: 170 },
        { art: "rows", box: [190, 390, 956, 140], move: "rows", by: 7, at: [668, 390], time: 0.95 },
        { art: "trees", box: [340, 280, 1616, 130], move: "pass", by: 960, time: 84 },
        { art: "glass", box: [340, 108, 656, 420] },
      ],
    },
  ],
  port: [
    { art: "cutter", box: [352, 212, 190, 374], move: "bob", by: 4, at: [446, 566], time: 5.2, ahead: 1.4 },
    { art: "trawler", box: [810, 388, 252, 232], move: "bob", by: 4, at: [934, 590], time: 4.4, ahead: 3 },
    { art: "sloop", box: [528, 150, 316, 522], move: "bob", by: 5, at: [690, 650], time: 6 },
  ],
  montagne: [
    { art: "cabin", box: [898, 164, 78, 104], move: "travel", by: [-470, 136.4], time: 60 },
    { art: "puff", box: [762, 260, 46, 42], move: "steam", by: 96, time: 8 },
    { art: "puff", box: [762, 260, 46, 42], move: "steam", by: 96, time: 8, ahead: 2.7 },
    { art: "puff", box: [762, 260, 46, 42], move: "steam", by: 96, time: 8, ahead: 5.4 },
  ],
  plage: [
    { art: "surf", box: [0, 0, 1280, 370], move: "wash", by: 17, time: 7 },
    { art: "boat", box: [850, 24, 118, 80], move: "bob", by: 8, at: [908, 78], time: 5.4, ahead: 2 },
    { art: "ring", box: [524, 60, 88, 84], move: "bob", by: 4, at: [568, 100], time: 4.6 },
  ],
  boulangerie: [
    { art: "wisp", box: [634, 270, 44, 98], move: "steam", by: 32, time: 5.4 },
    { art: "wisp", box: [598, 282, 44, 98], move: "steam", by: 32, time: 5.4, ahead: 1.8 },
    { art: "wisp", box: [672, 284, 44, 98], move: "steam", by: 32, time: 5.4, ahead: 3.6 },
  ],
  montmartre: [
    ...([[377.6, 397, 190], [958.4, 397, 190], [494.6, 345, 104], [841.4, 345, 104], [553.1, 318, 60], [782.9, 318, 60]] as const).map(
      ([x, y, size], i): LifePart => ({ art: "halo", box: spot(size, x, y), move: "glow", time: 4.8, ahead: (i * 1.7) % 4.8 }),
    ),
    { art: "leaf", box: [404, 470, 26, 18], move: "fall", by: [96, 210], time: 11, ahead: 8 },
    { art: "leaf", box: [916, 470, 26, 18], move: "fall", by: [-120, 236], time: 14, ahead: 4 },
    { art: "leaf", box: [866, 396, 26, 18], move: "fall", by: [-84, 150], time: 17, ahead: 15 },
  ],
  cinema: [
    { art: "bulbs-a", box: [350, 40, 640, 450], move: "blink", time: 2 },
    { art: "bulbs-b", box: [350, 40, 640, 450], move: "blink", time: 2, ahead: 1 },
  ],
  moulin: [
    { art: "cloud", box: [330, 90, 190, 86], move: "travel", by: [54, 0], time: 50 },
    { art: "cloud", box: [840, 152, 150, 68], move: "travel", by: [-46, 0], time: 58 },
    { art: "sails", box: spot(448, 668, 238), move: "turn", at: [668, 238], time: 36 },
  ],
  montgolfiere: [
    { art: "little", box: [928, 216, 60, 84], move: "bob", by: 5, at: [958, 260], time: 8, ahead: 3 },
    { art: "second", box: [430, 172, 104, 146], move: "bob", by: 7, at: [482, 240], time: 10, ahead: 6 },
    { art: "great", box: [566, 44, 308, 446], move: "bob", by: 11, at: [720, 230], time: 12 },
  ],
};

export function lifeSrc(key: CoverKey, art: string): string {
  return `/decks/life/${key}-${art}.svg${DRAWN}`;
}

/** Every part of a scene, with those that lie inside others. */
export function allParts(parts: readonly LifePart[]): LifePart[] {
  return parts.flatMap((part) => [part, ...allParts(part.inside ?? [])]);
}
