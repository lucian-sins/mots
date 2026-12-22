/**
 * Avatar drawing: one small function per part, each returning framework-neutral
 * nodes. `avatar-render.ts` turns the same tree into a string (server) or
 * Preact vnodes (client), so both outputs are identical.
 * Flat "sticker" style: no gradients. Depth comes from a few flat tones: a darker
 * underside, a soft highlight shape and low-opacity shade shapes.
 *
 * Geometry: the head, hair, face and headwear are drawn in "head space" (face centre
 * (0,-8), chin y=23) inside one group that scales and positions them on the shoulders
 * (`HEAD_T`). The body is drawn in avatar space (viewBox -70..70, neck base y≈30).
 */

import { ACCENT_COLORS, BACKGROUNDS, HAIR_COLORS, HAIRS, SKINS, type AvatarConfig } from "./avatar";

export type Attrs = Record<string, string | number>;
export interface SvgNode {
  tag: string;
  attrs: Attrs;
  children?: (SvgNode | string)[];
}

const el = (tag: string, attrs: Attrs, children?: (SvgNode | string)[]): SvgNode => ({ tag, attrs, children });
const path = (d: string, fill: string, extra: Attrs = {}) => el("path", { d, fill, ...extra });
/** Stroked path. Round caps and joins are inherited from the root group (see avatar-render.ts). */
const stroke = (d: string, color: string, width: number, extra: Attrs = {}) =>
  el("path", { d, fill: "none", stroke: color, "stroke-width": width, ...extra });
const circle = (cx: number, cy: number, r: number, fill: string, extra: Attrs = {}) => el("circle", { cx, cy, r, fill, ...extra });
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Attrs = {}) =>
  el("ellipse", { cx, cy, rx, ry, fill, ...extra });
const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, extra: Attrs = {}) =>
  el("rect", { x, y, width, height, rx, fill, ...extra });
const group = (transform: string, nodes: SvgNode[]) => el("g", { transform }, nodes);
/** The nodes plus their mirror image around x = 0 (write the left side only). */
const mir = (nodes: SvgNode[]): SvgNode[] => [...nodes, group("scale(-1,1)", nodes)];

// ---------------------------------------------------------------------------
// Colour helpers

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function toHex(rgb: number[]): string {
  return "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase();
}
/** Darken a #RRGGBB colour by `pct` percent. */
export function darken(hex: string, pct: number): string {
  return toHex(channels(hex).map((v) => v * (1 - pct / 100)));
}
/** Lighten a #RRGGBB colour towards white by `pct` percent. */
export function lighten(hex: string, pct: number): string {
  return toHex(channels(hex).map((v) => v + (255 - v) * (pct / 100)));
}

const INK = "#2A211C";
const IRIS = "#4A3528";
const CREAM = "#F5F1EA";
const GOLD = "#D9A441";
const BLUSH = "#E9A38F";

export interface Palette {
  skin: string;
  /** Skin in shade: nose, ear lines, cheek and neck shadows. */
  skinShade: string;
  mouth: string;
  hair: string;
  hairDark: string;
  hairDeep: string;
  hairLight: string;
  top: string;
  topDark: string;
  acc: string;
  accDark: string;
  bg: string;
}

export function paletteOf(c: AvatarConfig): Palette {
  const skin = SKINS[c.skin].hex;
  const hair = HAIR_COLORS[c.hairColor].hex;
  const top = ACCENT_COLORS[c.topColor].hex;
  const acc = ACCENT_COLORS[c.accColor].hex;
  return {
    skin,
    skinShade: darken(skin, 20),
    mouth: darken(skin, 45),
    hair,
    hairDark: darken(hair, 17),
    hairDeep: darken(hair, 36),
    hairLight: lighten(hair, 30),
    top,
    topDark: darken(top, 22),
    acc,
    accDark: darken(acc, 22),
    bg: BACKGROUNDS[c.bg].hex,
  };
}

const round = (v: number) => Math.round(v * 10) / 10;

/** Circles placed along an arc around (cx, cy); angles in degrees, 0 = right, -90 = up. */
function ring(cx: number, cy: number, radius: number, from: number, to: number, n: number, r: number, fill: string): SvgNode[] {
  const out: SvgNode[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180;
    out.push(circle(round(cx + radius * Math.cos(a)), round(cy + radius * Math.sin(a)), r, fill));
  }
  return out;
}

/** Head space → avatar space: a larger head sitting low on the shoulders (short neck). */
const HEAD_T = "translate(0,3) scale(1.1)";
const onHead = (nodes: SvgNode[]): SvgNode[] => [group(HEAD_T, nodes)];

// ---------------------------------------------------------------------------
// Hair. Each style has up to four parts:
//   back  behind the body and the head (volume, hair that hangs behind the shoulders)
//   over  in front of the clothes, behind the face (locks that fall over the shoulders)
//   top   the front layer (crown, fringe, hairline)
//   knot  buns on top (hidden under hats)

interface HairArt {
  back?: (p: Palette) => SvgNode[];
  over?: (p: Palette) => SvgNode[];
  top: (p: Palette) => SvgNode[];
  knot?: (p: Palette) => SvgNode[];
}

/** A hair shape with a darker rim underneath: gives the hairline and the fringe some depth. */
const rim = (d: string, p: Palette, dy = 2): SvgNode[] => [path(d, p.hairDark), path(d, p.hair, { transform: `translate(0,${-dy})` })];
/** One soft highlight band. */
const shine = (d: string, p: Palette, w = 3): SvgNode => stroke(d, p.hairLight, w, { opacity: 0.42 });
/** Fine strand lines (a few, thin and low contrast, so they fade out at small sizes). */
const strands = (d: string, p: Palette, w = 1.1): SvgNode => stroke(d, p.hairDeep, w, { opacity: 0.5 });
const hairDark = (d: string, p: Palette, opacity = 0.55): SvgNode => path(d, p.hairDeep, { opacity });

const SKULL = "M-33,-8 Q-37,-46 0,-46 Q37,-46 33,-8Z";
const skull = (p: Palette): SvgNode => path(SKULL, p.hair);
/** Slicked-back crown with a hairline: for styles whose interest is elsewhere. */
const SLICKED = "M-31,-12 Q-31,-44 0,-42 Q31,-44 31,-12 Q22,-28 0,-28 Q-18,-32 -31,-12Z";
const slicked = (p: Palette): SvgNode[] => [...rim(SLICKED, p), shine("M-17,-37 Q-2,-44 14,-39", p)];

/** The part of the back hair that sits behind the neck: a darker tone for depth. */
const napeShade = (p: Palette, h = 42): SvgNode => hairDark(`M-21,2 Q0,-3 21,2 L23,${h} L-23,${h}Z`, p, 0.45);

/** One lock of hair that falls over the left shoulder, ending at y = `end`. */
function lock(p: Palette, end: number, out = 33): SvgNode[] {
  const mid = (end + 14) / 2;
  return [
    path(`M-25,-6 Q${-out - 2},12 ${-out},${mid} Q${-out - 1},${end - 6} ${-out + 3},${end} Q${-out + 9},${end + 5} -20,${end - 3} Q-19,${mid} -19,16 Q-19,6 -21,-2Z`, p.hair),
    path(`M-19,18 Q-19,${mid} -20,${end - 3} Q${-out + 9},${end + 5} ${-out + 3},${end} Q${-out + 10},${end - 4} -22,${mid}Z`, p.hairDark, { opacity: 0.7 }),
    shine(`M${-out + 4},14 Q${-out + 1},${mid} ${-out + 5},${end - 10}`, p, 2.2),
  ];
}

/** Shorter, darker sides and temples for the styles that are long on top. */
const fadedSides = (p: Palette): SvgNode[] =>
  mir([path("M-31,-10 Q-34,-30 -26,-38 L-24,-18 Q-27,-12 -29,-5 Q-31,-6 -31,-10Z", p.hairDark), shine("M-29,-24 Q-28,-30 -26,-34", p, 1.6)]);

const ART: Record<AvatarConfig["hair"], HairArt> = {
  none: { top: () => [] },
  short: {
    top: (p) => [
      ...rim("M-31,-12 Q-31,-44 0,-46 Q31,-45 31,-12 Q27,-21 21,-25 L17,-22 L13,-28 L8,-23 L3,-29 L-2,-23 L-8,-28 L-12,-23 Q-22,-27 -31,-12Z", p),
      path("M-22,-40 Q-6,-55 14,-48 Q25,-44 26,-35 Q4,-44 -22,-40Z", p.hair),
      shine("M-16,-43 Q-4,-51 11,-47", p),
      strands("M-14,-39 Q-4,-44 8,-41 M12,-37 Q20,-36 25,-29 M-25,-27 Q-24,-32 -20,-35", p),
    ],
  },
  buzz: {
    top: (p) => [
      path("M-29.5,-15 Q-31,-39 0,-39.5 Q31,-39 29.5,-15 Q22,-27 0,-28 Q-22,-27 -29.5,-15Z", p.hair, { opacity: 0.5 }),
      shine("M-14,-35 Q0,-39 14,-35", p, 2.6),
    ],
  },
  wavy: {
    top: (p) => [
      ...rim(
        "M-32,-10 Q-37,-54 0,-51 Q37,-54 32,-10 Q31,-20 27,-24 Q23,-31 16,-26 Q10,-34 2,-27 Q-6,-34 -13,-26 Q-20,-31 -25,-23 Q-30,-20 -32,-10Z",
        p,
      ),
      shine("M-22,-44 Q-10,-52 4,-47", p),
      strands("M-20,-42 Q-10,-48 0,-42 Q10,-36 20,-44 M-24,-33 Q-14,-39 -6,-33 M8,-33 Q16,-38 24,-33", p, 1.4),
    ],
  },
  "curly-short": {
    back: (p) => ring(0, -10, 30, 195, 345, 9, 10, p.hair),
    top: (p) => [
      ...rim("M-30,-12 Q-30,-36 0,-36 Q30,-36 30,-12 Q20,-24 0,-24 Q-20,-24 -30,-12Z", p),
      ...[[-17, -35, 9], [-5, -40, 10], [8, -40, 10], [19, -34, 9], [-27, -24, 8], [27, -24, 8]].map(([x, y, r]) => circle(x, y, r, p.hair)),
      shine("M-21,-39 Q-17,-43 -12,-41 M-9,-45 Q-4,-48 1,-46 M5,-45 Q10,-47 14,-44", p, 2),
      strands("M-14,-32 Q-11,-35 -8,-32 M2,-34 Q5,-37 8,-34 M14,-32 Q17,-35 20,-31 M-26,-22 Q-23,-26 -20,-22", p, 1.2),
    ],
  },
  "side-swept": {
    back: (p) => [skull(p)],
    top: (p) => [
      ...rim("M-32,-10 Q-36,-46 -4,-47 Q36,-46 32,-12 Q31,-22 27,-27 Q15,-13 -4,-25 Q-18,-30 -26,-20 Q-30,-16 -32,-10Z", p),
      shine("M-20,-41 Q-8,-48 6,-45", p),
      strands("M-6,-44 Q16,-42 26,-30 M-22,-38 Q-14,-42 -6,-40 M2,-38 Q14,-34 22,-26", p, 1.3),
    ],
  },
  "middle-part": {
    top: (p) => [
      ...rim("M-32,-6 Q-37,-49 0,-49 Q37,-49 32,-6 Q31,-14 27,-19 Q10,-18 0,-34 Q-10,-18 -27,-19 Q-31,-14 -32,-6Z", p),
      stroke("M0,-33 L0,-48", p.skin, 1.8),
      shine("M-20,-41 Q-12,-46 -5,-44 M20,-41 Q12,-46 5,-44", p, 2.4),
      strands("M-5,-44 Q-17,-38 -24,-26 M5,-44 Q17,-38 24,-26 M-8,-38 Q-16,-32 -20,-24 M8,-38 Q16,-32 20,-24", p, 1.2),
    ],
  },
  pompadour: {
    top: (p) => [
      ...fadedSides(p),
      ...rim("M-28,-16 Q-31,-40 0,-42 Q31,-40 28,-16 Q21,-27 0,-28 Q-21,-27 -28,-16Z", p),
      // The swept-up front: a tall roll above the forehead with a shadow where it leaves the crown.
      stroke("M-24,-30 Q0,-40 28,-30", p.hairDeep, 2.4, { opacity: 0.5 }),
      ...rim("M-25,-27 Q-33,-52 -8,-62 Q16,-72 33,-50 Q37,-38 29,-28 Q22,-37 10,-39 Q-8,-41 -25,-27Z", p, 2.4),
      shine("M-18,-54 Q-4,-66 18,-60", p, 3.4),
      strands("M-20,-48 Q-8,-62 14,-58 M-10,-42 Q4,-54 24,-46 M-24,-36 Q-26,-44 -20,-50", p, 1.4),
    ],
  },
  crop: {
    top: (p) => [
      ...rim(
        "M-31,-10 Q-34,-43 0,-43 Q34,-43 31,-10 Q29,-18 27,-23 L21,-21 L17,-26 L11,-21 L6,-26 L0,-21 L-6,-26 L-11,-21 L-17,-26 L-21,-21 L-27,-24 Q-29,-18 -31,-10Z",
        p,
      ),
      shine("M-16,-38 Q0,-44 16,-38", p),
      strands("M-14,-37 L-10,-31 M-2,-40 L0,-33 M10,-38 L8,-32 M20,-33 L17,-28", p, 1.5),
    ],
  },
  mullet: {
    back: (p) => [
      path("M-31,-8 Q-38,16 -28,34 Q-12,44 0,37 Q12,44 28,34 Q38,16 31,-8Z", p.hair),
      path("M-18,30 Q-9,38 0,36 Q9,38 18,30 Q9,32 0,30 Q-9,32 -18,30Z", p.hairDark),
      napeShade(p, 36),
      strands("M-28,10 Q-31,22 -25,32 M28,10 Q31,22 25,32", p),
    ],
    top: (p) => [
      ...rim("M-31,-10 Q-34,-47 0,-46 Q34,-47 31,-10 Q29,-18 25,-25 Q13,-31 0,-24 Q-13,-31 -25,-25 Q-29,-18 -31,-10Z", p),
      ...[[-24, -37, 7], [-12, -44, 7], [3, -46, 7], [17, -43, 7], [26, -34, 6.5]].map(([x, y, r]) => circle(x, y, r, p.hair)),
      shine("M-14,-46 Q-4,-50 6,-48", p, 2.4),
      strands("M-12,-38 Q-2,-34 8,-38 M-22,-32 Q-20,-36 -16,-38", p, 1.4),
    ],
  },
  quiff: {
    top: (p) => [
      ...fadedSides(p),
      ...rim("M-28,-16 Q-31,-40 0,-42 Q31,-40 28,-16 Q21,-27 0,-28 Q-21,-27 -28,-16Z", p),
      stroke("M-22,-30 Q0,-38 26,-30", p.hairDeep, 2.2, { opacity: 0.5 }),
      ...rim("M-27,-27 Q-33,-48 -16,-58 Q-6,-68 8,-60 Q12,-65 22,-57 Q36,-48 28,-28 Q20,-36 6,-37 Q-10,-38 -27,-27Z", p, 2.4),
      shine("M-18,-54 Q-6,-64 8,-58", p, 3.2),
      strands("M-14,-50 Q-2,-60 10,-52 M-22,-38 Q-22,-46 -16,-52 M6,-44 Q16,-46 24,-38", p, 1.4),
    ],
  },
  "man-bun": {
    knot: (p) => [circle(0, -51, 9, p.hair), stroke("M-5,-53 Q0,-47 5,-53", p.hairDark, 1.6), shine("M-5,-56 Q0,-58 4,-56", p, 2)],
    top: (p) => [
      ...rim("M-30,-12 Q-31,-43 0,-42 Q31,-43 30,-12 Q24,-24 17,-27 Q0,-33 -17,-27 Q-24,-24 -30,-12Z", p),
      shine("M-16,-36 Q-2,-43 12,-39", p),
      strands("M-14,-37 Q-6,-42 -2,-47 M14,-37 Q6,-42 2,-47 M-24,-26 Q-20,-34 -12,-39", p, 1.4),
    ],
  },
  shoulder: {
    back: (p) => [
      path("M-35,-10 Q-40,-48 0,-47 Q40,-48 35,-10 L38,38 L-38,38Z", p.hair),
      napeShade(p, 38),
    ],
    over: (p) => mir(lock(p, 40, 32)),
    top: (p) => [
      ...rim("M-33,-8 Q-35,-46 -2,-45 Q35,-46 33,-8 Q31,-20 26,-26 Q12,-37 -10,-29 Q-20,-22 -33,-8Z", p),
      shine("M-22,-39 Q-10,-45 4,-42", p),
      strands("M-6,-42 Q14,-40 25,-27 M-14,-36 Q-22,-30 -28,-20", p, 1.3),
    ],
  },
  bob: {
    back: (p) => [
      path("M-36,-10 Q-38,-48 0,-46 Q38,-48 36,-10 L36,20 Q30,24 24,20 L24,-4 L-24,-4 L-24,20 Q-30,24 -36,20Z", p.hair),
      path("M-36,12 L-36,20 Q-30,24 -24,20 L-24,10Z M36,12 L36,20 Q30,24 24,20 L24,10Z", p.hairDark, { opacity: 0.7 }),
      shine("M-32,0 Q-33,10 -31,17 M32,0 Q33,10 31,17", p, 2),
    ],
    top: (p) => [
      ...rim("M-30,-14 Q-28,-40 0,-40 Q28,-40 30,-14 Q15,-24 0,-22 Q-14,-27 -30,-14Z", p),
      shine("M-18,-35 Q-4,-41 12,-37", p),
      strands("M-8,-37 Q-16,-30 -24,-20 M6,-36 Q16,-30 24,-20", p, 1.3),
    ],
  },
  "lob-bangs": {
    back: (p) => [path("M-37,-10 Q-40,-48 0,-47 Q40,-48 37,-10 L40,34 L-40,34Z", p.hair), napeShade(p, 34)],
    over: (p) => mir(lock(p, 36, 34)),
    top: (p) => [
      ...rim("M-33,-6 Q-35,-45 0,-44 Q35,-45 33,-6 L28,-12 Q27,-21 22,-20 Q0,-17 -22,-20 Q-27,-21 -28,-12Z", p),
      shine("M-18,-38 Q-4,-44 12,-40", p),
      strands("M-14,-38 L-16,-24 M0,-40 L0,-23 M14,-38 L16,-24 M-26,-30 L-28,-14 M26,-30 L28,-14", p, 1.2),
    ],
  },
  long: {
    back: (p) => [path("M-37,-10 Q-41,-50 0,-48 Q41,-50 37,-10 L39,42 L-39,42Z", p.hair), napeShade(p)],
    over: (p) => mir(lock(p, 58)),
    top: (p) => [
      ...rim("M-31,-10 Q-30,-42 0,-41 Q22,-40 31,-16 Q8,-34 -12,-24 Q-22,-20 -31,-10Z", p),
      shine("M-22,-37 Q-8,-43 8,-39", p),
      strands("M-14,-35 Q-22,-28 -28,-16 M2,-38 Q16,-36 26,-24", p, 1.3),
    ],
  },
  "long-curly": {
    back: (p) => [path("M-34,-12 Q-40,-50 0,-48 Q40,-50 34,-12 L36,38 L-36,38Z", p.hair), ...ring(0, -10, 34, 195, 345, 8, 10, p.hair), napeShade(p, 38)],
    over: (p) => {
      const chain = (dx: number, dy: number) => `M${-30 + dx},${8 + dy} L${-31 + dx},${18 + dy} L${-30 + dx},${28 + dy} L${-31 + dx},${38 + dy} L${-30 + dx},${48 + dy}`;
      const both = (dx: number, dy: number) => `${chain(dx, dy)} ${chain(dx, dy).replace(/(-?[\d.]+),/g, (_m, n) => `${-n},`)}`;
      const curl = { "stroke-dasharray": "0 10" };
      return [stroke(both(0, 0), p.hair, 19, curl), stroke(both(-2.5, -3.6), p.hairLight, 3.6, { ...curl, opacity: 0.45 })];
    },
    top: (p) => [
      ...rim("M-31,-12 Q-30,-38 0,-38 Q30,-38 31,-12 Q20,-26 0,-26 Q-20,-26 -31,-12Z", p),
      ...[[-20, -33, 9], [-7, -39, 10], [7, -39, 10], [20, -33, 9]].map(([x, y, r]) => circle(x, y, r, p.hair)),
      shine("M-24,-38 Q-20,-42 -15,-40 M-10,-45 Q-5,-48 0,-46", p, 2),
      strands("M-16,-30 Q-13,-33 -10,-30 M4,-32 Q7,-35 10,-32 M16,-30 Q19,-33 22,-29", p, 1.2),
    ],
  },
  ponytail: {
    back: (p) => [
      skull(p),
      path("M22,-36 Q52,-36 47,-4 Q46,18 38,30 Q31,14 35,-2 Q36,-16 20,-24Z", p.hair),
      path("M38,30 Q31,14 35,-2 Q40,10 41,24Z", p.hairDark, { opacity: 0.7 }),
      shine("M40,-24 Q46,-12 42,6", p, 2.2),
    ],
    top: (p) => [...slicked(p), circle(31, -28, 4, p.acc), strands("M-8,-40 Q-12,-34 -20,-28 M10,-40 Q16,-36 24,-30", p, 1.2)],
  },
  bun: {
    knot: (p) => [circle(0, -52, 11, p.hair), stroke("M-6,-55 Q0,-49 6,-55", p.hairDark, 1.6), shine("M-6,-58 Q0,-61 6,-58", p, 2.2)],
    top: (p) => [...slicked(p), stroke("M-9,-43 Q0,-39 9,-43", p.hairDark, 2), strands("M-10,-36 Q-14,-32 -22,-26 M10,-36 Q14,-32 22,-26", p, 1.2)],
  },
  pixie: {
    top: (p) => [
      ...rim("M31,-12 Q31,-44 0,-43 Q-31,-44 -31,-6 L-31,5 Q-24,-3 -21,-13 Q-4,-17 12,-30 Q24,-26 31,-12Z", p),
      shine("M-14,-38 Q0,-44 16,-37", p),
      strands("M-26,-24 Q-24,-12 -28,-2 M-8,-38 Q4,-28 -4,-18 M10,-36 Q20,-32 26,-22", p, 1.3),
    ],
  },
  braids: {
    back: (p) => [skull(p)],
    over: (p) => {
      // A chain of overlapping round links (round dashes), zig-zagging down each side.
      const zig = (dy: number) =>
        [1, -1].map((s) => `M${s * 35},${4 + dy} L${s * 36.5},${13 + dy} L${s * 33.5},${22 + dy} L${s * 36.5},${31 + dy} L${s * 33.5},${40 + dy} L${s * 36.5},${49 + dy}`).join(" ");
      const link = { "stroke-dasharray": "0 9" };
      return [
        stroke(zig(1.6), p.hairDeep, 12.5, link),
        stroke(zig(0), p.hair, 12.5, link),
        stroke(zig(-3.4), p.hairLight, 3, { ...link, opacity: 0.4 }),
        stroke("M35,60 L35,60.1 M-35,60 L-35,60.1", p.acc, 8),
      ];
    },
    top: (p) => [
      ...rim("M-31,-12 Q-30,-42 0,-41 Q30,-42 31,-12 Q18,-30 0,-28 Q-18,-30 -31,-12Z", p),
      stroke("M0,-41 L0,-29", p.hairDark, 1.6),
      shine("M-16,-37 Q-6,-42 -2,-40", p, 2.4),
      strands("M-8,-38 Q-14,-33 -22,-26 M8,-38 Q14,-33 22,-26", p, 1.2),
    ],
  },
  "curtain-bangs": {
    back: (p) => [path("M-36,-8 Q-40,-50 0,-48 Q40,-50 36,-8 L39,40 L-39,40Z", p.hair), napeShade(p, 40)],
    over: (p) => mir(lock(p, 52, 33)),
    top: (p) => [
      ...mir(rim("M-1,-44 Q-36,-49 -34,0 Q-31,-12 -28,-17 Q-10,-18 -1,-35Z", p)),
      shine("M-20,-40 Q-30,-32 -31,-18 M20,-40 Q30,-32 31,-18", p, 2.4),
      strands("M-4,-41 Q-18,-34 -26,-22 M4,-41 Q18,-34 26,-22 M-9,-34 Q-20,-30 -28,-12 M9,-34 Q20,-30 28,-12", p, 1.3),
    ],
  },
  "high-ponytail": {
    back: (p) => [
      skull(p),
      // Rises from the crown, arcs over and falls behind the head on the left.
      path("M-2,-47 Q-10,-66 -30,-58 Q-52,-46 -49,-14 Q-48,8 -40,24 Q-39,4 -36,-12 Q-32,-34 -8,-42Z", p.hair),
      path("M-49,-14 Q-48,8 -40,24 Q-39,4 -42,-12Z", p.hairDark, { opacity: 0.7 }),
      shine("M-24,-58 Q-42,-50 -45,-28", p, 2.4),
    ],
    top: (p) => [
      ...slicked(p),
      stroke("M-8,-38 Q-6,-44 -4,-46", p.hairDark, 1.6),
      circle(-4, -45, 5, p.acc),
      circle(-4, -45, 2, p.accDark),
    ],
  },
  "space-buns": {
    back: (p) => [skull(p)],
    knot: (p) =>
      [-1, 1].flatMap((s) => [
        circle(22 * s, -46, 10, p.hair),
        stroke(`M${22 * s - 5},-48 Q${22 * s},-42 ${22 * s + 5},-48`, p.hairDark, 1.6),
        shine(`M${22 * s - 5},-52 Q${22 * s},-55 ${22 * s + 4},-52`, p, 2),
      ]),
    top: (p) => [...slicked(p), stroke("M0,-42 L0,-30", p.hairDark, 1.6), strands("M-10,-37 Q-16,-32 -22,-27 M10,-37 Q16,-32 22,-27", p, 1.2)],
  },
  "wavy-long": {
    back: (p) => [
      path("M-37,-10 Q-41,-50 0,-48 Q41,-50 37,-10 Q43,4 38,16 L39,42 L-39,42 L-38,16 Q-43,4 -37,-10Z", p.hair),
      napeShade(p),
    ],
    over: (p) =>
      mir([
        path("M-25,-6 Q-33,6 -31,16 Q-27,26 -33,36 Q-39,48 -33,57 Q-27,62 -22,55 Q-19,44 -23,34 Q-26,24 -20,16 Q-19,8 -21,-2Z", p.hair),
        path("M-20,16 Q-26,24 -23,34 Q-19,44 -22,55 Q-27,62 -33,57 Q-26,54 -26,44 Q-27,34 -22,26Z", p.hairDark, { opacity: 0.7 }),
        shine("M-29,10 Q-27,22 -30,32 Q-34,44 -30,52", p, 2.2),
      ]),
    top: (p) => [
      ...rim("M-33,-8 Q-35,-46 0,-45 Q35,-46 33,-8 Q29,-17 22,-26 Q8,-37 -7,-27 Q-18,-23 -33,-8Z", p),
      shine("M-20,-38 Q-8,-44 6,-41", p),
      strands("M-4,-42 Q10,-42 22,-30 M-26,-22 Q-30,-14 -33,-8 M-12,-34 Q-22,-28 -28,-18", p, 1.3),
    ],
  },
  "half-up": {
    back: (p) => [path("M-37,-10 Q-41,-48 0,-47 Q41,-48 37,-10 L39,38 L-39,38Z", p.hair), napeShade(p, 38)],
    over: (p) => mir(lock(p, 48, 33)),
    knot: (p) => [circle(0, -49, 7.5, p.hair), stroke("M-4,-50 Q0,-45 4,-50", p.hairDark, 1.4), shine("M-4,-53 Q0,-55 4,-53", p, 1.8)],
    top: (p) => [...slicked(p), stroke("M-6,-40 Q-8,-34 -14,-31", p.hairDark, 1.5), strands("M10,-38 Q14,-33 22,-28", p, 1.2)],
  },
  afro: {
    back: (p) => [circle(0, -21, 30, p.hair), ...ring(0, -21, 32, 150, 390, 12, 11, p.hair)],
    top: (p) => [
      ...rim("M-30,-16 Q-30,-39 0,-38 Q30,-39 30,-16 Q18,-28 0,-27 Q-18,-28 -30,-16Z", p),
      shine("M-22,-41 Q-14,-49 -4,-48 M-34,-24 Q-36,-34 -30,-42", p, 2.6),
      strands("M-12,-40 Q-9,-43 -6,-40 M6,-42 Q9,-45 12,-42 M-24,-32 Q-21,-35 -18,-32", p, 1.3),
    ],
  },

  // ----- added in the polish pass -----
  "textured-crop": {
    top: (p) => [
      ...rim(
        "M-31,-10 Q-34,-44 0,-45 Q34,-44 31,-10 Q29,-18 26,-24 L22,-20 L19,-27 L13,-21 L8,-29 L3,-22 L-3,-30 L-9,-22 L-14,-28 L-19,-21 L-24,-26 Q-29,-18 -31,-10Z",
        p,
      ),
      path("M-22,-40 Q-14,-53 -3,-48 Q5,-57 16,-48 Q25,-46 27,-38 Q2,-47 -22,-40Z", p.hair),
      shine("M-14,-45 Q-4,-52 8,-49", p),
      strands("M-12,-40 L-9,-32 M2,-42 L3,-33 M14,-40 L13,-32 M-22,-34 L-19,-27 M22,-34 L19,-28", p, 1.4),
    ],
  },
  fade: {
    top: (p) => [
      ...mir([
        path("M-31,-14 Q-31,-30 -26,-34 L-26,-17 Q-28,-10 -29,-4 Q-31,-6 -31,-14Z", p.hair, { opacity: 0.55 }),
        path("M-29,-4 Q-28,-10 -26,-15 L-26,-8 Q-27,-3 -28,0Z", p.hair, { opacity: 0.28 }),
      ]),
      ...rim("M-26,-17 Q-30,-43 0,-45 Q30,-43 26,-17 Q20,-27 0,-28 Q-20,-27 -26,-17Z", p),
      path("M-22,-38 Q-6,-52 14,-46 Q24,-42 25,-33 Q4,-42 -22,-38Z", p.hair),
      shine("M-14,-42 Q-2,-49 12,-45", p),
      strands("M-12,-38 Q-2,-43 8,-40 M14,-36 Q20,-34 23,-28", p, 1.3),
    ],
  },
  "slick-back": {
    top: (p) => [
      ...rim("M-31,-10 Q-33,-46 0,-47 Q33,-46 31,-10 Q27,-22 22,-30 Q0,-36 -22,-30 Q-27,-22 -31,-10Z", p),
      shine("M-18,-43 Q0,-51 20,-43", p, 3.2),
      strands("M-20,-34 Q-22,-42 -14,-46 M-8,-35 Q-8,-43 0,-47 M6,-35 Q8,-43 14,-46 M18,-33 Q23,-40 26,-37", p, 1.3),
    ],
  },
  undercut: {
    top: (p) => [
      ...mir([
        path("M-30,-14 Q-30,-28 -24,-32 L-24,-18 Q-27,-10 -28,-3Z", p.hair, { opacity: 0.4 }),
      ]),
      ...rim("M-24,-20 Q-31,-44 -10,-52 Q14,-60 28,-40 Q30,-30 26,-20 Q18,-30 0,-31 Q-14,-30 -24,-20Z", p, 2.4),
      shine("M-16,-48 Q-2,-58 16,-52", p, 3.2),
      strands("M-18,-42 Q-4,-54 14,-48 M-6,-38 Q8,-46 22,-40 M-22,-30 Q-24,-38 -18,-44", p, 1.4),
    ],
  },
  "french-bob": {
    back: (p) => [
      path("M-37,-8 Q-41,-50 0,-48 Q41,-50 37,-8 L36,20 Q29,27 22,22 L22,0 L-22,0 L-22,22 Q-29,27 -36,20Z", p.hair),
      path("M-36,12 L-36,20 Q-29,27 -22,22 L-22,12Z M36,12 L36,20 Q29,27 22,22 L22,12Z", p.hairDark, { opacity: 0.7 }),
      shine("M-33,-2 Q-34,8 -31,17 M33,-2 Q34,8 31,17", p, 2),
    ],
    top: (p) => [
      ...rim("M-34,-6 Q-37,-47 0,-46 Q37,-47 34,-6 Q31,-12 28,-14 L28,-23 Q0,-15 -28,-23 L-28,-14 Q-31,-12 -34,-6Z", p),
      shine("M-18,-39 Q-4,-45 12,-41", p),
      strands("M-12,-35 L-13,-24 M0,-38 L0,-20 M12,-35 L13,-24 M-22,-32 L-24,-21 M22,-32 L24,-21", p, 1.2),
    ],
  },
  "sleek-long": {
    back: (p) => [path("M-36,-8 Q-40,-50 0,-48 Q40,-50 36,-8 L37,42 L-37,42Z", p.hair), napeShade(p)],
    over: (p) => mir(lock(p, 58, 31)),
    top: (p) => [
      ...mir(rim("M0,-44 Q-34,-48 -33,-4 Q-31,-14 -26,-20 Q-8,-22 0,-33Z", p)),
      shine("M-26,-40 Q0,-54 26,-40", p, 3.4),
      strands("M-4,-41 Q-18,-36 -27,-24 M4,-41 Q18,-36 27,-24", p, 1.2),
    ],
  },
  chignon: {
    back: (p) => [
      skull(p),
      circle(-30, 20, 13, p.hair),
      stroke("M-37,15 Q-30,10 -23,15 M-38,21 Q-30,16 -22,21 M-35,27 Q-30,23 -25,27", p.hairDark, 1.5, { opacity: 0.8 }),
      shine("M-38,13 Q-33,8 -27,9", p, 2.4),
    ],
    top: (p) => [...slicked(p), stroke("M0,-42 L0,-30", p.hairDark, 1.6), strands("M-10,-37 Q-16,-30 -24,-22 M10,-37 Q16,-30 24,-22", p, 1.2)],
  },
  pigtails: {
    back: (p) => [
      skull(p),
      ...mir([
        path("M-30,-14 Q-48,-12 -49,10 Q-50,28 -42,40 Q-36,30 -37,14 Q-36,2 -30,0Z", p.hair),
        path("M-42,40 Q-36,30 -37,14 Q-33,26 -34,36Z", p.hairDark, { opacity: 0.7 }),
        shine("M-44,-2 Q-46,14 -43,28", p, 2.2),
      ]),
    ],
    top: (p) => [...slicked(p), ...mir([circle(-33, -6, 4, p.acc), circle(-33, -6, 1.6, p.accDark)]), stroke("M0,-42 L0,-30", p.hairDark, 1.6)],
  },
  curtains: {
    back: (p) => [path("M-35,-10 Q-39,-48 0,-47 Q39,-48 35,-10 L34,14 Q0,22 -34,14Z", p.hair)],
    top: (p) => [
      ...mir(rim("M0,-46 Q-38,-50 -35,4 Q-33,10 -29,8 Q-28,-4 -24,-12 Q-10,-14 0,-33Z", p, 1.6)),
      shine("M-22,-42 Q-32,-32 -33,-14 M22,-42 Q32,-32 33,-14", p, 2.4),
      strands("M-3,-42 Q-18,-36 -27,-20 M3,-42 Q18,-36 27,-20 M-8,-34 Q-22,-26 -31,0 M8,-34 Q22,-26 31,0", p, 1.3),
    ],
  },
  shag: {
    back: (p) => [
      path("M-37,-8 Q-42,-48 0,-48 Q42,-48 37,-8 L41,26 L34,22 L31,35 L23,26 L15,39 L7,28 L0,41 L-7,28 L-15,39 L-23,26 L-31,35 L-34,22 L-41,26Z", p.hair),
      napeShade(p, 36),
    ],
    top: (p) => [
      ...rim(
        "M-33,-8 Q-38,-50 0,-49 Q38,-50 33,-8 Q31,-12 28,-14 L25,-18 L22,-14 L19,-22 L14,-15 L9,-24 L4,-16 L-1,-25 L-7,-16 L-12,-24 L-17,-15 L-21,-22 L-25,-14 L-28,-18 L-30,-12 Q-32,-12 -33,-8Z",
        p,
      ),
      ...mir([
        path("M-31,-10 Q-37,-2 -36,12 L-33,9 L-34,19 L-29,11 L-28,2 Q-28,-4 -29,-10Z", p.hair),
        strands("M-32,-2 L-33,12", p, 1.1),
      ]),
      shine("M-20,-42 Q-6,-49 10,-45", p),
      strands("M-8,-40 L-6,-28 M6,-42 L6,-30 M18,-38 L16,-27 M-18,-38 L-17,-27", p, 1.3),
    ],
  },
  locs: {
    back: (p) => {
      const d = [36, 29, 22].flatMap((x, i) => [-1, 1].map((s) => `M${s * x},-10 L${s * x},${30 + i * 6}`)).join(" ");
      return [skull(p), stroke(d, p.hair, 7.5), stroke(d, p.hairDark, 7.5, { "stroke-dasharray": "1 4.5", "stroke-linecap": "butt", opacity: 0.55 })];
    },
    over: (p) => {
      const rope = (dx: number, top: number, bottom: (e: number) => number) =>
        [[32, 52], [25, 44]].flatMap(([a, e]) => [-1, 1].map((s) => `M${s * (a + dx)},${top} Q${s * (a + 2 + dx)},${e / 2} ${s * (a + dx)},${bottom(e)}`)).join(" ");
      const d = rope(0, -4, (e) => e);
      return [
        stroke(d, p.hair, 7.5),
        stroke(d, p.hairDark, 7.5, { "stroke-dasharray": "1 4.5", "stroke-linecap": "butt", opacity: 0.55 }),
        stroke(rope(2.4, 10, (e) => e - 8), p.hairLight, 1.4, { opacity: 0.4 }),
      ];
    },
    top: (p) => [
      ...rim("M-31,-12 Q-31,-44 0,-43 Q31,-44 31,-12 Q22,-27 0,-27 Q-22,-27 -31,-12Z", p),
      ...[-21, -14, -7, 0, 7, 14, 21].map((x) => circle(x, -27 - Math.abs(x) * 0.12, 3.6, p.hair)),
      stroke("M0,-43 L0,-29 M-12,-41 Q-14,-35 -19,-31 M12,-41 Q14,-35 19,-31", p.hairDeep, 1.2, { opacity: 0.6 }),
      shine("M-16,-38 Q-2,-45 14,-40", p, 2.8),
    ],
  },
  twists: {
    back: (p) => [circle(0, -20, 28, p.hair), ...ring(0, -20, 31, 150, 390, 11, 8, p.hair)],
    top: (p) => [
      ...rim("M-30,-14 Q-30,-40 0,-39 Q30,-40 30,-14 Q18,-27 0,-27 Q-18,-27 -30,-14Z", p),
      // Short twists radiating from the crown: ropes with cross marks.
      ...(() => {
        const d = Array.from({ length: 9 }, (_, i) => {
          const a = ((-170 + i * 20) * Math.PI) / 180;
          const at = (r: number) => `${round(Math.cos(a) * r)},${round(-16 + Math.sin(a) * r)}`;
          return `M${at(22)} L${at(40)}`;
        }).join(" ");
        return [stroke(d, p.hair, 7.6), stroke(d, p.hairDeep, 7.6, { "stroke-dasharray": "1 3.6", "stroke-linecap": "butt", opacity: 0.5 })];
      })(),
      shine("M-20,-37 Q-8,-44 6,-41", p, 2.6),
    ],
  },
  "box-braids": {
    back: (p) => [path("M-36,-8 Q-40,-50 0,-48 Q40,-50 36,-8 L38,38 L-38,38Z", p.hair), napeShade(p, 38)],
    over: (p) => {
      const braids = [[24, 29, 62], [31, 36, 56], [37, 39, 50]].flatMap(([a0, a1, e], i) =>
        [-1, 1].map((s) => ({ end: s * (a1 + (i === 1 ? -2 : 1)), e, d: `M${s * a0},-4 Q${s * a1},${round(e * 0.45)} ${s * (a1 + (i === 1 ? -2 : 1))},${e}` })),
      );
      const d = braids.map((b) => b.d).join(" ");
      return [
        stroke(d, p.hair, 6.4),
        stroke(d, p.hairDeep, 6.4, { "stroke-dasharray": "1 3.2", "stroke-linecap": "butt", opacity: 0.45 }),
        stroke(braids.map((b) => `M${b.end},${b.e + 2} L${b.end},${b.e + 2.1}`).join(" "), p.acc, 5),
      ];
    },
    top: (p) => [
      ...rim("M-31,-12 Q-30,-42 0,-41 Q30,-42 31,-12 Q18,-30 0,-28 Q-18,-30 -31,-12Z", p),
      stroke("M0,-41 L0,-29 M-10,-39 Q-14,-33 -22,-27 M10,-39 Q14,-33 22,-27 M-18,-36 Q-24,-32 -29,-24 M18,-36 Q24,-32 29,-24", p.hairDeep, 1.3, { opacity: 0.7 }),
      shine("M-16,-37 Q-6,-42 4,-40", p, 2.4),
    ],
  },
};

export function hairBack(c: AvatarConfig, p: Palette): SvgNode[] {
  return ART[c.hair].back?.(p) ?? [];
}

/** Hair that hangs over the clothes (locks, braids); drawn after the shoulders, before the head. */
export function hairOver(c: AvatarConfig, p: Palette): SvgNode[] {
  return ART[c.hair].over?.(p) ?? [];
}

/** Headwear that covers the top of the hair: only the temple locks stay visible. */
const COVERS_HAIR = new Set<AvatarConfig["head"]>(["cap", "beanie", "bucket", "bandana"]);

export function hairFront(c: AvatarConfig, p: Palette): SvgNode[] {
  const spec = HAIRS.find((x) => x.key === c.hair);
  const art = ART[c.hair];
  if (COVERS_HAIR.has(c.head)) return spec?.sides ? sideLocks(p) : [];
  const knots = spec?.knot && c.head !== "beret" ? (art.knot?.(p) ?? []) : [];
  return [...knots, ...art.top(p)];
}

/** Temple locks that stay visible below a cap or beanie. */
function sideLocks(p: Palette): SvgNode[] {
  return [1, -1].map((s) => path(`M${29 * s},-21 L${30.6 * s},-3 L${27.6 * s},-5 Q${27.4 * s},-14 ${28 * s},-21Z`, p.hair));
}

// ---------------------------------------------------------------------------
// Body

/** Shoulder line with a neckline between (-nw,30) and (nw,30). */
const torso = (neckline: string, nw = 11) =>
  `M-72,82 C-72,54 -60,43 -38,38 Q-21,34 ${-nw},30 ${neckline} Q21,34 38,38 C60,43 72,54 72,82Z`;

/** Arm seams and a soft shade on the right side (light comes from the top left). */
function sleeves(p: Palette, c = p.topDark): SvgNode[] {
  return [
    path("M72,82 C72,64 66,52 56,46 Q63,62 59,82Z", c, { opacity: 0.28 }),
    stroke("M-48,47 Q-55,64 -52,82 M48,47 Q55,64 52,82", c, 1.5, { opacity: 0.6 }),
  ];
}
/** A few gentle folds across the chest. */
const folds = (p: Palette): SvgNode =>
  stroke("M-24,60 Q-20,65 -22,72 M22,64 Q27,68 24,76 M-6,70 Q-3,74 -5,80", p.topDark, 1.4, { opacity: 0.4 });

interface TopArt {
  /** Behind the neck (hood). */
  back?: SvgNode[];
  /** Over the neck, under the garment (shirt under a jacket). */
  inner?: SvgNode[];
  body: SvgNode[];
}

function topArt(c: AvatarConfig, p: Palette): TopArt {
  const t = p.top;
  const td = p.topDark;
  switch (c.top) {
    case "stripes":
      return {
        body: [
          path(torso("Q0,50 11,30"), t),
          ...[[50, 56], [62, 67], [74, 71]].map(([y, x]) => stroke(`M${-x},${y} Q0,${y + 5} ${x},${y}`, CREAM, 5, { "stroke-linecap": "butt" })),
          ...sleeves(p),
          stroke("M-11,30 Q0,50 11,30", td, 3),
        ],
      };
    case "hoodie":
      return {
        back: [path("M-31,42 Q-36,17 -16,13 L16,13 Q36,17 31,42Z", td), path("M-22,38 Q-26,21 -12,18 L12,18 Q26,21 22,38Z", darken(t, 48))],
        body: [
          path(torso("Q0,46 13,30", 13), t),
          ...sleeves(p),
          stroke("M-13,30 Q0,46 13,30", td, 4),
          stroke("M-8,40 L-10,60 M8,40 L10,60", lighten(t, 60), 1.6),
          circle(-10, 61, 1.8, lighten(t, 60)),
          circle(10, 61, 1.8, lighten(t, 60)),
          stroke("M-36,78 L-24,64 L24,64 L36,78", td, 1.6, { opacity: 0.7 }),
        ],
      };
    case "shirt":
      return {
        body: [
          path(torso("L0,47 L11,30"), t),
          ...sleeves(p),
          stroke("M0,47 L0,82", td, 1.5),
          circle(0, 57, 1.5, td),
          circle(0, 68, 1.5, td),
          path("M-10,26 Q-20,28 -26,36 L-14,48 L-2,41Z M10,26 Q20,28 26,36 L14,48 L2,41Z", lighten(t, 16), { stroke: td, "stroke-width": 1.2 }),
          rect(-38, 60, 15, 14, 2, "none", { stroke: td, "stroke-width": 1.2, opacity: 0.7 }),
        ],
      };
    case "turtleneck":
      return {
        body: [
          path(torso("Q0,36 11,30"), t),
          ...sleeves(p),
          folds(p),
          path("M-13,20 Q0,17 13,20 L14,36 Q0,42 -14,36Z", t),
          stroke("M-8,19 L-8,40 M-3,18 L-3,41 M3,18 L3,41 M8,19 L8,40", td, 1.2, { opacity: 0.38 }),
          stroke("M-14,36 Q0,42 14,36", td, 2, { opacity: 0.7 }),
          stroke("M-13,20 Q0,17 13,20", td, 1.6, { opacity: 0.8 }),
        ],
      };
    case "sweater":
      return {
        body: [
          path(torso("Q0,46 13,30", 13), t),
          ...sleeves(p),
          stroke("M-30,52 q4,4 0,8 t0,8 t0,8 M-15,48 q4,4 0,8 t0,8 t0,8 t0,8 M15,48 q4,4 0,8 t0,8 t0,8 t0,8 M30,52 q4,4 0,8 t0,8 t0,8", td, 2, { opacity: 0.4 }),
          stroke("M-13,30 Q0,46 13,30", td, 5.5),
          stroke("M-13,30 Q0,46 13,30", lighten(t, 22), 1.4, { opacity: 0.6 }),
          stroke("M-18,35 Q-30,40 -38,40 M18,35 Q30,40 38,40", td, 1.2, { opacity: 0.5 }),
        ],
      };
    case "blazer":
      return {
        inner: [path("M-13,29 Q0,39 13,29 L16,40 L0,66 L-16,40Z", CREAM), stroke("M-13,29 Q0,39 13,29", darken(CREAM, 14), 1.4)],
        body: [
          path(torso("L0,64 L13,30", 13), t),
          ...sleeves(p),
          path("M-13,30 L-27,41 L-19,53 L0,64 L-8,42Z M13,30 L27,41 L19,53 L0,64 L8,42Z", lighten(t, 12), { stroke: td, "stroke-width": 1.2 }),
          stroke("M-27,41 L-21,43 M27,41 L21,43", td, 1.2),
          path("M-33,58 L-25,56.5 L-26,62Z", CREAM),
          stroke("M-24,70 L-24,82 M24,70 L24,82", td, 1.2, { opacity: 0.5 }),
        ],
      };
    case "denim": {
      const stitch = lighten(t, 45);
      return {
        body: [
          path(torso("Q0,46 11,30"), CREAM),
          path("M-72,82 C-72,54 -60,43 -38,38 Q-21,34 -12,29 L-9,40 L-8,82Z", t),
          path("M72,82 C72,54 60,43 38,38 Q21,34 12,29 L9,40 L8,82Z", t),
          path("M72,82 C72,64 66,52 56,46 Q63,62 59,82Z", td, { opacity: 0.28 }),
          stroke("M-48,47 Q-55,64 -52,82 M48,47 Q55,64 52,82", td, 1.5, { opacity: 0.6 }),
          path("M-12,27 L-26,32 L-23,47 L-9,40Z M12,27 L26,32 L23,47 L9,40Z", lighten(t, 12), { stroke: td, "stroke-width": 1.2 }),
          ...mir([
            rect(-37, 54, 15, 13, 2, t, { stroke: td, "stroke-width": 1.2 }),
            stroke("M-37,59 L-22,59", td, 1.2),
            circle(-29.5, 62.5, 1.3, GOLD),
          ]),
          stroke("M-12,36 L-12.5,82 M12,36 L12.5,82", stitch, 1, { "stroke-dasharray": "2 2", opacity: 0.8 }),
        ],
      };
    }
    case "overalls": {
      const bib = "M-25,49 Q-25,45 -21,45 L21,45 Q25,45 25,49 L30,82 L-30,82Z";
      return {
        body: [
          path(torso("Q0,46 11,30"), CREAM),
          path("M72,82 C72,64 66,52 56,46 Q63,62 59,82Z", darken(CREAM, 25), { opacity: 0.35 }),
          stroke("M-48,47 Q-55,64 -52,82 M48,47 Q55,64 52,82", darken(CREAM, 25), 1.5, { opacity: 0.7 }),
          stroke("M-11,30 Q0,46 11,30", darken(CREAM, 20), 2.6),
          path("M-46,82 L-25,49 L-30,82Z M46,82 L25,49 L30,82Z", t),
          path(bib, t),
          path("M-25,46 L-22,32 Q-17,30 -12,32 L-13,46Z", t),
          path("M25,46 L22,32 Q17,30 12,32 L13,46Z", t),
          path("M72,82 L46,82 L25,49 L30,82Z", td, { opacity: 0.28 }),
          rect(-10,58,20,13,2,"none",{ stroke: td, "stroke-width": 1.3, opacity: 0.7 }),
          ...mir([circle(-21, 48, 3, GOLD, { stroke: darken(GOLD, 35), "stroke-width": 0.9 }), stroke("M-22.5,47 L-21.5,46.3", lighten(GOLD, 70), 1)]),
        ],
      };
    }
    default: // t-shirt: round neckline
      return { body: [path(torso("Q0,50 11,30"), t), ...sleeves(p), folds(p), stroke("M-11,30 Q0,50 11,30", td, 3)] };
  }
}

export function neck(_c: AvatarConfig, p: Palette): SvgNode[] {
  return [
    path("M-9,12 L9,12 L9,26 Q10,31 18,35 L18,56 L-18,56 L-18,35 Q-10,31 -9,26Z", p.skin),
    // Shadow under the chin.
    path("M-9,18 L9,18 L9,29 Q0,38 -9,29Z", p.skinShade, { opacity: 0.55 }),
  ];
}

export function ears(c: AvatarConfig, p: Palette): SvgNode[] {
  if (HAIRS.find((x) => x.key === c.hair)?.hidesEars) return [];
  return [
    ellipse(-29.6, -5, 5.2, 6.8, p.skin),
    ellipse(29.6, -5, 5.2, 6.8, p.skin),
    stroke("M-31.2,-8.8 Q-34,-5 -31.2,-1 M31.2,-8.8 Q34,-5 31.2,-1", p.skinShade, 1.2, { opacity: 0.85 }),
  ];
}

const FACE = "M-29,-9 C-29,-29 -17,-38 0,-38 C17,-38 29,-29 29,-9 C29,7 17,23 0,23 C-17,23 -29,7 -29,-9Z";

export function head(c: AvatarConfig, p: Palette): SvgNode[] {
  const nodes = [
    path(FACE, p.skin),
    // Cheek and jaw shade on the right, a soft shade under the hairline.
    path("M29,-9 C29,7 17,23 0,23 C13,20 23,8 24.5,-6 Q25,-14 23,-20 Q29,-16 29,-9Z", p.skinShade, { opacity: 0.2 }),
    path("M-26,-22 Q0,-14 26,-22 Q22,-34 0,-36 Q-22,-34 -26,-22Z", p.skinShade, { opacity: 0.1 }),
  ];
  if (c.hair === "none") nodes.push(stroke("M-17,-31 Q-8,-36 2,-35", lighten(p.skin, 55), 3, { opacity: 0.5 }));
  return nodes;
}

// ---------------------------------------------------------------------------
// Face

export function beard(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "beard") return [];
  return [
    path("M-30,-4 Q-32,26 0,35 Q32,26 30,-4 Q27,6 19,10 Q9,5 0,8 Q-9,5 -19,10 Q-27,6 -30,-4Z", p.hairDark),
    path("M-30,-4 Q-32,26 0,35 Q-4,30 -10,27 Q-24,22 -28,6Z", darken(p.hair, 32), { opacity: 0.5 }),
    stroke("M-18,24 Q-8,30 0,30", p.hairLight, 2, { opacity: 0.3 }),
  ];
}

export function eyes(c: AvatarConfig, p: Palette): SvgNode[] {
  const X = 10.5;
  /** Fills and shapes, once per eye. */
  const each = (draw: (s: number, x: number) => SvgNode[]) => [-1, 1].flatMap((s) => draw(s, s * X));
  /** The same stroke for both eyes as one path. */
  const lines = (draw: (s: number, x: number) => string) => [-1, 1].map((s) => draw(s, s * X)).join(" ");
  const catchlight = (x: number, y = -7.4, r = 1.05) => circle(x + 1.1, y, r, "#FFF");
  switch (c.eyes) {
    case "happy":
      return [stroke(lines((_s, x) => `M${x - 5},-5.5 Q${x},-11 ${x + 5},-5.5`), INK, 2.3)];
    case "wink":
      return [
        ellipse(-X, -6, 3.1, 3.8, INK),
        catchlight(-X),
        stroke(`M${X - 5},-5.5 Q${X},-11 ${X + 5},-5.5`, INK, 2.3),
      ];
    case "big":
      return [
        ...each((_s, x) => [
          ellipse(x, -6, 6, 6.3, "#FFF", { stroke: p.skinShade, "stroke-width": 1 }),
          circle(x, -5.6, 4.1, IRIS),
          circle(x, -5.6, 2.1, INK),
          circle(x + 1.7, -7.4, 1.4, "#FFF"),
        ]),
        stroke(lines((_s, x) => `M${x - 6},-7.4 Q${x},-13.6 ${x + 6},-7.4`), INK, 1.7),
      ];
    case "almond":
      return [
        ...each((_s, x) => [
          path(`M${x - 7},-5.4 Q${x},-12.4 ${x + 7},-5.4 Q${x},-1 ${x - 7},-5.4Z`, "#FFF"),
          circle(x, -5.8, 3.3, IRIS),
          circle(x, -5.8, 1.7, INK),
          circle(x + 1.2, -7, 1, "#FFF"),
        ]),
        stroke(lines((s, x) => `M${x - 7 * s},-5.2 Q${x},-13 ${x + 7 * s},-5.2 L${x + 9.2 * s},-7.4`), INK, 1.9),
      ];
    case "lashes":
      return [
        ...each((_s, x) => [ellipse(x, -6, 3.3, 4, INK), catchlight(x, -7.5, 1.1)]),
        stroke(
          lines((s, x) => `M${x + s * 2.6},-9.4 L${x + s * 4.2},-11.4 M${x + s * 3.5},-8 L${x + s * 5.9},-9.4 M${x + s * 3.9},-6.2 L${x + s * 6.4},-6.8`),
          INK,
          1.1,
        ),
      ];
    case "sleepy":
      return [
        ...each((_s, x) => [path(`M${x - 4.2},-5.4 A4.2,3.8 0 0 0 ${x + 4.2},-5.4Z`, INK), circle(x + 1, -4.4, 0.9, "#FFF")]),
        stroke(lines((_s, x) => `M${x - 5.2},-5.5 L${x + 5.2},-5.5`), INK, 1.9),
        stroke(lines((_s, x) => `M${x - 4.2},-8.6 Q${x},-10.4 ${x + 4.2},-8.6`), p.skinShade, 1.3, { opacity: 0.8 }),
      ];
    case "closed":
      return [
        stroke(lines((_s, x) => `M${x - 4.8},-6.6 Q${x},-2.6 ${x + 4.8},-6.6`), INK, 2),
        stroke(lines((s, x) => `M${x + s * 4.4},-5.2 L${x + s * 6.4},-3.6`), INK, 1.3),
      ];
    default:
      return each((_s, x) => [ellipse(x, -6, 3.1, 3.8, INK), catchlight(x)]);
  }
}

export function brows(c: AvatarConfig, p: Palette): SvgNode[] {
  const color = darken(p.hair, 25);
  switch (c.brows) {
    case "soft":
      return [stroke("M-15,-14 Q-10,-17 -5,-14 M5,-14 Q10,-17 15,-14", color, 2)];
    case "bold":
      return [stroke("M-16,-13 Q-10,-18 -4,-15 M4,-15 Q10,-18 16,-13", color, 3.4)];
    case "arched":
      return [stroke("M-15.5,-13 Q-11,-20 -4.5,-15.5 M4.5,-15.5 Q11,-20 15.5,-13", color, 2.2)];
    case "thick":
      return [stroke("M-15.5,-14.5 Q-10,-18 -4.5,-14.5 M4.5,-14.5 Q10,-18 15.5,-14.5", color, 4.6)];
    case "thin":
      return [stroke("M-15,-15 Q-10,-18.4 -5,-15.6 M5,-15.6 Q10,-18.4 15,-15", color, 1.3)];
    default:
      return [];
  }
}

export function nose(_c: AvatarConfig, p: Palette): SvgNode[] {
  return [
    stroke("M-2.8,6 Q0,8.8 2.8,6 M1.2,-2 Q3,2 2.4,5", p.skinShade, 1.4, { opacity: 0.75 }),
  ];
}

export function freckles(c: AvatarConfig, p: Palette): SvgNode[] {
  if (!c.extras.includes("freckles")) return [];
  const color = darken(p.skin, 40);
  const dots = [[-22, 3], [-18, 6], [-14, 3]];
  return dots.flatMap(([x, y]) => [circle(x, y, 1.9, color), circle(-x, y, 1.9, color)]);
}

export function blush(c: AvatarConfig): SvgNode[] {
  if (!c.extras.includes("blush")) return [];
  return [ellipse(-18, 5.5, 5.4, 3.2, BLUSH, { opacity: 0.7 }), ellipse(18, 5.5, 5.4, 3.2, BLUSH, { opacity: 0.7 })];
}

/** Small details: a beauty mark and a nose stud. */
export function marks(c: AvatarConfig, p: Palette): SvgNode[] {
  const out: SvgNode[] = [];
  if (c.extras.includes("mole")) out.push(circle(13, 11.5, 1.3, darken(p.skin, 58)));
  if (c.extras.includes("nose-stud")) out.push(circle(3.4, 6.4, 1.5, GOLD), circle(3, 5.9, 0.5, "#FFF3C9"));
  return out;
}

export function mouth(c: AvatarConfig, p: Palette): SvgNode[] {
  const beard = c.facial === "beard";
  const line = beard ? lighten(p.hairDark, 55) : p.mouth;
  const dark = "#3A1F1A";
  const tongue = "#D9737A";
  let nodes: SvgNode[];
  switch (c.mouth) {
    case "grin":
      nodes = [
        path("M-9.5,5 Q0,19 9.5,5Z", dark),
        path("M-8,6.4 Q0,9.2 8,6.4 L7,9.6 Q0,12 -7,9.6Z", "#FFF"),
        ellipse(0, 10.6, 3.4, 1.5, tongue),
      ];
      break;
    case "neutral":
      nodes = [stroke("M-6,10 Q0,11 6,10", line, 2.1)];
      break;
    case "surprised":
      nodes = [
        ellipse(0, 10, 3.6, 4.6, beard ? dark : darken(p.mouth, 25), beard ? { stroke: line, "stroke-width": 1.6 } : {}),
        ellipse(0, 11.6, 2, 1.4, tongue),
      ];
      break;
    case "soft":
      nodes = [stroke("M-6,8.4 Q0,12.2 6,8.4", line, 2.1), stroke("M-7.4,7.4 L-6.4,8.2 M7.4,7.4 L6.4,8.2", line, 1.2, { opacity: 0.7 })];
      break;
    case "smirk":
      nodes = [stroke("M-6,9.8 Q1,12.4 8,6.6", line, 2.1), stroke("M8.8,5 Q10.2,6.6 8.6,8.2", line, 1.2, { opacity: 0.7 })];
      break;
    case "laugh":
      nodes = [
        path("M-10.5,5 Q0,7.4 10.5,5 C9.6,17 4.6,19.4 0,19.4 C-4.6,19.4 -9.6,17 -10.5,5Z", dark),
        path("M-9,5.7 Q0,8 9,5.7 L8.5,9.6 Q0,11.6 -8.5,9.6Z", "#FFF"),
        ellipse(0, 15.4, 4.6, 2.6, tongue),
      ];
      break;
    default:
      nodes = [stroke("M-8,7 Q0,14 8,7", line, 2.2)];
  }
  // With a beard the mouth sits lower, inside the beard.
  return beard ? [group("translate(0,5)", nodes)] : nodes;
}

export function moustache(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "moustache") return [];
  return [
    path("M-16,4 Q-9,-3 0,2 Q9,-3 16,4 Q15,10 8,8.5 Q3,6.5 0,7.5 Q-3,6.5 -8,8.5 Q-15,10 -16,4Z", p.hairDark),
    stroke("M-12,3 Q-6,0 -2,3 M12,3 Q6,0 2,3", darken(p.hair, 32), 1.2, { opacity: 0.6 }),
  ];
}

/** Soft flat beard shadow over jaw, chin and upper lip (never dots). Drawn under the mouth. */
export function stubble(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "stubble") return [];
  const d =
    "M-27,0 Q-26,18 -9,21 Q0,22.5 9,21 Q26,18 27,0 Q20,9 0,9 Q-20,9 -27,0Z" + // jaw and chin
    "M-12,3 Q0,-1 12,3 L11,7 Q0,4 -11,7Z"; // upper lip
  return [path(d, darken(p.hair, 20), { opacity: 0.42 })];
}

// ---------------------------------------------------------------------------
// Accessories. Geometry (head space): ears (±29.6,-5), lobes at y≈2; eyes (±10.5,-6);
// the chin is at y=23; the neck base is at y≈30 in avatar space.

const FRAME = "#2B2B2B";

export function glasses(c: AvatarConfig): SvgNode[] {
  const lens = { fill: "#FFFFFF", "fill-opacity": 0.22, stroke: FRAME };
  const glint = (d: string) => stroke(d, "#FFFFFF", 1.4, { opacity: 0.7 });
  switch (c.glasses) {
    case "round":
      return [
        ...[-1, 1].map((s) => circle(s * 12.5, -6, 9.5, "#FFFFFF", { ...lens, "stroke-width": 2.2 })),
        glint("M17,-11 Q13,-13 9,-11 M-17,-11 Q-13,-13 -9,-11"),
        stroke("M-3,-8 Q0,-10.5 3,-8 M23,-7 L30,-8.5 M-23,-7 L-30,-8.5", FRAME, 2.2),
      ];
    case "square":
      return [
        ...[-1, 1].map((s) => rect(s * 12.5 - 10, -14, 20, 16, 3.5, "#FFFFFF", { ...lens, "stroke-width": 2.4 })),
        glint("M-19,-10.5 L-15,-10.5 M6,-10.5 L10,-10.5"),
        stroke("M-2.5,-9 L2.5,-9 M23,-9 L30,-10.5 M-23,-9 L-30,-10.5", FRAME, 2.4),
      ];
    case "cat-eye": {
      const shape = (s: number) => `M${s * 3.4},-9 Q${s * 12},-13 ${s * 23},-16.5 Q${s * 24.6},-7 ${s * 18},-1.4 Q${s * 9},2.2 ${s * 3.4},-3.4Z`;
      return [
        ...[-1, 1].map((s) => path(shape(s), "#FFFFFF", { ...lens, "stroke-width": 2.2 })),
        glint("M-8,-8.4 L-13,-9.6 M8,-8.4 L13,-9.6"),
        stroke("M-3.6,-7 Q0,-9.4 3.6,-7 M23,-16 L30,-12 M-23,-16 L-30,-12", FRAME, 2.2),
      ];
    }
    case "shades": {
      const shape = (s: number) => `M${s * 2.8},-13 L${s * 22},-13 Q${s * 23},-4 ${s * 17},0 Q${s * 9},2.6 ${s * 3.6},-3Z`;
      return [
        ...[-1, 1].map((s) => path(shape(s), "#1E1B1A", { stroke: FRAME, "stroke-width": 1.8 })),
        stroke("M7,-10 L12,-10 M-7,-10 L-12,-10", "#FFFFFF", 1.5, { opacity: 0.45 }),
        stroke("M-3,-11.5 L3,-11.5 M22,-12 L30,-11.5 M-22,-12 L-30,-11.5", FRAME, 2),
      ];
    }
    default:
      return [];
  }
}

export function earrings(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.earrings === "hoops") {
    return [-32, 32].map((x) => circle(x, 7.5, 5.5, "none", { stroke: GOLD, "stroke-width": 2.6 }));
  }
  if (c.earrings === "studs") {
    return [-31.5, 31.5].flatMap((x) => [circle(x, 1.5, 3, GOLD), circle(x - 0.8, 0.7, 1, "#FFF3C9")]);
  }
  if (c.earrings === "drops") {
    return [-1, 1].flatMap((s) => [
      circle(s * 31.5, 1.4, 1.8, GOLD),
      stroke(`M${s * 31.5},2 L${s * 31.5},7`, GOLD, 1.3),
      path(`M${s * 31.5},6.4 Q${s * 35.4},12.4 ${s * 31.5},16.4 Q${s * 27.6},12.4 ${s * 31.5},6.4Z`, p.acc, { stroke: GOLD, "stroke-width": 1 }),
      circle(s * 30.4, 10.2, 0.9, "#FFF", { opacity: 0.7 }),
    ]);
  }
  return [];
}

/** How far a hairstyle's volume pushes headwear up (px, head space). */
const LIFT: Partial<Record<AvatarConfig["hair"], number>> = {
  afro: 4,
  pompadour: 4,
  quiff: 4,
  wavy: 3,
  mullet: 3,
  "curly-short": 4,
  "long-curly": 3,
  twists: 4,
  undercut: 3,
  "textured-crop": 3,
  shag: 3,
  locs: 2,
  "slick-back": 1,
};

export function headwear(c: AvatarConfig, p: Palette): SvgNode[] {
  const lift = LIFT[c.hair] ?? 0;
  const up = (nodes: SvgNode[]): SvgNode[] => (lift ? [group(`translate(0,${-lift})`, nodes)] : nodes);
  switch (c.head) {
    case "beret":
      // Tilted dome on the crown (left side lower), stalk on top, hair visible below the rim.
      return up([
        group("rotate(-10 0 -34)", [
          path("M-30,-29 Q-35,-52 -3,-52 Q31,-52 34,-30 Q35,-23 21,-22 L-19,-22 Q-31,-22 -30,-29Z", p.acc),
          path("M-30,-26 Q-28,-21 -16,-21 L19,-21 Q32,-22 34,-27 Q22,-24 0,-24 Q-20,-24 -30,-26Z", p.accDark),
          path("M2,-52 Q-1,-57 5,-58 Q8,-55 6,-52Z", p.accDark),
          stroke("M-18,-46 Q-6,-51 8,-48", lighten(p.acc, 35), 3, { opacity: 0.4 }),
        ]),
      ]);
    case "cap":
      // Crown plus a brim that grows out of the crown's lower edge.
      return up([
        path("M-32,-23 Q-34,-50 0,-50 Q34,-50 32,-23 Q0,-29 -32,-23Z", p.acc),
        stroke("M-22,-44 Q-10,-49 6,-47", lighten(p.acc, 35), 3, { opacity: 0.4 }),
        stroke("M0,-49 L0,-26", p.accDark, 1.4),
        stroke("M-17,-47 Q-22,-38 -23,-26 M17,-47 Q22,-38 23,-26", p.accDark, 1.2),
        circle(0, -50, 2.6, p.accDark),
        path("M-34,-22 Q0,-30 34,-22 Q37,-13 0,-12 Q-37,-13 -34,-22Z", p.accDark),
        path("M-34,-22 Q0,-30 34,-22 Q33,-19 0,-18 Q-33,-19 -34,-22Z", p.acc),
      ]);
    case "beanie":
      return up([
        path("M-32,-26 Q-35,-55 0,-55 Q35,-55 32,-26Z", p.acc),
        stroke("M-12,-52 L-12,-28 M0,-54 L0,-28 M12,-52 L12,-28", p.accDark, 1.3),
        stroke("M-24,-48 Q-14,-54 -4,-53", lighten(p.acc, 35), 3, { opacity: 0.4 }),
        rect(-35, -30, 70, 12, 6, p.accDark),
        stroke("M-26,-28 L-26,-20 M-17,-28 L-17,-20 M-8,-28 L-8,-20 M1,-28 L1,-20 M10,-28 L10,-20 M19,-28 L19,-20 M28,-28 L28,-20", p.acc, 1.2, { opacity: 0.55 }),
        circle(0, -57, 5.5, p.accDark),
        circle(-1.5, -58.5, 1.8, p.acc, { opacity: 0.5 }),
      ]);
    case "bucket":
      return up([
        path("M-31,-24 Q-33,-51 0,-51 Q33,-51 31,-24Z", p.acc),
        stroke("M-20,-45 Q-10,-50 4,-48", lighten(p.acc, 35), 3, { opacity: 0.4 }),
        path("M-32,-30 Q0,-25 32,-30 L31,-24 Q0,-19 -31,-24Z", p.accDark),
        // Brim sloping down all around.
        path("M-31,-24 Q0,-19 31,-24 L42,-13 Q0,-3 -42,-13Z", p.acc),
        path("M-42,-13 Q0,-3 42,-13 L41,-10 Q0,0 -41,-10Z", p.accDark),
        stroke("M-24,-15 Q0,-9 24,-15", p.accDark, 1, { opacity: 0.6, "stroke-dasharray": "2 2" }),
      ]);
    case "bandana": {
      const dots = [[-18, -40], [-6, -44], [8, -44], [20, -39], [-24, -29], [-9, -33], [5, -35], [16, -30], [26, -24]];
      return up([
        path("M-32,-16 Q-36,-49 0,-49 Q36,-49 32,-16 Q0,-27 -32,-16Z", p.acc),
        stroke(dots.map(([x, y]) => `M${x},${y} L${x},${y + 0.1}`).join(" "), CREAM, 3.4, { opacity: 0.85 }),
        path("M-32,-16 Q0,-27 32,-16 L31,-11 Q0,-21 -31,-11Z", p.accDark),
        // Knot at the left temple with two tails.
        circle(-32, -13, 4, p.accDark),
        path("M-34,-11 L-45,-4 L-38,-1Z M-35,-14 L-46,-14 L-42,-8Z", p.acc, { stroke: p.accDark, "stroke-width": 1, "stroke-linejoin": "round" }),
      ]);
    }
    case "headband":
      return [
        stroke("M-30,-13 Q-29,-36 0,-36 Q29,-36 30,-13", p.accDark, 6.4),
        stroke("M-30,-13 Q-29,-36 0,-36 Q29,-36 30,-13", p.acc, 4.8),
        stroke("M-22,-30 Q-10,-36 4,-35", lighten(p.acc, 40), 1.4, { opacity: 0.6 }),
      ];
    case "headphones": {
      const top = 36 + lift;
      const band = `M-36,-6 A36,${top} 0 0 1 36,-6`;
      const cup = (s: number) => [
        ellipse(s * 37, -4, 7.5, 11.5, "#3A3A3A"),
        ellipse(s * 38.5, -4, 4.5, 8, p.acc),
        ellipse(s * 38, -5, 2.2, 4, p.accDark, { opacity: 0.6 }),
      ];
      return [stroke(band, "#3A3A3A", 5), stroke(band, p.acc, 1.4, { opacity: 0.8 }), ...cup(-1), ...cup(1)];
    }
    default:
      return [];
  }
}

export function neckwear(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.neck === "scarf") {
    // Band that wraps the neck under the chin, a knot, and a tail with stripes.
    return [
      path("M-28,31 Q0,47 28,31 L33,43 Q0,61 -33,43Z", p.acc),
      path("M-33,43 Q0,61 33,43 L32,47 Q0,65 -32,47Z", p.accDark),
      stroke("M-22,36 Q0,48 22,36", p.accDark, 1.3, { opacity: 0.7 }),
      stroke("M-26,38 Q-16,43 -6,45", lighten(p.acc, 30), 1.6, { opacity: 0.5 }),
      path("M8,47 L24,44 L29,78 L13,81Z", p.acc),
      path("M9.5,59 L26,56 L26.8,61.5 L10.5,64.5Z M11.5,71 L28,68 L28.8,73.5 L12.5,76.5Z", p.accDark),
      circle(12, 49, 6, p.accDark),
    ];
  }
  if (c.neck === "bowtie") {
    // Big wings with a dark outline so it reads on any shirt colour, and a prominent knot.
    const line = darken(p.acc, 55);
    return [
      path("M-3,41 L-24,29 Q-28,41 -24,53Z", p.acc, { stroke: line, "stroke-width": 1.8, "stroke-linejoin": "round" }),
      path("M3,41 L24,29 Q28,41 24,53Z", p.acc, { stroke: line, "stroke-width": 1.8, "stroke-linejoin": "round" }),
      stroke("M-9,41 L-20,35 M-9,41 L-20,47 M9,41 L20,35 M9,41 L20,47", p.accDark, 1.4),
      rect(-5, 35, 10, 12, 3.5, p.accDark, { stroke: line, "stroke-width": 1.2 }),
    ];
  }
  if (c.neck === "necklace") {
    return [
      stroke("M-12.5,30 Q0,44 12.5,30", GOLD, 1.5),
      path("M0,41 Q3.4,45.6 0,50 Q-3.4,45.6 0,41Z", p.acc, { stroke: GOLD, "stroke-width": 1.2, "stroke-linejoin": "round" }),
      circle(-0.9, 45, 0.8, "#FFF", { opacity: 0.75 }),
    ];
  }
  if (c.neck === "pearls") {
    // Round dashes along the curve: a string of pearls in two strokes.
    const row = "M-13,30 Q0,45 13,30";
    const beads = { "stroke-dasharray": "0 3.5" };
    return [stroke(row, "#CFC6B4", 5.6, beads), stroke(row, "#F7F2E8", 4.6, beads)];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Whole avatar

/** All layers, back → front. */
export function avatarLayers(c: AvatarConfig): SvgNode[] {
  const p = paletteOf(c);
  const top = topArt(c, p);
  return [
    circle(0, 0, 70, p.bg),
    ...onHead(hairBack(c, p)),
    ...(top.back ?? []),
    ...neck(c, p),
    ...(top.inner ?? []),
    ...top.body,
    ...onHead(hairOver(c, p)),
    ...onHead([
      ...ears(c, p),
      ...head(c, p),
      ...hairFront(c, p),
      ...beard(c, p),
      ...stubble(c, p),
      ...eyes(c, p),
      ...brows(c, p),
      ...nose(c, p),
      ...freckles(c, p),
      ...blush(c),
      ...marks(c, p),
      ...mouth(c, p),
      ...moustache(c, p),
      ...glasses(c),
      ...earrings(c, p),
      ...headwear(c, p),
    ]),
    ...neckwear(c, p),
  ];
}
