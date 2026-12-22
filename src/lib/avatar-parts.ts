/**
 * Avatar drawing: one small function per part, each returning framework-neutral
 * nodes. `avatar-render.ts` turns the same tree into a string (server) or
 * Preact vnodes (client), so both outputs are identical.
 * Flat "sticker" style: no gradients. Light comes from the top left; depth comes from a few
 * flat tones: a darker underside, tapered highlights and strands, and low-opacity shade shapes.
 *
 * Geometry: the head, hair, face and headwear are drawn in "head space" inside one group that
 * scales and positions them on the shoulders (`HEAD_T`). Every facial feature is placed from the
 * `FACE` grid. The body is drawn in avatar space (viewBox -70..70, neck base y≈31).
 */

import { ACCENT_COLORS, BACKGROUNDS, HAIR_COLORS, HAIRS, SKINS, type AvatarConfig } from "./avatar";

export type Attrs = Record<string, string | number>;
export interface SvgNode {
  tag: string;
  attrs: Attrs;
  children?: (SvgNode | string)[];
}

/**
 * The face grid (head space, y down). Eyes sit just below the middle of the head (-38..26), the nose
 * tip is about halfway from the eyes to the chin, the mouth a third of the way from there to the chin.
 */
export const FACE = {
  browY: -14,
  eyeX: 11,
  eyeY: -4,
  noseTip: 7.5,
  /** Corners of a closed mouth. */
  mouthY: 13,
  /** Clear skin between the nose tip and the top of any mouth. */
  philtrum: 3,
  chin: 26,
  /** Half width of the face at the cheekbones. */
  cheek: 29,
  /** Where an earring hangs. */
  lobeX: 30.8,
  lobeY: 6.6,
} as const;

const el = (tag: string, attrs: Attrs, children?: (SvgNode | string)[]): SvgNode => ({ tag, attrs, children });
/** Path data without redundant separators and leading zeros. */
const compact = (d: string) =>
  d
    .replace(/\s*([a-zA-Z])\s*/g, "$1")
    .replace(/(?<![\d.])0(?=\.\d)/g, "")
    .replace(/[\s,]+-/g, "-");
const path = (d: string, fill: string, extra: Attrs = {}) => el("path", { d: compact(d), fill, ...extra });
/** Stroked path. `fill="none"` and round caps and joins are inherited from the root group (see avatar-render.ts). */
const stroke = (d: string, color: string, width: number, extra: Attrs = {}) =>
  el("path", { d: compact(d), stroke: color, "stroke-width": width, ...extra });
const circle = (cx: number, cy: number, r: number, fill: string, extra: Attrs = {}) => el("circle", { cx, cy, r, fill, ...extra });
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Attrs = {}) =>
  el("ellipse", { cx, cy, rx, ry, fill, ...extra });
const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, extra: Attrs = {}) =>
  el("rect", { x, y, width, height, rx, fill, ...extra });
const group = (transform: string, nodes: SvgNode[]) => el("g", { transform }, nodes);
/** Path data mirrored around x = 0. */
function flip(d: string): string {
  return d.replace(/([a-zA-Z])([^a-zA-Z]*)/g, (_m, cmd: string, args: string) => {
    const n = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const k = cmd.toUpperCase();
    const out = k === "V" ? n : k === "A" ? n.map((v, i) => (i % 7 === 4 ? 1 - v : i % 7 === 5 ? -v : v)) : n.map((v, i) => (k === "H" || i % 2 === 0 ? -v : v));
    return cmd + out.join(",");
  });
}
/** The nodes plus their mirror image around x = 0 (write the left side only). Paths carry both sides in one element. */
const mir = (nodes: SvgNode[]): SvgNode[] =>
  nodes.flatMap((n) => {
    const { d, cx, x, width } = n.attrs;
    if (d !== undefined) return [el(n.tag, { ...n.attrs, d: compact(`${d}${flip(String(d))}`) })];
    return [n, el(n.tag, { ...n.attrs, ...(cx !== undefined ? { cx: -Number(cx) } : { x: -Number(x) - Number(width) }) })];
  });
/** Round dots as one path. */
const dots = (at: readonly (readonly number[])[], size: number, color: string, extra: Attrs = {}): SvgNode =>
  stroke(at.map(([x, y]) => `M${x},${y}h.01`).join(""), color, size, extra);

const round = (v: number) => Math.round(v * 10) / 10;

/**
 * Tapered lines: every segment of `d` (absolute M, L and Q only) becomes a thin leaf that is `w` wide
 * in the middle and pointed at both ends, like a brush stroke.
 */
function leaf(d: string, w: number): string {
  let from = [0, 0];
  let out = "";
  for (const [, cmd, args] of d.matchAll(/([MLQ])([^MLQ]+)/g)) {
    const n = args.trim().split(/[\s,]+/).map(Number);
    const to = n.slice(-2);
    if (cmd !== "M") {
      const ctrl = cmd === "Q" ? n : [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
      const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const nx = (-(to[1] - from[1]) / len) * w;
      const ny = ((to[0] - from[0]) / len) * w;
      out += `M${from}Q${round(ctrl[0] + nx)},${round(ctrl[1] + ny)} ${to}Q${round(ctrl[0] - nx)},${round(ctrl[1] - ny)} ${from}Z`;
    }
    from = to;
  }
  return out;
}

/** Closed curly outline: outward bumps between the points (listed clockwise). */
function curls(points: readonly (readonly number[])[], k = 0.56): string {
  return points
    .map(([x, y], i) => {
      if (i === 0) return `M${x},${y}`;
      const r = Math.ceil(Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) * k);
      return `A${r},${r} 0 0 1 ${x},${y}`;
    })
    .join("")
    .concat("Z");
}
/** Points on an ellipse, clockwise; angles in degrees, 0 = right, 270 = up. */
function arc(cx: number, cy: number, rx: number, ry: number, from: number, to: number, n: number): number[][] {
  return Array.from({ length: n }, (_, i) => {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180;
    return [round(cx + rx * Math.cos(a)), round(cy + ry * Math.sin(a))];
  });
}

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
/** `a` with `t` (0..1) of `b` mixed in. */
function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}
/** A shadow on skin: darker and a little warmer, so it never looks grey. */
function warmShade(hex: string, pct: number): string {
  return toHex(channels(hex).map((v, i) => v * (1 - (pct / 100) * [0.72, 1, 1.12][i])));
}
const luma = (hex: string) => channels(hex).reduce((sum, v, i) => sum + v * [0.3, 0.59, 0.11][i], 0);

/** Cast shadows (used with a low opacity): darkens skin and hair alike. */
const SHADOW = "#5A2412";
const INK = "#2A211C";
const IRIS = "#5A3D2B";
const CREAM = "#F5F1EA";
const GOLD = "#D9A441";
const GOLD_DARK = "#9A6F22";
const GOLD_LIGHT = "#FFE9B0";

export interface Palette {
  skin: string;
  /** Skin in shade: cheek, jaw and neck shadows. */
  skinShade: string;
  /** Lines on skin: nose, ear fold, eyelid crease. */
  skinLine: string;
  mouth: string;
  lip: string;
  hair: string;
  hairDark: string;
  hairDeep: string;
  hairLight: string;
  /** Strand lines: lighter than very dark hair, darker than the rest. */
  hairLine: string;
  top: string;
  topDark: string;
  topLight: string;
  acc: string;
  accDark: string;
  accLight: string;
  bg: string;
}

export function paletteOf(c: AvatarConfig): Palette {
  const skin = SKINS[c.skin].hex;
  const hair = HAIR_COLORS[c.hairColor].hex;
  const top = ACCENT_COLORS[c.topColor].hex;
  const acc = ACCENT_COLORS[c.accColor].hex;
  return {
    skin,
    skinShade: warmShade(skin, 22),
    skinLine: warmShade(skin, 38),
    mouth: warmShade(skin, 58),
    lip: mix(warmShade(skin, 14), "#C4404E", 0.42),
    hair,
    hairDark: darken(hair, 19),
    hairDeep: darken(hair, 36),
    hairLight: lighten(hair, 30),
    hairLine: luma(hair) < 50 ? lighten(hair, 16) : darken(hair, 30),
    top,
    topDark: darken(top, 22),
    topLight: lighten(top, 14),
    acc,
    accDark: darken(acc, 24),
    accLight: lighten(acc, 35),
    bg: BACKGROUNDS[c.bg].hex,
  };
}

/** Head space → avatar space. */
const HEAD_T = "translate(0,-1) scale(1.07)";
const onHead = (nodes: SvgNode[]): SvgNode[] => [group(HEAD_T, nodes)];
/** The f look has slightly narrower shoulders: clothes and neckwear are drawn once, for m. */
const onBody = (c: AvatarConfig, nodes: SvgNode[]): SvgNode[] => (c.body === "f" && nodes.length > 0 ? [group("scale(.93,1)", nodes)] : nodes);

// ---------------------------------------------------------------------------
// Hair. Each style has up to four parts:
//   back  behind the body and the head (volume, hair that hangs behind the shoulders)
//   over  in front of the clothes, behind the face (locks that fall over the shoulders)
//   top   the front layer (crown, fringe, hairline)
//   knot  buns on top (hidden under hats)
//   hat   replaces `back` under a hat (for volume that would stick out above it)

interface HairArt {
  back?: (p: Palette) => SvgNode[];
  over?: (p: Palette) => SvgNode[];
  top: (p: Palette) => SvgNode[];
  knot?: (p: Palette) => SvgNode[];
  hat?: (p: Palette) => SvgNode[];
}

/** A hair shape with its cast shadow on the skin and a darker underside: depth for the hairline and fringe. */
const rim = (d: string, p: Palette, dy = 1.7): SvgNode[] => [
  path(d, SHADOW, { opacity: 0.2, transform: "translate(0,1.8) scale(.94,1)" }),
  path(d, p.hairDark),
  path(d, p.hair, { transform: `translate(0,${-dy})` }),
];
/** The same for curly outlines, with a simple shadow under the hairline. */
const curlyRim = (points: number[][], p: Palette): SvgNode[] => {
  const d = curls(points);
  return [
    path("M-28,-6 C-26,-22 -12,-27 0,-27 C12,-27 26,-22 28,-6 C24,-15 12,-20.6 0,-20.6 C-12,-20.6 -24,-15 -28,-6Z", SHADOW, { opacity: 0.2 }),
    path(d, p.hairDark),
    path(d, p.hair, { transform: "translate(0,-1.7)" }),
  ];
};
/** Soft highlight that follows the curve and fades to a point at both ends. */
const shine = (d: string, p: Palette, w = 3.4): SvgNode => path(leaf(d, w), p.hairLight, { opacity: 0.45 });
/** Strand lines along the flow of the hair (few, tapered and low contrast, so they fade out at small sizes). */
const strands = (d: string, p: Palette, w = 1.5): SvgNode => path(leaf(d, w), p.hairLine, { opacity: 0.6 });
const under = (d: string, p: Palette, opacity = 0.6): SvgNode => path(d, p.hairDeep, { opacity });

/** Hair behind the head, for the styles that show the ears. */
const SKULL = "M-31,-5 C-35,-31 -22,-48.5 0,-48.5 C22,-48.5 35,-31 31,-5Z";
const skull = (p: Palette): SvgNode => path(SKULL, p.hair);

/** Combed back from the hairline: ponytails and buns. */
const SLICKED =
  "M-29.4,-2 C-34,-12 -33,-30 -22,-40 C-10,-49.5 10,-49.5 22,-40 C33,-30 34,-12 29.4,-2 C28.4,-10 26,-16 21,-21 C14,-27.5 6,-29 0,-29 C-6,-29 -14,-27.5 -21,-21 C-26,-16 -28.4,-10 -29.4,-2Z";
/** The strands of combed-back hair, gathering at (x, y). */
const combed = (p: Palette, x = 0, y = -46): SvgNode =>
  strands(`M-25,-19 Q-20,-34 ${x - 5},${y} M-14,-27 Q-11,-38 ${x - 2},${y} M14,-27 Q11,-38 ${x + 2},${y} M25,-19 Q20,-34 ${x + 5},${y}`, p);
const slicked = (p: Palette, x = 0, y = -46): SvgNode[] => [...rim(SLICKED, p), combed(p, x, y), shine("M-21,-35 Q-13,-43 -4,-43.5", p, 3)];

/** Behind the neck: the inside of long hair, a darker tone for depth. */
const napeShade = (p: Palette, h: number): SvgNode => under(`M-24,0 L24,0 L26,${h} L-26,${h}Z`, p, 0.5);

/** One lock of hair that falls over the left shoulder, ending in a soft point at y = `end`. */
function lock(p: Palette, end: number, out = 35): SvgNode[] {
  const m = round(end * 0.55);
  return [
    path(`M-24,-8 C${-out - 2},4 ${-out - 1},${m} ${-out},${end - 12} C${-out + 1},${end - 4} ${-out + 5},${end + 1} ${-out + 11},${end + 3} C-19,${end - 4} -18,${m} -20,14Z`, p.hair),
    path(`M-20,14 C-18,${m} -19,${end - 4} ${-out + 11},${end + 3} C-26,${end - 8} -26,${m} -23,18Z`, p.hairDark, { opacity: 0.8 }),
    shine(`M${-out + 3},10 Q${-out + 1},${m} ${-out + 5},${end - 8}`, p, 2.6),
  ];
}

/** Clipped sides: hair and skin mixed, for the styles that are long on top. */
const clipped = (c: Palette, t = 0.4): SvgNode[] =>
  mir([path("M-29.2,-1 C-32,-10 -33,-25 -25,-35 L-18,-26 C-24,-19 -27.6,-10 -29.2,-1Z", mix(c.hair, c.skin, t))]);

/** Side parting on the left: short hair sweeping to both sides (`side` = y where the side pieces end). */
const sidePart = (side: number) =>
  `M-31,${side} C-37,-8 -36,-29 -25,-39 C-13,-51 13,-51 25,-39 C36,-29 37,-8 31,${side} C30,-6 29,-13 25.5,-18 C12,-19 -3,-25 -10,-35 C-12,-26 -18,-20 -25.5,-17 C-29,-12 -30,-6 -31,${side}Z`;
/** One half of a middle parting. */
const centrePart = (side: number) =>
  `M0,-49 C-26,-50 -38,-32 -31.5,${side} C-30.5,-5 -29.5,-11 -26.5,-16 C-15,-18 -5,-25 0,-36Z`;

/** Long hair behind the shoulders, down to `h`. */
const curtain = (p: Palette, h: number, w = 38): SvgNode[] => [
  path(`M0,-49.5 C-28,-49.5 -38,-30 -36.5,-8 C-36,8 ${-w},${h - 20} ${-w},${h - 5} Q${-w},${h} ${-w + 6},${h} L${w - 6},${h} Q${w},${h} ${w},${h - 5} C${w},${h - 20} 36,8 36.5,-8 C38,-30 28,-49.5 0,-49.5Z`, p.hair),
  napeShade(p, h),
];

/** A plait on the left side: interleaved lobes from y = `y` down, `n` pairs. */
function plait(p: Palette, x: number, y: number, n: number): SvgNode[] {
  let d = "";
  for (let i = 0; i < n; i++) {
    const at = y + i * 9;
    d += `M${x + 1},${at}c-8,-1.6 -9.6,6.6 -2,10.6c3.4,-2.4 4.2,-7 2,-10.6ZM${x - 1},${at + 4.5}c8,-1.6 9.6,6.6 2,10.6c-3.4,-2.4 -4.2,-7 -2,-10.6Z`;
  }
  const end = y + n * 9 + 4;
  return [
    stroke(`M${x + 2},${y - 1}L${x},${y + 5}L${x},${end - 4}`, p.hairDeep, 8),
    path(`M${x - 3},${end}Q${x - 4.5},${end + 8} ${x},${end + 10}Q${x + 4.5},${end + 8} ${x + 3},${end}Z`, p.hair),
    path(d, p.hair, { stroke: p.hairDeep, "stroke-width": 0.9 }),
    rect(x - 4, end - 1.5, 8, 4.4, 2, p.acc),
  ];
}

/** Ropes of hair (locs, twists, box braids): strokes with a dark edge and regular marks. */
function ropes(d: string, p: Palette, w: number, gap: number): SvgNode[] {
  return [
    stroke(d, p.hairDeep, w + 1.2),
    stroke(d, p.hair, w),
    stroke(d, p.hairLine, round(w * 0.6), { "stroke-dasharray": `.8 ${gap}`, "stroke-linecap": "butt", opacity: 0.45 }),
  ];
}
/** Twisted ropes: overlapping round links give a knobbly edge. */
function twisted(d: string, p: Palette, w: number, gap: number): SvgNode[] {
  const links = { "stroke-dasharray": `0 ${gap}` };
  return [stroke(d, p.hairDeep, w + 1.3, links), stroke(d, p.hair, w, links)];
}
/** The same line on both sides. */
const both = (lines: (s: number) => string) => lines(-1) + lines(1);

const COIL = "M-15,-34 Q-11,-39 -7,-35 M2,-37 Q6,-42 10,-37 M17,-32 Q21,-36 24,-31 M-26,-26 Q-24,-31 -19,-29";
const CURLY_LINE = [[26, -11], [21, -20], [13, -25], [4, -26], [-5, -26], [-14, -25], [-21, -20], [-26, -11]];

const ART: Record<AvatarConfig["hair"], HairArt> = {
  none: { top: () => [] },
  short: {
    top: (p) => [
      ...rim(
        "M-29.4,-1 C-33,-10 -35,-27 -26,-38 C-18,-48 -4,-51 7,-50 C23,-49 35,-35 32.5,-13 C32,-8 31,-4 29.4,-1 C28.8,-6 28,-12 25.5,-17 C22.5,-18.5 20,-21 18.5,-24.5 C16.5,-21 12,-18.4 7,-18 C9,-20 9.8,-22 9.4,-24.4 C4,-19.6 -3,-17.6 -10,-18 C-7.4,-20 -6.2,-22 -6,-24.2 C-12,-20.4 -19,-18.6 -24.5,-17 C-27.4,-12 -28.8,-6 -29.4,-1Z",
        p,
      ),
      strands("M-22,-37 Q-8,-44 -5,-27 M-8,-45 Q12,-42 10.5,-27 M8,-47 Q24,-42 20,-27 M-28,-28 Q-23,-34 -15,-24", p),
      shine("M-24,-34 Q-14,-46 4,-46", p, 4),
    ],
  },
  buzz: {
    top: (p) => [
      path("M-28.8,-2 C-32,-24 -22,-40.5 0,-40.5 C22,-40.5 32,-24 28.8,-2 C28,-10 26,-15 23,-19 C16,-24 8,-25.5 0,-25.5 C-8,-25.5 -16,-24 -23,-19 C-26,-15 -28,-10 -28.8,-2Z", mix(p.hair, p.skin, 0.42)),
      path("M-26,-20 C-23,-34 -13,-40.5 0,-40.5 C13,-40.5 23,-34 26,-20 C18,-28 9,-29.5 0,-29.5 C-9,-29.5 -18,-28 -26,-20Z", mix(p.hair, p.skin, 0.18)),
      shine("M-19,-31 Q-10,-38 2,-37.5", p, 2.6),
    ],
  },
  wavy: {
    top: (p) => [
      ...rim(
        "M-29.4,-1 C-34,-8 -37,-19 -32.5,-28 C-34,-38 -25,-47 -15,-46 C-9,-53 5,-53.5 11,-48 C21,-49.5 31,-42 31,-31 C36.5,-23 34,-8 29.4,-1 C29.2,-8 28,-13 25,-17.5 C20,-15.5 15,-18 13,-23 C9,-17 1,-16.5 -3,-22 C-8,-16.5 -15.5,-16.5 -18.5,-21 C-21.5,-18 -25,-17 -26,-13 C-28,-9 -29,-5 -29.4,-1Z",
        p,
      ),
      strands("M-16,-44 Q-20,-34 -13,-23 M-2,-49 Q-10,-38 0,-24 M12,-47 Q4,-36 14,-24 M25,-41 Q19,-31 26,-20", p, 1.8),
      shine("M-27,-34 Q-22,-42 -14,-42 M-10,-46 Q0,-50 8,-46", p, 3),
    ],
  },
  "curly-short": {
    back: (p) => [skull(p)],
    top: (p) => [
      ...curlyRim([[-29, -1], [-34, -11], [-33, -24], [-26, -36], [-14, -45], [0, -48], [14, -45], [26, -36], [33, -24], [34, -11], [29, -1], [27.4, -6], ...CURLY_LINE, [-27.4, -6]], p),
      strands(COIL, p, 1.8),
      shine("M-28,-31 Q-26,-37 -21,-38 M-17,-41 Q-11,-46 -5,-44", p, 2.6),
    ],
  },
  "side-swept": {
    top: (p) => [
      ...rim(sidePart(-1), p),
      strands("M-8,-43 Q12,-40 26,-23 M-9,-38 Q6,-28 22,-20.5 M-12,-41 Q-22,-36 -28,-20 M2,-47 Q24,-44 31,-20", p),
      shine("M-2,-44 Q12,-44 21,-35", p, 3.6),
    ],
  },
  "middle-part": {
    top: (p) => [
      ...mir(rim(centrePart(1), p)),
      strands("M-2,-45 Q-20,-38 -28,-16 M-2,-39 Q-12,-26 -24,-18.5 M2,-45 Q20,-38 28,-16 M2,-39 Q12,-26 24,-18.5", p),
      shine("M-27,-33 Q-18,-45 -6,-45", p, 3.4),
    ],
  },
  pompadour: {
    top: (p) => [
      ...clipped(p, 0.3),
      ...rim(
        "M-27.6,-15 C-35,-29 -35,-46 -20,-53 C-4,-60 22,-60 30,-46 C35.6,-36 32,-24 27.6,-15 C26,-21 22,-25.5 16,-28 C4,-32 -13,-31 -21,-25 C-24.6,-22 -26.4,-19 -27.6,-15Z",
        p,
      ),
      strands("M-22,-27 Q-31,-45 -10,-53 M-14,-31 Q-20,-46 6,-52 M-4,-32 Q-4,-46 20,-49 M8,-32 Q14,-42 29,-39", p, 1.8),
      shine("M-23,-42 Q-18,-55 6,-55.5", p, 4),
    ],
  },
  crop: {
    top: (p) => [
      ...rim(
        "M-29.4,-2 C-33,-12 -34,-29 -24,-38 C-13,-47.5 13,-47.5 24,-38 C34,-29 33,-12 29.4,-2 C28.6,-8 27.6,-13 25.5,-18 Q22,-18 20,-20.4 Q17,-17.6 12.4,-19.4 Q8.4,-17 4.6,-19.4 Q0,-17 -3.6,-19.6 Q-8,-17.2 -11.6,-19.8 Q-16,-17.4 -19.6,-20 Q-22,-17.8 -25.5,-18 C-27.6,-13 -28.6,-8 -29.4,-2Z",
        p,
      ),
      strands("M-15,-40 Q-19,-32 -19.6,-22 M-5,-43 Q-8,-33 -7,-22 M6,-43 Q7,-33 5,-22 M16,-40 Q19,-32 18,-22", p),
      shine("M-23,-32 Q-14,-42 2,-41.5", p, 3.4),
    ],
  },
  mullet: {
    back: (p) => [
      path("M-30,-8 C-37,8 -39,24 -35,39 Q-29,43 -22,41 L22,41 Q29,43 35,39 C39,24 37,8 30,-8Z", p.hair),
      napeShade(p, 40),
      strands("M-31,8 Q-34,20 -31,32 M31,8 Q34,20 31,32", p),
    ],
    top: (p) => [
      ...rim(
        "M-29.4,-1 C-34,-10 -36,-26 -28,-36 C-27,-43 -18,-47 -12,-46 C-5,-52 7,-52 13,-46 C22,-47 28,-41 29,-35 C36,-25 34,-10 29.4,-1 C29,-8 28,-13 25.5,-17 C21,-19 18,-21 16,-25 C11,-20 4,-18.4 -2,-22 C-7,-18.4 -14,-18.6 -18,-23 C-20,-19.6 -23,-18 -25.5,-17 C-28,-13 -29,-8 -29.4,-1Z",
        p,
      ),
      strands("M-12,-43 Q-19,-34 -16,-24 M0,-47 Q-6,-36 -1,-24 M12,-44 Q19,-36 14,-24 M25,-38 Q28,-28 25,-20", p, 1.7),
      shine("M-27,-32 Q-20,-43 -11,-42.5", p, 3),
    ],
  },
  quiff: {
    top: (p) => [
      ...clipped(p, 0.3),
      ...rim(
        "M-27.6,-15 C-33,-27 -35,-41 -25,-49 C-20,-52 -16,-52 -13,-56 C-7,-60 0,-55 5,-59 C15,-61 25,-55 28.5,-46 C34,-37 32,-24 27.6,-15 C26,-21 22,-25.5 16,-28 C4,-32 -13,-31 -21,-25 C-24.6,-22 -26.4,-19 -27.6,-15Z",
        p,
      ),
      strands("M-21,-27 Q-29,-40 -14,-52 M-12,-31 Q-17,-44 1,-54 M-1,-32 Q0,-44 17,-54 M10,-31 Q14,-40 27,-43", p, 1.8),
      shine("M-25,-39 Q-23,-48 -11,-52", p, 3.6),
    ],
  },
  "man-bun": {
    knot: (p) => [circle(0, -52, 8.4, p.hair), strands("M-6,-49 Q2,-50 5,-57 M-3,-46 Q6,-47 7.6,-53", p), shine("M-5.6,-54 Q-3,-58.6 2,-58", p, 2)],
    top: (p) => [...slicked(p), stroke("M-5,-45.6 Q0,-43.8 5,-45.6", p.hairDeep, 2)],
  },
  shoulder: {
    back: (p) => curtain(p, 36, 35),
    over: (p) => mir(lock(p, 38, 34)),
    top: (p) => [
      ...rim(sidePart(-1), p),
      strands("M-8,-43 Q12,-40 26,-23 M-9,-38 Q6,-28 22,-20.5 M-12,-41 Q-22,-36 -28,-20", p),
      shine("M-2,-44 Q12,-44 21,-35", p, 3.6),
    ],
  },
  bob: {
    back: (p) => [
      path("M0,-49.5 C27,-49.5 38,-31 36.5,-9 C36,3 38.5,11 35,19 C29,24 20,23 15,18 L-15,18 C-20,23 -29,24 -35,19 C-38.5,11 -36,3 -36.5,-9 C-38,-31 -27,-49.5 0,-49.5Z", p.hair),
      under("M-24,0 L24,0 L20,20.6 L15,18 L-15,18 L-20,20.6Z", p),
    ],
    top: (p) => [
      ...rim(sidePart(9), p),
      strands("M-8,-43 Q12,-40 28,-20 M-9,-38 Q6,-28 22,-20.5 M-12,-41 Q-24,-36 -30,-14 M2,-47 Q26,-44 33,-12", p),
      shine("M-2,-44 Q12,-44 21,-35 M-34,-2 Q-35,8 -33,15", p, 3.4),
    ],
  },
  "lob-bangs": {
    back: (p) => curtain(p, 30, 38),
    over: (p) => mir(lock(p, 32, 37)),
    top: (p) => [
      ...rim(
        "M-31.5,8 C-38,-8 -37,-29 -25.5,-40 C-13,-51 13,-51 25.5,-40 C37,-29 38,-8 31.5,8 C30.6,0 29.6,-7 27.6,-13 Q27,-16.4 23,-17 Q17,-15.4 12.6,-16.4 Q6,-14.8 0,-15.8 Q-6,-14.8 -12.6,-16.4 Q-17,-15.4 -23,-17 Q-27,-16.4 -27.6,-13 C-29.6,-7 -30.6,0 -31.5,8Z",
        p,
      ),
      strands("M-7,-46 Q-15,-34 -14,-19 M0,-47 Q-1,-32 0,-18.5 M7,-46 Q15,-34 14,-19 M-13,-44 Q-26,-34 -28,-14 M13,-44 Q26,-34 28,-14", p),
      shine("M-23,-34 Q-13,-43.5 3,-43", p, 3.8),
    ],
  },
  long: {
    back: (p) => curtain(p, 44),
    over: (p) => mir(lock(p, 58)),
    top: (p) => [
      ...rim(flip(sidePart(9)), p),
      strands("M8,-43 Q-12,-40 -28,-20 M9,-38 Q-6,-28 -22,-20.5 M12,-41 Q24,-36 30,-14 M-2,-47 Q-26,-44 -33,-12", p),
      shine("M-23,-34 Q-14,-45 2,-44.5", p, 3.8),
    ],
  },
  "long-curly": {
    back: (p) => [path(curls([...arc(0, -12, 37, 37, 175, 365, 10), [41, 10], [40, 34], [-40, 34], [-41, 10]]), p.hair), napeShade(p, 36)],
    hat: (p) => [path(curls([[-33, -16], [33, -16], [40, -2], [42, 14], [40, 34], [-40, 34], [-42, 14], [-40, -2]]), p.hair), napeShade(p, 36)],
    over: (p) =>
      mir([
        path(curls([[-26, -8], [-19, 6], [-18, 21], [-18, 35], [-22, 48], [-35, 48], [-41, 36], [-42, 21], [-41, 6]]), p.hair),
        strands("M-37,7 Q-31,13 -23,8 M-37,20 Q-30,26 -22,20 M-37,33 Q-30,39 -22,33", p, 2),
        shine("M-39,10 Q-41,18 -38,24", p, 2.2),
      ]),
    top: (p) => [
      ...curlyRim([[-31, 6], [-37, -6], [-36, -21], [-28, -36], [-15, -46], [0, -49.5], [15, -46], [28, -36], [36, -21], [37, -6], [31, 6], [28, -2], ...CURLY_LINE, [-28, -2]], p),
      strands(COIL, p, 1.8),
      shine("M-31,-27 Q-28,-35 -22,-37 M-18,-41 Q-11,-46 -4,-45", p, 2.8),
    ],
  },
  ponytail: {
    back: (p) => [
      skull(p),
      path("M22,-38 C42,-47 54,-28 50,-6 C48,9 46,18 39,28 C36,18 38,9 37,-2 C36,-13 32,-20 22,-24Z", p.hair),
      path("M39,28 C36,18 38,9 37,-2 C41,8 42,18 39,28Z", p.hairDark),
      strands("M32,-33 Q47,-22 42,8", p, 1.8),
      shine("M40,-36 Q49,-26 46.5,-8", p, 2.6),
    ],
    top: (p) => [
      ...rim(SLICKED, p),
      strands("M-24,-20 Q-12,-38 26,-37 M-10,-28 Q2,-37 27,-34 M8,-28 Q18,-32 28,-31", p),
      shine("M-22,-34 Q-14,-43.5 2,-44", p, 3.4),
      path("M27,-39 Q33,-35 32,-26 L28,-26 Q28.6,-33 24.6,-36Z", p.acc),
    ],
  },
  bun: {
    knot: (p) => [
      circle(0, -53, 10.4, p.hair),
      path("M-10,-50 A10.4,10.4 0 0 0 10,-50 Q0,-45.6 -10,-50Z", p.hairDark),
      strands("M-8,-50 Q0,-49 6,-59 M-3,-46.6 Q6,-47 9,-54", p, 1.8),
      shine("M-7,-55 Q-5,-61.4 2,-61", p, 2.4),
    ],
    top: (p) => [...slicked(p), stroke("M-6,-45.4 Q0,-43.2 6,-45.4", p.acc, 2.4)],
  },
  pixie: {
    top: (p) => [
      ...rim(
        "M-30.4,5 C-36,-8 -36,-28 -24.5,-39 C-13,-50 11,-51 22.5,-41 C34,-31 34.6,-13 30,0 C28.6,-5 28.4,-11 26,-16 C23,-23 18,-28 13,-31 C8,-22.5 -3,-15.6 -14,-13.4 C-13,-14.8 -12.4,-16 -12.2,-17 C-17,-14 -21.4,-12.6 -25,-9.6 C-26,-4 -28,1 -30.4,5Z",
        p,
      ),
      strands("M12,-43 Q2,-26 -16,-17 M6,-46 Q-12,-34 -26,-13 M-6,-46 Q-24,-36 -30,-8 M16,-41 Q26,-34 29,-14", p),
      shine("M-26,-31 Q-18,-43 -4,-44", p, 3.8),
    ],
  },
  braids: {
    back: (p) => [skull(p)],
    over: (p) => mir(plait(p, -34, 8, 4)),
    top: (p) => [
      ...rim(SLICKED, p),
      strands("M0,-47 L0,-31.5 M-3,-46 Q-18,-38 -28,-12 M-3,-41 Q-14,-32 -24,-19 M3,-46 Q18,-38 28,-12 M3,-41 Q14,-32 24,-19", p),
      shine("M-23,-33 Q-15,-43 -4,-44", p, 3),
    ],
  },
  "curtain-bangs": {
    back: (p) => curtain(p, 40),
    over: (p) => mir(lock(p, 50)),
    top: (p) => [
      ...mir(rim("M0,-49 C-28,-50.5 -40,-28 -33,12 C-31.6,4 -30.4,-3 -28,-7 C-19,-8.6 -6,-19 0,-36Z", p)),
      strands("M-2,-45 Q-22,-37 -31,-6 M-2,-40 Q-13,-20 -27,-10 M2,-45 Q22,-37 31,-6 M2,-40 Q13,-20 27,-10", p, 1.7),
      shine("M-28,-30 Q-20,-45 -6,-45", p, 3.4),
    ],
  },
  "high-ponytail": {
    back: (p) => [
      skull(p),
      // Rises from the crown, arcs over and falls behind the head on the left.
      path("M2,-46 C-4,-63 -32,-66 -43,-47 C-53,-30 -51,-2 -40,21 C-37,8 -38,-8 -34,-20 C-30,-33 -18,-41 -2,-41Z", p.hair),
      path("M-40,21 C-37,8 -38,-8 -34,-20 C-41,-8 -43,8 -40,21Z", p.hairDark),
      strands("M-8,-52 Q-36,-54 -43,-4 M-12,-46 Q-34,-44 -40,-8", p, 1.8),
      shine("M-26,-57 Q-42,-50 -46,-26", p, 2.8),
    ],
    hat: (p) => [skull(p), path("M-20,4 C-38,0 -48,14 -42,36 C-35,34 -27,27 -20,16Z", p.hair), strands("M-28,7 Q-40,12 -40,30", p, 1.8)],
    top: (p) => [...slicked(p, -3, -46), path("M-8,-46.5 Q-2,-51.5 4,-48 L4.6,-43.6 Q-2,-46.6 -7,-42Z", p.acc)],
  },
  "space-buns": {
    back: (p) => [skull(p)],
    knot: (p) =>
      mir([
        circle(-21.5, -47, 9.6, p.hair),
        path("M-31,-45 A9.6,9.6 0 0 0 -13.6,-41.6 Q-23,-39.4 -31,-45Z", p.hairDark),
        strands("M-29,-45 Q-20,-43 -16,-53", p, 1.8),
        shine("M-28,-49 Q-26,-54.6 -20,-54.6", p, 2.2),
      ]),
    top: (p) => [
      ...rim(SLICKED, p),
      strands("M0,-47 L0,-31.5 M-3,-33 Q-12,-35 -18,-41 M-14,-26 Q-18,-32 -20,-40 M-26,-16 Q-26,-30 -23,-40 M3,-33 Q12,-35 18,-41 M14,-26 Q18,-32 20,-40 M26,-16 Q26,-30 23,-40", p),
    ],
  },
  "wavy-long": {
    back: (p) => [
      path("M0,-49.5 C-28,-49.5 -39,-31 -36,-11 C-42,-2 -41,6 -38,13 C-43,22 -42,32 -38,42 L38,42 C42,32 43,22 38,13 C41,6 42,-2 36,-11 C39,-31 28,-49.5 0,-49.5Z", p.hair),
      napeShade(p, 42),
    ],
    over: (p) =>
      mir([
        path("M-25,-8 C-35,2 -35,9 -32,16 C-28,24 -39,31 -38,41 C-37.4,50 -30,56 -23,56 C-18,48 -20,41 -23,36 C-26,29 -17,24 -19,15Z", p.hair),
        path("M-19,15 C-17,24 -26,29 -23,36 C-20,41 -18,48 -23,56 C-27,50 -26,43 -28.4,37 C-30,30 -22,25 -19,15Z", p.hairDark, { opacity: 0.8 }),
        shine("M-31,6 Q-31,12 -28.6,18 M-31.6,30 Q-36,36 -34,45", p, 2.6),
      ]),
    top: (p) => [
      ...rim(
        "M-31.5,10 C-39,-6 -38,-28 -26,-39.5 C-14,-51 13,-51 25,-39.5 C37,-29 38,-6 31.5,10 C31.4,0 30,-7 26.5,-13.5 C18,-16 10,-24 8,-34.5 C2,-27 -6,-25 -13,-21 C-19,-18 -23,-14 -26.5,-11 C-30,-5 -31,2 -31.5,10Z",
        p,
      ),
      strands("M7,-43 Q-4,-32 -20,-24 M4,-46 Q-24,-40 -31,-10 M10,-42 Q24,-34 28,-16 M9,-38 Q15,-26 24,-18", p, 1.7),
      shine("M-26,-31 Q-17,-44.5 -2,-45", p, 3.8),
    ],
  },
  "half-up": {
    back: (p) => curtain(p, 40),
    over: (p) => mir(lock(p, 48)),
    knot: (p) => [circle(0, -51.5, 8, p.hair), strands("M-6,-49 Q1,-49 5,-56", p, 1.6), shine("M-5.4,-53 Q-3.6,-58 1.6,-57.8", p, 2)],
    top: (p) => [
      ...rim(
        "M-31.5,9 C-37.5,-8 -36.5,-30 -24,-40.5 C-12,-50 12,-50 24,-40.5 C36.5,-30 37.5,-8 31.5,9 C30.6,-3 27,-14 21,-20.5 C14,-27.5 6,-29 0,-29 C-6,-29 -14,-27.5 -21,-20.5 C-27,-14 -30.6,-3 -31.5,9Z",
        p,
      ),
      combed(p),
      shine("M-24,-33 Q-15,-44 -5,-44.5", p, 3.2),
      stroke("M-5,-45.4 Q0,-43.4 5,-45.4", p.acc, 2.2),
    ],
  },
  afro: {
    back: (p) => [path(curls(arc(0, -17, 39.5, 38, 100, 440, 18)), p.hair)],
    hat: (p) => [path(curls([...arc(0, -10, 40, 30, 200, 340, 3), ...arc(0, -10, 40, 32, 350, 550, 13)]), p.hair)],
    top: (p) => [
      ...curlyRim([[-30, -4], [-34, -18], [-22, -36], [0, -42], [22, -36], [34, -18], [30, -4], ...CURLY_LINE], p),
      strands("M-30,-34 Q-27,-40 -22,-37 M-12,-44 Q-8,-50 -3,-45 M8,-46 Q13,-50 17,-45 M25,-36 Q30,-39 32,-33 M-20,-29 Q-16,-34 -12,-30 M-3,-33 Q1,-38 5,-33 M14,-31 Q18,-35 22,-30", p, 2),
      shine("M-35,-24 Q-33,-40 -21,-47 M-16,-49 Q-10,-52.6 -3,-52.4", p, 3.4),
    ],
  },

  // ----- added in the polish pass -----
  "textured-crop": {
    top: (p) => [
      ...clipped(p, 0.2),
      ...rim(
        "M-27.6,-14 C-34,-26 -34,-36 -26,-41 C-25,-47 -17,-49 -12,-47 C-8,-53 1,-52 4,-49 C10,-54 19,-50 20,-46 C28,-45 33,-37 31,-29 C31.6,-23 30,-18 27.6,-14 C26,-16.4 24.6,-19 24,-22 C22,-18 18,-16.4 14.6,-16.6 C16,-18.6 16.4,-20.4 16,-22.6 C12,-18 6,-16 1,-17 C3,-19 3.8,-21 3.6,-23 C-1,-18.4 -8,-16.4 -13,-17.6 C-11,-19.4 -10,-21.4 -10,-23 C-15,-18.6 -21,-17 -27.6,-14Z",
        p,
      ),
      strands("M-13,-44 Q-22,-34 -20,-22 M3,-47 Q-9,-38 -6,-24 M18,-45 Q6,-37 9,-24 M28,-37 Q20,-31 21,-23", p, 1.8),
      shine("M-26,-35 Q-23,-43 -13,-43 M-8,-46 Q-3,-49 2,-46", p, 2.8),
    ],
  },
  fade: {
    top: (p) => [
      ...clipped(p, 0.6),
      ...mir([path("M-31.4,-15 C-32,-24 -30,-31 -25,-35 L-18,-26 C-22,-22 -25,-18 -26.6,-14Z", mix(p.hair, p.skin, 0.28))]),
      ...rim("M-27,-20 C-32,-33 -21,-46 -4,-47 C14,-48.5 32,-39 27,-20 C22,-24.6 12,-26.5 0,-26.5 C-12,-26.5 -22,-24.6 -27,-20Z", p),
      strands("M-18,-40 Q-19,-34 -16,-28 M-7,-43 Q-7,-36 -5,-29 M5,-43.6 Q6,-36 6,-29 M17,-40 Q19,-34 17,-28", p),
      shine("M-23,-33 Q-15,-43 0,-43.5", p, 3.4),
    ],
  },
  "slick-back": {
    top: (p) => [
      ...rim(
        "M-29.4,-2 C-34,-12 -34,-31 -23,-41 C-11,-51 11,-51 23,-41 C34,-31 34,-12 29.4,-2 C28.4,-11 26,-19 21,-25 C15,-30 9,-28.6 0,-31 C-9,-28.6 -15,-30 -21,-25 C-26,-19 -28.4,-11 -29.4,-2Z",
        p,
      ),
      strands("M-23,-24 Q-24,-36 -14,-45 M-14,-30 Q-14,-39 -6,-47 M-5,-31 Q-4,-40 1,-48 M5,-31 Q6,-40 9,-46 M14,-30 Q17,-37 17,-43 M23,-24 Q26,-31 24,-37", p, 1.7),
      shine("M-25,-31 Q-17,-45 0,-45.5", p, 3.8),
    ],
  },
  undercut: {
    top: (p) => [
      ...clipped(p, 0.5),
      ...rim(
        "M-26,-20 C-33,-37 -22,-51 -4,-52.5 C16,-54.5 33,-44 32,-27 C31.6,-20 30,-14 26.6,-9 C26.6,-14 25.6,-18 22,-22 C14,-22.6 2,-25 -8,-33 C-13,-29 -20,-26 -26,-20Z",
        p,
      ),
      strands("M-8,-46 Q14,-42 27,-18 M-10,-39 Q6,-29 21,-24.5 M-14,-44 Q-24,-36 -24,-25 M4,-49 Q27,-44 30,-20", p, 1.7),
      shine("M-4,-48 Q12,-48.5 22,-38", p, 3.8),
    ],
  },
  "french-bob": {
    back: (p) => [
      path("M0,-49.5 C28,-49.5 39,-30 37.5,-8 C37,2 40,9 35,16 C29,20 21,18 17,13 L-17,13 C-21,18 -29,20 -35,16 C-40,9 -37,2 -37.5,-8 C-39,-30 -28,-49.5 0,-49.5Z", p.hair),
      under("M-24,-2 L24,-2 L21,16.4 L17,13 L-17,13 L-21,16.4Z", p),
    ],
    top: (p) => [
      ...rim(
        "M-31,13 C-39,-4 -39,-28 -26.5,-40 C-14,-51 14,-51 26.5,-40 C39,-28 39,-4 31,13 C32,2 30.6,-6 28,-12 L27.6,-17.4 Q14,-14 0,-14 Q-14,-14 -27.6,-17.4 L-28,-12 C-30.6,-6 -32,2 -31,13Z",
        p,
      ),
      strands("M-7,-46 Q-18,-34 -18,-18.4 M-2,-47 Q-7,-32 -6,-17 M2,-47 Q7,-32 6,-17 M7,-46 Q18,-34 18,-18.4 M-13,-44 Q-28,-34 -30,-12 M13,-44 Q28,-34 30,-12", p, 1.3),
      shine("M-25,-33 Q-15,-44 3,-43.5", p, 4),
    ],
  },
  "sleek-long": {
    back: (p) => curtain(p, 46, 36),
    over: (p) => mir(lock(p, 58, 33)),
    top: (p) => [
      ...mir(rim(centrePart(12), p)),
      strands("M0,-48 L0,-38 M-2,-45 Q-22,-38 -30,-8 M-2,-39 Q-12,-26 -24,-18.5 M2,-45 Q22,-38 30,-8 M2,-39 Q12,-26 24,-18.5", p),
      shine("M-29,-27 Q-22,-43 -6,-45", p, 3.8),
    ],
  },
  chignon: {
    back: (p) => [
      skull(p),
      ellipse(-26, 15, 12.6, 11.4, p.hair),
      strands("M-37,14 Q-28,4 -18,8 M-37,19 Q-27,10 -18,13 M-33,24.4 Q-26,18 -19,20", p, 2.2),
      shine("M-37,10 Q-34,5 -28,4.6", p, 2.2),
    ],
    top: (p) => [
      ...rim(sidePart(-1), p),
      strands("M-8,-43 Q12,-40 26,-23 M-9,-38 Q6,-28 22,-20.5 M-12,-41 Q-22,-36 -28,-20 M2,-47 Q24,-44 31,-18", p),
      shine("M-2,-44 Q12,-44 21,-35", p, 3.6),
    ],
  },
  pigtails: {
    back: (p) => [
      skull(p),
      ...mir([
        path("M-31,2 C-41,-7 -52,4 -51,20 C-50.4,30 -47,37 -41,42 C-42,34 -38,29 -36.6,21 C-35.4,14 -34,10 -31,8Z", p.hair),
        path("M-41,42 C-42,34 -38,29 -36.6,21 C-34,30 -36,38 -41,42Z", p.hairDark),
        strands("M-36,3 Q-46,10 -43,32", p, 1.8),
        shine("M-44,4 Q-50,14 -47,26", p, 2.4),
      ]),
    ],
    top: (p) => [
      ...rim(SLICKED, p),
      strands("M0,-47 L0,-31.5 M-3,-46 Q-20,-38 -30,-8 M-3,-40 Q-14,-32 -25,-17 M3,-46 Q20,-38 30,-8 M3,-40 Q14,-32 25,-17", p),
      shine("M-23,-33 Q-15,-43 -4,-44", p, 3),
      ...mir([ellipse(-33, 5, 2.8, 4.4, p.acc)]),
    ],
  },
  curtains: {
    back: (p) => [path("M0,-49 C-27,-49 -38,-31 -36,-8 C-35.6,4 -37,14 -32,21 Q-26,22 -20,17 L20,17 Q26,22 32,21 C37,14 35.6,4 36,-8 C38,-31 27,-49 0,-49Z", p.hair), under("M-24,0 L24,0 L20,17 L-20,17Z", p, 0.5)],
    top: (p) => [
      ...mir(rim("M0,-49 C-28,-50.5 -39,-29 -34,3 C-33.6,8 -33,13 -30.6,17 C-28.6,9 -29,1 -27.4,-6 C-17,-9 -4,-20 0,-36Z", p)),
      strands("M-2,-45 Q-23,-37 -31.6,-2 M-2,-40 Q-13,-20 -27,-8 M2,-45 Q23,-37 31.6,-2 M2,-40 Q13,-20 27,-8", p, 1.7),
      shine("M-28,-30 Q-20,-45 -6,-45", p, 3.4),
    ],
  },
  shag: {
    back: (p) => [
      path("M0,-49.5 C-28,-49.5 -39,-30 -36.5,-9 C-37,4 -38,16 -43,25 C-39,26 -36,25 -34,23 C-34,28 -35,32 -37,36 C-30,36 -26,33 -24,30 L24,30 C26,33 30,36 37,36 C35,32 34,28 34,23 C36,25 39,26 43,25 C38,16 37,4 36.5,-9 C39,-30 28,-49.5 0,-49.5Z", p.hair),
      under("M-24,0 L24,0 L25,31 L-25,31Z", p, 0.5),
      strands("M-33,4 Q-33,16 -37,23 M33,4 Q33,16 37,23", p),
    ],
    top: (p) => [
      ...rim(
        "M-34,15 C-32,10 -32,4 -34,0 C-39,-14 -37,-30 -26,-40 C-14,-51 14,-51 26,-40 C37,-30 39,-14 34,0 C32,4 32,10 34,15 C29,10 27.6,2 28,-4 C26,-8 25,-12 24.6,-17 C22,-14 18,-12.6 14,-12.8 C16,-15.6 16.6,-18.6 16.4,-21 C11,-15.6 5,-13.4 -2,-13.6 C0.6,-16.4 1.6,-19 1.6,-22 C-4,-16 -10,-13.4 -17,-13 C-15,-15.6 -14,-18.4 -14,-21 C-18,-16 -24,-12.6 -27,-7 C-28,2 -29,10 -34,15Z",
        p,
      ),
      strands("M-6,-46 Q-18,-36 -17,-20 M2,-47 Q-5,-34 -3,-20 M10,-46 Q14,-34 11,-20 M-12,-44 Q-28,-34 -31,-8 M14,-44 Q28,-34 31,-8", p, 1.7),
      shine("M-27,-31 Q-17,-44.5 0,-44.5", p, 3.8),
    ],
  },
  locs: {
    back: (p) => [skull(p), ...ropes(both((s) => `M${s * 24},-20 Q${s * 41},0 ${s * 39},33 M${s * 15},0 L${s * 16},36`), p, 6.4, 5)],
    over: (p) => ropes(both((s) => `M${s * 24},-14 Q${s * 35},8 ${s * 32.6},50 M${s * 20},0 Q${s * 27},14 ${s * 25},43`), p, 6.4, 5),
    top: (p) => [
      ...rim(SLICKED, p),
      strands("M0,-47 L0,-31.5 M-2,-46 Q-23,-41 -30,-8 M-2,-43 Q-18,-37 -26.6,-15 M-2,-39 Q-13,-34 -20,-22.6 M2,-46 Q23,-41 30,-8 M2,-43 Q18,-37 26.6,-15 M2,-39 Q13,-34 20,-22.6", p, 1.9),
      shine("M-25,-31 Q-18,-42.5 -6,-44.4", p, 2.8),
    ],
  },
  twists: {
    back: (p) => [skull(p)],
    top: (p) => [
      ...rim(SLICKED, p),
      ...twisted(
        both((s) => `M${s * 30},-7 Q${s * 27},-38 ${s * 6},-44 M${s * 34},-10 Q${s * 35},-42 ${s * 9},-47 M${s * 24},-17 Q${s * 23},-38 ${s * 5},-46 M${s * 15.6},-19.4 Q${s * 15},-37 ${s * 3},-46`) +
          "M7,-20 Q8,-36 2,-47 M-3,-20.6 Q-5,-36 -1,-47",
        p,
        5.8,
        4,
      ),
      shine("M-29,-29 Q-22,-43 -7,-46.6", p, 2.8),
    ],
  },
  "box-braids": {
    back: (p) => curtain(p, 40, 36),
    over: (p) => {
      const ends = [[23, 57], [30, 52], [37, 46]];
      const d = both((s) => ends.map(([x, y], i) => `M${s * (20 + i * 4)},-6 Q${s * (x + 4)},${y / 2} ${s * x},${y}`).join(""));
      return [...twisted(d, p, 5.4, 3.7), stroke(both((s) => ends.map(([x, y]) => `M${s * x},${y - 4}v2`).join("")), p.acc, 6, { "stroke-linecap": "butt" })];
    },
    top: (p) => [
      ...mir(rim(centrePart(9), p)),
      strands("M-2,-46 Q-24,-40 -32,-2 M-2,-43 Q-20,-36 -29,-10 M-2,-39 Q-13,-28 -25,-18 M2,-46 Q24,-40 32,-2 M2,-43 Q20,-36 29,-10 M2,-39 Q13,-28 25,-18", p, 1.9),
      strands("M0,-48 L0,-38", p),
      shine("M-28,-30 Q-21,-42 -7,-45", p, 2.6),
    ],
  },
};

/** Headwear that covers the top of the hair: only the hair at the sides stays visible. */
const COVERS_HAIR = new Set<AvatarConfig["head"]>(["cap", "beanie", "bucket", "bandana"]);
/** Tall fronts lie flat under a beret. */
const TALL = new Set<AvatarConfig["hair"]>(["pompadour", "quiff"]);

export function hairBack(c: AvatarConfig, p: Palette): SvgNode[] {
  const art = ART[c.hair];
  return (((COVERS_HAIR.has(c.head) || c.head === "beret") && art.hat) || art.back)?.(p) ?? [];
}

/** Hair that hangs over the clothes (locks, braids); drawn after the shoulders, before the head. */
export function hairOver(c: AvatarConfig, p: Palette): SvgNode[] {
  return ART[c.hair].over?.(p) ?? [];
}

export function hairFront(c: AvatarConfig, p: Palette): SvgNode[] {
  const spec = HAIRS.find((x) => x.key === c.hair);
  const art = ART[c.hair];
  if (COVERS_HAIR.has(c.head)) {
    // The shadow the hat casts on the forehead, then the hair below it.
    const shade = path("M-28.6,-24 L28.6,-24 L28.4,-12 Q0,-19 -28.4,-12Z", SHADOW, { opacity: 0.18 });
    return [shade, ...(spec?.sides ? sideLocks(p, spec.hidesEars) : [])];
  }
  if (c.head === "beret") return (TALL.has(c.hair) ? ART["slick-back"] : art).top(p);
  return [...art.top(p), ...(art.knot?.(p) ?? [])];
}

/** Hair that stays visible below a cap or beanie: sideburns, or face-framing locks for longer hair. */
const sideLocks = (p: Palette, long: boolean): SvgNode[] =>
  mir([path(long ? "M-34,-24 C-37,-8 -35,3 -31,11 C-29.4,2 -28,-7 -24,-16 L-24,-24Z" : "M-30.6,-24 C-32,-12 -31,-5 -29.4,-1 C-28.4,-6 -27.4,-11 -25.6,-16 L-26,-24Z", p.hair)]);

// ---------------------------------------------------------------------------
// Body

/** Shoulder line with a neckline between (-13.5,30.5) and (13.5,30.5). */
const torso = (neckline: string) => `M-72,82 C-72,57 -60,46 -39,40 C-27,36.6 -16,35.5 -13.5,30.5 ${neckline} C16,35.5 27,36.6 39,40 C60,46 72,57 72,82Z`;
const CREW = "C-10.5,43 10.5,43 13.5,30.5";

/** Set-in sleeve seams, and the right sleeve in shade. */
function sleeves(dark: string, shade = 0.4): SvgNode[] {
  return [
    path("M42,41 C37,50 37,62 40,74 L72,82 C72,58 60,47 42,41Z", dark, { opacity: shade }),
    path(leaf("M-42,41 Q-35,54 -40,74 M42,41 Q35,54 40,74", 1.8), dark, { opacity: 0.85 }),
  ];
}
/** The band of a round neck: tapered into the shoulders, with the back of the collar behind the neck. */
const COLLAR = "M-14.6,31 C-12,46.2 12,46.2 14.6,31 L12.2,30 C9.8,42 -9.8,42 -12.2,30Z";
const collarBack = (color: string): SvgNode => path("M-14.6,31 Q-13,27 0,27 Q13,27 14.6,31 L13,38 L-13,38Z", color);

interface TopArt {
  /** Behind the neck (hood, back of the collar). */
  back?: SvgNode[];
  /** Over the neck, under the garment (shirt under a jacket). */
  inner?: SvgNode[];
  body: SvgNode[];
}

function topArt(c: AvatarConfig, p: Palette): TopArt {
  const t = p.top;
  const td = p.topDark;
  const tl = p.topLight;
  const deep = darken(t, 42);
  switch (c.top) {
    case "stripes":
      return {
        back: [collarBack(deep)],
        body: [
          path(torso(CREW), t),
          stroke("M-41,46.5 Q0,53.5 41,46.5 M-56,54.5 Q0,62.5 56,54.5 M-56,62.5 Q0,70.5 56,62.5", CREAM, 3.6, { "stroke-linecap": "butt" }),
          stroke("M-60,51.5 L-39,47.4 M60,51.5 L39,47.4", CREAM, 3.6, { "stroke-linecap": "butt" }),
          ...sleeves(td, 0.16),
          path(COLLAR, td),
        ],
      };
    case "hoodie":
      return {
        back: [
          path("M-29,43 C-38,28 -34,11 -17,11 L17,11 C34,11 38,28 29,43Z", td),
          path("M-22,41 C-30,28 -26,16 -14,15 L14,15 C26,16 30,28 22,41Z", deep),
        ],
        body: [
          path(torso("C-11,39 -6,43 0,46 C6,43 11,39 13.5,30.5"), t),
          ...sleeves(td),
          stroke("M-31,80 L-22,63 L22,63 L31,80", td, 1.5, { opacity: 0.8 }),
          // The hood's front edges, crossing at the throat.
          path("M12.6,30 C11,38 6,42.4 -1,45.4 L-1.5,52 C10,51 22,47 28.5,39.6 C25,35 18,32 12.6,30Z", tl),
          path("M-12.6,30 C-11,38 -6,42.4 2,45.6 L2.5,52.4 C-10,51 -22,47 -28.5,39.6 C-25,35 -18,32 -12.6,30Z", tl),
          path(leaf("M-28.5,39.6 Q-14,51 2.5,52.4 M28.5,39.6 Q16,50 3,51.6 M-19,35 Q-12,43 -2,47.6 M19,35 Q12,43 4,47", 1.6), td),
          stroke("M-7,49.6 Q-8.4,56 -7.4,62 M7.4,49.4 Q9,55 8,60", CREAM, 1.7),
          stroke("M-7.4,62 L-7.2,65 M8,60 L7.8,63", darken(CREAM, 28), 2.2),
        ],
      };
    case "shirt":
      return {
        back: [collarBack(deep)],
        body: [
          path(torso("L0,46 L13.5,30.5"), t),
          ...sleeves(td),
          stroke("M-3.4,46 L-3.4,82 M3.4,46 L3.4,82", td, 1, { opacity: 0.7 }),
          dots([[0, 52], [0, 62]], 2.7, CREAM),
          rect(13, 54, 15, 16, 2, tl, { stroke: td, "stroke-width": 1 }),
          stroke("M13,58 L28,58", td, 1),
          path("M-12.6,28 C-19,31 -24,34.6 -26,39 L-14.4,51.6 L0,42.4 C-6,39 -10.6,34 -12.6,28Z M12.6,28 C19,31 24,34.6 26,39 L14.4,51.6 L0,42.4 C6,39 10.6,34 12.6,28Z", tl, { stroke: td, "stroke-width": 1.1 }),
          path(leaf("M-23.4,39.4 L-14.4,49 M-14.4,49 L-3,42 M23.4,39.4 L14.4,49 M14.4,49 L3,42", 0.8), td, { opacity: 0.6 }),
        ],
      };
    case "turtleneck":
      return {
        body: [
          path(torso("L13.5,30.5"), t),
          ...sleeves(td),
          path(leaf("M-22,58 Q-15,62 -13,71 M20,54 Q14,59 13,67", 1.8), td, { opacity: 0.7 }),
          path("M-16,38 Q0,50 16,38 L15,32 L-15,32Z", td),
          path("M-12.8,17 L12.8,17 C12.6,24 13.4,31 15.6,37.4 Q0,48.4 -15.6,37.4 C-13.4,31 -12.6,24 -12.8,17Z", tl),
          path(leaf("M-10.4,24 Q-10.6,32 -11.6,39.4 M-5.6,27 Q-5.6,35 -6.2,41.8 M0,28 L0,42.6 M5.6,27 Q5.6,35 6.2,41.8 M10.4,24 Q10.6,32 11.6,39.4", 1.5), td),
          path("M-12.8,20 L12.8,20 L13,28 Q0,37 -13,28Z", td, { opacity: 0.5 }),
        ],
      };
    case "sweater":
      return {
        back: [collarBack(deep)],
        body: [
          path(torso(CREW), t),
          ...sleeves(td),
          // Cable knit: two crossing waves per cable, with a purl line on each side.
          stroke("M-3,47q6,3.6 0,7.2t0,7.2t0,7.2 M3,47q-6,3.6 0,7.2t0,7.2t0,7.2 M-23,43q6,3.6 0,7.2t0,7.2t0,7.2 M-17,43q-6,3.6 0,7.2t0,7.2t0,7.2 M17,43q6,3.6 0,7.2t0,7.2t0,7.2 M23,43q-6,3.6 0,7.2t0,7.2t0,7.2", td, 1.7, { opacity: 0.75 }),
          stroke("M-10,47 L-10,70 M10,47 L10,70 M-29.4,43 L-29.4,66 M29.4,43 L29.4,66", tl, 1.2, { "stroke-dasharray": "2.4 2.6" }),
          path("M-16.6,31.4 C-13.6,49.6 13.6,49.6 16.6,31.4 L11.8,29 C9.4,41.4 -9.4,41.4 -11.8,29Z", tl),
          stroke("M-14.2,31.4 C-11,45.2 11,45.2 14.2,31.4", td, 4.4, { "stroke-dasharray": "1 2.3", "stroke-linecap": "butt" }),
        ],
      };
    case "blazer":
      return {
        back: [collarBack(darken(CREAM, 22))],
        inner: [path(`M-13.5,30.5 ${CREW} L20,42 L0,72 L-20,42Z`, CREAM), path(COLLAR, darken(CREAM, 12))],
        body: [
          path(torso("C-14,42 -8,54 0,66 C8,54 14,42 13.5,30.5"), t),
          ...sleeves(td),
          // Collar and notched lapels; the left side closes over the right.
          path("M14,40 L24,46.4 L31,49 C25,59 14,66 0,74 L-1,65 C7,56 12,48 14,40Z", tl, { stroke: td, "stroke-width": 1 }),
          path("M-14,40 L-24,46.4 L-31,49 C-25,59 -14,66 1,74 L1.6,66 C-7,56 -12,48 -14,40Z", tl, { stroke: td, "stroke-width": 1 }),
          path("M-12.6,29 C-19,31.4 -26,35.6 -29.4,40.6 L-23.6,47 L-13.8,42.4 C-14.4,37.6 -13.8,33 -12.6,29Z M12.6,29 C19,31.4 26,35.6 29.4,40.6 L23.6,47 L13.8,42.4 C14.4,37.6 13.8,33 12.6,29Z", t, { stroke: td, "stroke-width": 1 }),
          path("M25,60 L27,54.6 L29.6,57.6 L32.6,53.6 L34.6,59Z", CREAM),
          stroke("M24.4,60.6 L35.4,59.2", td, 1.5),
        ],
      };
    case "denim": {
      const stitch = lighten(t, 42);
      const pocket = "M-35,55 L-20,55 L-20,61 L-27.5,64.4 L-35,61Z";
      return {
        back: [collarBack(darken(CREAM, 22))],
        inner: [path(`M-13.5,30.5 ${CREW} L18,82 L-18,82Z`, CREAM), path(COLLAR, darken(CREAM, 12))],
        body: [
          path("M-72,82 C-72,57 -60,46 -39,40 C-27,36.6 -16,35.5 -13.5,30.5 C-11,40 -9,60 -9,82Z M72,82 C72,57 60,46 39,40 C27,36.6 16,35.5 13.5,30.5 C11,40 9,60 9,82Z", t),
          ...sleeves(td),
          stroke("M-39.6,50 L-10.4,50 M39.6,50 L10.4,50", td, 1.2),
          stroke("M-39,51.8 L-10.4,51.8 M39,51.8 L10.4,51.8 M-12.6,46 L-11.6,82 M12.6,46 L11.6,82", stitch, 0.9, { "stroke-dasharray": "2 1.7" }),
          ...mir([path(pocket, tl, { stroke: td, "stroke-width": 1.1 }), circle(-27.5, 61, 1.3, GOLD)]),
          path("M-12.6,28 C-20,31 -26,34.6 -29,39.4 L-19,49.4 L-10.6,43.6 C-12.6,38 -13,33 -12.6,28Z M12.6,28 C20,31 26,34.6 29,39.4 L19,49.4 L10.6,43.6 C12.6,38 13,33 12.6,28Z", tl, { stroke: td, "stroke-width": 1.1 }),
          stroke("M-26.4,39.6 L-18.8,47 L-12.4,42.6 M26.4,39.6 L18.8,47 L12.4,42.6", stitch, 0.9, { "stroke-dasharray": "2 1.7" }),
        ],
      };
    }
    case "overalls": {
      const cd = darken(CREAM, 18);
      const stitch = lighten(t, 42);
      return {
        back: [collarBack(darken(CREAM, 28))],
        body: [
          path(torso(CREW), CREAM),
          ...sleeves(cd),
          path(COLLAR, darken(CREAM, 12)),
          path("M-28,37 L-17.4,34.4 L-13.4,52 L-22.6,53Z M28,37 L17.4,34.4 L13.4,52 L22.6,53Z", td),
          path("M-46,82 C-34,72 -27,62 -25,50.4 Q0,53.6 25,50.4 C27,62 34,72 46,82Z", t),
          stroke("M-23,53.2 Q0,56.2 23,53.2 M-23.4,54 C-26,64 -31,71 -39,78 M23.4,54 C26,64 31,71 39,78", stitch, 0.9, { "stroke-dasharray": "2 1.7" }),
          path("M-10,59.6 L10,59.6 L10,82 L-10,82Z", tl, { stroke: td, "stroke-width": 1.1 }),
          stroke("M-10,63 L10,63", td, 1),
          ...mir([rect(-23, 47.4, 9, 7.4, 1.8, "none", { stroke: GOLD, "stroke-width": 1.7 }), circle(-18.6, 54.4, 2.3, GOLD, { stroke: GOLD_DARK, "stroke-width": 0.7 })]),
        ],
      };
    }
    default: // t-shirt: round neckline
      return {
        back: [collarBack(deep)],
        body: [
          path(torso(CREW), t),
          ...sleeves(td),
          path(leaf("M-33,60 Q-25,59 -20,53 M33,60 Q26,60 22,55", 1.8), td, { opacity: 0.55 }),
          path(COLLAR, td),
          stroke("M-12.6,33 C-9.6,42.6 9.6,42.6 12.6,33", tl, 0.9, { opacity: 0.7 }),
        ],
      };
  }
}

export function neck(c: AvatarConfig, p: Palette): SvgNode[] {
  const w = c.body === "m" ? 11 : 8.8;
  return [
    path(`M${-w},10 L${w},10 L${w},27 C${w + 0.4},31.4 ${w + 2},33.6 17,35.4 L17,50 L-17,50 L-17,35.4 C${-w - 2},33.6 ${-w - 0.4},31.4 ${-w},27Z`, p.skin),
    // The jaw's shadow, following the chin.
    path(`M${-w},14 L${w},14 L${w},27.6 Q0,38 ${-w},27.6Z`, p.skinShade, { opacity: 0.85 }),
  ];
}

export function ears(c: AvatarConfig, p: Palette): SvgNode[] {
  // With earrings, the lobes peek out below hair that covers the ears (see earrings).
  if (HAIRS.find((x) => x.key === c.hair)?.hidesEars) return [];
  return mir([
    path("M-26,-5 C-29,-8.6 -34.4,-7.4 -34.6,-1.6 C-34.8,2.4 -33,4 -32.8,6 C-32.6,8.6 -29,9.6 -26,6Z", p.skin),
    path("M-28,-3.4 C-30.4,-5.4 -32.8,-4 -32.6,-1 C-32.4,1.2 -30.6,2 -30.4,4 C-29.8,2.6 -29.6,1 -30.4,-0.2 C-31.2,-1.6 -30,-3 -28,-3.4Z", p.skinLine, { opacity: 0.6 }),
  ]);
}

/** Softer, more tapered for f; a squarer jaw for m. */
const FACES = {
  f: "M-29,-8 C-29,-29 -17,-38 0,-38 C17,-38 29,-29 29,-8 C29,4 25.6,12 19,18.4 C12.6,24.4 6,26 0,26 C-6,26 -12.6,24.4 -19,18.4 C-25.6,12 -29,4 -29,-8Z",
  m: "M-29,-8 C-29,-29 -17,-38 0,-38 C17,-38 29,-29 29,-8 C29,2 28,10 24,16 C19,22.6 10,26.4 0,26.4 C-10,26.4 -19,22.6 -24,16 C-28,10 -29,2 -29,-8Z",
} as const;
/** The side of the face turned away from the light. */
const SHADES = {
  f: "M27,-20 C28.4,-16.4 29,-12.4 29,-8 C29,4 25.6,12 19,18.4 C15.4,21.8 11.6,24 8,25 C16,19.6 23,11 25,-2 C25.8,-8 26.6,-14 27,-20Z",
  m: "M27,-20 C28.4,-16.4 29,-12.4 29,-8 C29,2 28,10 24,16 C20.4,20.8 15,24 9,25.5 C17.6,20 23.2,12 24.8,0 C25.6,-7 26.4,-14 27,-20Z",
} as const;

export function head(c: AvatarConfig, p: Palette): SvgNode[] {
  const nodes = [path(FACES[c.body], p.skin), path(SHADES[c.body], p.skinShade, { opacity: 0.4 })];
  if (c.hair === "none") nodes.push(path(leaf("M-23,-22 Q-17,-34 -3,-34.6", 4), lighten(p.skin, 55), { opacity: 0.6 }));
  return nodes;
}

// ---------------------------------------------------------------------------
// Face

/** Facial hair on the upper lip pushes the mouth down a little, so every mouth stays visible. */
const OPEN_MOUTHS = new Set<AvatarConfig["mouth"]>(["grin", "laugh", "surprised"]);
const mouthDrop = (c: AvatarConfig) => (c.facial === "beard" ? 2 : c.facial === "moustache" ? (OPEN_MOUTHS.has(c.mouth) ? 2 : 3.2) : 0);

export function beard(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "beard") return [];
  // Sideburns, a clean cheek line and moustache, and a gap around a closed mouth.
  const gap = OPEN_MOUTHS.has(c.mouth) ? "" : "M-9.4,14.6 Q-5,12.8 0,13.4 Q5,12.8 9.4,14.6 Q7.4,20.8 0,21 Q-7.4,20.8 -9.4,14.6Z";
  const outer = "M-29.4,-9 C-31.4,6 -30,20 -22,27 C-14,33.6 14,33.6 22,27 C30,20 31.4,6 29.4,-9";
  return [
    path(`${outer} C28,0 26.4,7 20,10 C14,12 9,8 4,8.6 Q0,9.2 -4,8.6 C-9,8 -14,12 -20,10 C-26.4,7 -28,0 -29.4,-9Z${gap}`, p.hairDark, { "fill-rule": "evenodd" }),
    path("M29.4,-9 C31.4,6 30,20 22,27 C14,33.6 -6,33 -14,30.6 C4,30.6 17,26 22,15 C24,10 28,2 29.4,-9Z", p.hairDeep, { opacity: 0.55 }),
    path(leaf("M-26,8 Q-26,16 -21,22 M-20,13 Q-19,20 -14,25 M-9,24 Q-7,28 -3,29.6 M3,24 Q3,28 5,29.6 M11,22 Q12,26 14,27 M-3,10 Q-8,10 -12,13 M3,10 Q8,10 12,13", 1.5), p.hairLine, { opacity: 0.7 }),
  ];
}

export function eyes(c: AvatarConfig, p: Palette): SvgNode[] {
  const { eyeX: X, eyeY: Y } = FACE;
  const f = c.body === "f";
  /** Shapes drawn once per eye; `s` is the side (-1 left, 1 right), so `s * n` points outwards. */
  const each = (draw: (s: number, x: number) => SvgNode[], sides = [-1, 1]) => sides.flatMap((s) => draw(s, s * X));
  const lines = (draw: (s: number, x: number) => string, sides = [-1, 1]) => sides.map((s) => draw(s, s * X)).join("");
  /** Same light on every eye: a main catchlight at the top left and a small one opposite. */
  const lights = (sides = [-1, 1], k = 1): SvgNode[] => [
    dots(sides.map((s) => [round(s * X - 1.2 * k), round(Y - 1.5 * k)]), round(2.6 * k), "#FFF"),
    dots(sides.map((s) => [round(s * X + 1.3 * k), round(Y + 1.7 * k)]), round(1.2 * k), "#FFF", { opacity: 0.75 }),
  ];
  const plain = (sides = [-1, 1]): SvgNode[] => [...sides.map((s) => ellipse(s * X, Y, 3.5, 4.3, INK)), ...lights(sides)];
  const iris = (size: number, y: number): SvgNode[] => [dots([[-X, y], [X, y]], size, IRIS), dots([[-X, y], [X, y]], round(size * 0.55), INK)];
  /** Upper lash line: a crescent that thickens outwards and ends in a small flick. */
  const lash = (s: number, x: number) =>
    `M${x - s * 3.8},${Y - 2.2}C${x - s * 2.4},${Y - 5.6} ${x + s * 2.6},${Y - 6} ${x + s * 4},${Y - 2.6}Q${x + s * 5},${Y - 2.8} ${x + s * 6.2},${Y - 4.2}Q${x + s * 5.6},${Y - 1} ${x + s * 3.6},${Y - 0.8}C${x + s * 2.4},${Y - 4.2} ${x - s * 1.6},${Y - 4.4} ${x - s * 3.8},${Y - 2.2}Z`;
  /** Closed upward curve (smiling eye). */
  const smile = (s: number, x: number) => `M${x - s * 5},${Y + 1.2}Q${x},${Y - 5.8} ${x + s * 5},${Y + 1.2}`;
  const smileLash = (s: number, x: number) => `M${x + s * 4.4},${Y}L${x + s * 7},${Y - 1.4}`;
  switch (c.eyes) {
    case "happy":
      return [stroke(lines(smile), INK, 2.4), ...(f ? [stroke(lines(smileLash), INK, 1.4)] : [])];
    case "wink":
      return [
        ...plain([-1]),
        ...(f ? [path(lash(-1, -X), INK), stroke(smileLash(1, X), INK, 1.4)] : []),
        stroke(smile(1, X), INK, 2.4),
      ];
    case "big":
      return [
        ...[-X, X].map((x) => ellipse(x, Y, 6, 5.8, "#FFF")),
        ...iris(10, Y - 0.4),
        ...lights([-1, 1], 1.25),
        path(
          lines(
            (s, x) =>
              `M${x - s * 6.2},${Y - 0.6}C${x - s * 5.6},${Y - 8.6} ${x + s * 5.6},${Y - 8.6} ${x + s * 6.2},${Y - 1}${f ? `Q${x + s * 7.4},${Y - 1.6} ${x + s * 8},${Y - 3}Q${x + s * 8},${Y + 0.6} ${x + s * 5.8},${Y + 0.8}` : ""}C${x + s * 4.8},${Y - 6.2} ${x - s * 4.6},${Y - 6.4} ${x - s * 6.2},${Y - 0.6}Z`,
          ),
          INK,
        ),
        path(leaf(lines((_s, x) => `M${x - 4.2},${Y + 4.8}Q${x},${Y + 7.8} ${x + 4.2},${Y + 4.8}`), 0.9), p.skinLine, { opacity: 0.7 }),
      ];
    case "almond":
      return [
        ...each((s, x) => [
          path(`M${x - s * 6.4},${Y + 1.4}C${x - s * 3},${Y - 5.4} ${x + s * 3.4},${Y - 5.4} ${x + s * 6.6},${Y - 1.2}C${x + s * 4},${Y + 4.6} ${x - s * 2.6},${Y + 4.8} ${x - s * 6.4},${Y + 1.4}Z`, "#FFF"),
        ]),
        ...iris(7.4, Y - 0.2),
        dots([[-X - 1.1, Y - 1.4], [X - 1.1, Y - 1.4]], 2.2, "#FFF"),
        path(
          lines(
            (s, x) =>
              `M${x - s * 6.8},${Y + 1.8}C${x - s * 3.6},${Y - 6.4} ${x + s * 3},${Y - 6.8} ${x + s * 6.6},${Y - 2.4}L${x + s * (f ? 9.6 : 7.4)},${Y - (f ? 4.2 : 1.6)}Q${x + s * 8.4},${Y - 0.6} ${x + s * 6.4},${Y - 0.4}C${x + s * 3},${Y - 4.4} ${x - s * 2.6},${Y - 4.4} ${x - s * 6.8},${Y + 1.8}Z`,
          ),
          INK,
        ),
      ];
    case "lashes":
      return [
        ...plain(),
        // One soft shape per eye: the lash line with three curved lashes growing out of it.
        path(
          lines(
            (s, x) =>
              `M${x - s * 4},${Y - 2}C${x - s * 3},${Y - 5.8} ${x},${Y - 6.2} ${x + s * 1.8},${Y - 5.4}Q${x + s * 3},${Y - 6.4} ${x + s * 3.2},${Y - 8}Q${x + s * 4.2},${Y - 6.4} ${x + s * 3.4},${Y - 4.4}Q${x + s * 5.4},${Y - 4.8} ${x + s * 6.2},${Y - 6.4}Q${x + s * 6.6},${Y - 4} ${x + s * 4.5},${Y - 2.6}Q${x + s * 6.4},${Y - 2.4} ${x + s * 7.6},${Y - 3.4}Q${x + s * 6.6},${Y - 0.6} ${x + s * 3.8},${Y - 0.6}C${x + s * 2.4},${Y - 4.2} ${x - s * 1.6},${Y - 4.6} ${x - s * 4},${Y - 2}Z`,
          ),
          INK,
        ),
      ];
    case "sleepy":
      // Half-lowered lids that fall towards the outside: relaxed, not cross.
      return [
        ...each((s, x) => [
          ellipse(x, Y + 0.6, 3.8, 4.2, INK),
          path(`M${x - s * 5},${Y - 5}L${x + s * 5},${Y - 5}L${x + s * 5.2},${Y + 0.6}Q${x + s * 0.4},${Y - 2.4} ${x - s * 5},${Y - 0.9}Z`, p.skin),
        ]),
        dots([[-X - 1.1, Y + 0.7], [X - 1.1, Y + 0.7]], 2.2, "#FFF"),
        stroke(lines((s, x) => `M${x - s * 4.6},${Y - 0.6}Q${x + s * 0.6},${Y - 2.8} ${x + s * 5},${Y + 0.8}`), INK, 1.8),
        path(leaf(lines((s, x) => `M${x - s * 4},${Y - 3.4}Q${x + s * 0.6},${Y - 6.4} ${x + s * 5},${Y - 2.6}`), 1.1), p.skinLine, { opacity: 0.8 }),
        ...(f ? [stroke(lines((s, x) => `M${x + s * 5},${Y + 0.8}L${x + s * 7},${Y + 0.9}`), INK, 1.3)] : []),
      ];
    case "closed":
      return [
        stroke(lines((s, x) => `M${x - s * 5},${Y - 0.4}Q${x},${Y + 4.8} ${x + s * 5},${Y - 0.4}`), INK, 2.1),
        stroke(lines((s, x) => (f ? `M${x + s * 1.6},${Y + 2.2}L${x + s * 2.6},${Y + 4.2}M${x + s * 3.8},${Y + 1}L${x + s * 5.6},${Y + 2.6}` : `M${x + s * 4.2},${Y + 0.6}L${x + s * 6},${Y + 1.8}`)), INK, 1.2),
      ];
    default:
      return [...plain(), ...(f ? [path(lines(lash), INK)] : [])];
  }
}

export function brows(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.brows === "none") return [];
  // Slightly heavier for m. Tapered towards the temple, blunt near the nose.
  const k = c.body === "m" ? 1.2 : 1;
  const [inner, peak, outer, thick, peakX] = {
    soft: [-1.5, -4.4, 1, 1.1, 11.6],
    bold: [-1.6, -4.9, 1.2, 2.1, 11.6],
    arched: [-1.2, -7, 1.4, 1.1, 12.8],
    thick: [-1.5, -4.2, 0.8, 3, 11.2],
    thin: [-1.6, -4.8, 0.6, 0.4, 11.6],
  }[c.brows];
  const t = thick * k;
  const y = FACE.browY;
  const side = (s: number) =>
    `M${s * 5.6},${round(y + inner - t / 2)}Q${s * peakX},${round(y + peak - t * 0.35)} ${s * 17},${round(y + outer)}Q${s * peakX},${round(y + peak + t * 1.1)} ${s * 5.6},${round(y + inner + t / 2)}Z`;
  const color = luma(p.hair) > 150 ? darken(p.hair, 38) : darken(p.hair, 22);
  return [path(side(-1) + side(1), color, { stroke: color, "stroke-width": c.brows === "thin" ? 0.7 : 1.3 })];
}

export function nose(c: AvatarConfig, p: Palette): SvgNode[] {
  // A short rounded tip with a soft shadow on the side away from the light.
  const y = FACE.noseTip;
  const w = c.body === "m" ? 3.3 : 2.7;
  return [
    path(`M0.6,${y - 6}Q${w + 0.8},${y - 3.2} ${w},${y - 1.6}Q${w - 1},${y - 0.6} 0.4,${y - 0.6}Q2,${y - 3.2} 0.6,${y - 6}Z`, p.skinShade, { opacity: 0.8 }),
    path(leaf(`M${-w},${y - 2.2}Q0,${y + 0.7} ${w},${y - 2.2}`, 1.5), p.skinLine),
  ];
}

export function freckles(c: AvatarConfig, p: Palette): SvgNode[] {
  if (!c.extras.includes("freckles")) return [];
  const at = [[21.5, 4.6], [17.6, 7.2], [13.6, 5], [23, 8.6]];
  return mir([dots(at, 2.6, mix(p.skinLine, "#A0522D", 0.3), { opacity: 0.75 })]);
}

export function blush(c: AvatarConfig, p: Palette): SvgNode[] {
  if (!c.extras.includes("blush")) return [];
  return [-1, 1].map((s) => ellipse(s * 19, 7.4, 5.4, 3.3, mix(p.skin, "#E2574C", 0.42), { opacity: 0.75 }));
}

/** Small details: a beauty mark and a nose stud. */
export function marks(c: AvatarConfig, p: Palette): SvgNode[] {
  const out: SvgNode[] = [];
  if (c.extras.includes("mole")) out.push(circle(13.6, 12.4, 1.3, warmShade(p.skin, 66)));
  if (c.extras.includes("nose-stud")) out.push(circle(3.6, FACE.noseTip - 1.6, 1.5, "#F6D27A", { stroke: GOLD_DARK, "stroke-width": 0.6 }), circle(3.2, FACE.noseTip - 2.1, 0.5, "#FFF"));
  return out;
}

export function mouth(c: AvatarConfig, p: Palette): SvgNode[] {
  const drop = mouthDrop(c);
  const y = FACE.mouthY + drop;
  const f = c.body === "f";
  const dark = "#45191C";
  const tongue = "#DB6F76";
  /** Closed mouth: the line, a hint of lip colour (f) and a soft crease under the lower lip. */
  const closed = (w: number, dip: number, line = `M${-w},${y}Q0,${y + dip * 2} ${w},${y}`): SvgNode[] => {
    const low = round(y + dip);
    const lips = `M${-w * 0.86},${round(y + dip * 0.3)}Q${-w * 0.4},${round(low - 2.2)} ${-w * 0.16},${round(low - 2)}Q0,${round(low - 1.4)} ${w * 0.16},${round(low - 2)}Q${w * 0.4},${round(low - 2.2)} ${w * 0.86},${round(y + dip * 0.3)}Q0,${round(low + dip + 4.6)} ${-w * 0.86},${round(y + dip * 0.3)}Z`;
    return [
      ...(f ? [path(lips, p.lip, { opacity: 0.85 })] : drop ? [] : [path(leaf(`M-3.4,${low + 3.6}Q0,${low + 5.2} 3.4,${low + 3.6}`, 1.1), p.skinLine, { opacity: 0.6 })]),
      stroke(line, p.mouth, f ? 1.7 : 2.1),
    ];
  };
  /** Open mouth: `d` is the opening; f gets lips around it. */
  const open = (d: string, inside: SvgNode[]): SvgNode[] => [path(d, dark, { stroke: f || drop ? p.lip : p.mouth, "stroke-width": f ? 1.5 : 1.3 }), ...inside];
  switch (c.mouth) {
    case "grin":
      return open(`M-8.8,${y - 0.6}Q0,${y + 1.6} 8.8,${y - 0.6}C7.8,${y + 5.4} 4.4,${y + 7.2} 0,${y + 7.2}C-4.4,${y + 7.2} -7.8,${y + 5.4} -8.8,${y - 0.6}Z`, [
        path(`M-7.8,${y + 0.4}Q0,${y + 2.2} 7.8,${y + 0.4}C6.6,${y + 4.4} 4,${y + 5.6} 0,${y + 5.6}C-4,${y + 5.6} -6.6,${y + 4.4} -7.8,${y + 0.4}Z`, "#FFF"),
      ]);
    case "laugh":
      return open(`M-9.4,${y - 0.6}Q0,${y + 1.4} 9.4,${y - 0.6}C9.2,${y + 6.4} 5.4,${y + 9} 0,${y + 9}C-5.4,${y + 9} -9.2,${y + 6.4} -9.4,${y - 0.6}Z`, [
        path(`M-8.6,${y + 0.2}Q0,${y + 2} 8.6,${y + 0.2}L7.8,${y + 3}Q0,${y + 4.6} -7.8,${y + 3}Z`, "#FFF"),
        path(`M-5.6,${y + 7}Q-3,${y + 5} 0,${y + 5.8}Q3,${y + 5} 5.6,${y + 7}Q3.4,${y + 8.6} 0,${y + 8.6}Q-3.4,${y + 8.6} -5.6,${y + 7}Z`, tongue),
      ]);
    case "surprised":
      return open(`M0,${y - 0.8}C2.4,${y - 0.8} 3.5,${y + 1} 3.5,${y + 3}C3.5,${y + 5.4} 2.2,${y + 6.8} 0,${y + 6.8}C-2.2,${y + 6.8} -3.5,${y + 5.4} -3.5,${y + 3}C-3.5,${y + 1} -2.4,${y - 0.8} 0,${y - 0.8}Z`, [
        path(`M-2.3,${y + 5.2}Q0,${y + 3.2} 2.3,${y + 5.2}Q1.4,${y + 6.2} 0,${y + 6.2}Q-1.4,${y + 6.2} -2.3,${y + 5.2}Z`, tongue),
      ]);
    case "neutral":
      return closed(5.4, 0.5, `M-5.4,${y + 0.6}Q0,${y + 1.4} 5.4,${y + 0.6}`);
    case "soft":
      return closed(5.4, 1.6);
    case "smirk":
      return [...closed(6, 1.2, `M-5.6,${y + 1.8}Q1.6,${y + 3.4} 6.8,${y - 0.4}`), stroke(`M8,${y - 1.4}Q9,${y - 0.2} 8.4,${y + 1.2}`, p.mouth, 1.1, { opacity: 0.6 })];
    default:
      return closed(7.4, 2.7);
  }
}

/** A combed moustache with tapered tips, between the nose and the mouth. */
export function moustache(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "moustache") return [];
  return [
    path("M0,9.8 C-2.6,8 -7,8.4 -10,11 C-11.8,12.6 -13.4,13.2 -15.4,12.6 C-14.4,15.6 -10.4,16 -7,14.4 C-4,13 -1.6,12.8 0,13.6 C1.6,12.8 4,13 7,14.4 C10.4,16 14.4,15.6 15.4,12.6 C13.4,13.2 11.8,12.6 10,11 C7,8.4 2.6,8 0,9.8Z", p.hairDark),
    path(leaf("M-1.4,11 Q-7,9.4 -11.4,13.4 M1.4,11 Q7,9.4 11.4,13.4", 1.3), p.hairLine, { opacity: 0.7 }),
  ];
}

/** Light beard shadow: two flat tones that get denser towards the jaw, and a few short hairs. The mouth stays clear. */
export function stubble(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "stubble") return [];
  const color = mix(darken(p.hair, 20), warmShade(p.skin, 60), 0.35);
  const jaw = "M-28.9,-5 C-28.6,3 -27.6,10.4 -24,16 C-19,22.6 -10,26.4 0,26.4 C10,26.4 19,22.6 24,16 C27.6,10.4 28.6,3 28.9,-5";
  return [
    path(`${jaw} C26.6,3 23,9.6 15,10.4 C9,10.4 5,9.4 0,10 C-5,9.4 -9,10.4 -15,10.4 C-23,9.6 -26.6,3 -28.9,-5ZM-9,13 Q0,11 9,13 C8.6,17.4 5,20 0,20 C-5,20 -8.6,17.4 -9,13Z`, color, { "fill-rule": "evenodd", opacity: 0.24 }),
    path(`${jaw} C26,8 21,16 13,19.4 Q0,25 -13,19.4 C-21,16 -26,8 -28.9,-5Z`, color, { opacity: 0.2 }),
    ...mir([stroke("M-24,8l.5,1.8M-20.4,12.4l.7,1.8M-16.6,16.4l.9,1.6M-22,14.6l.8,1.6M-13,13.4l.4,1.7M-11.6,20l1,1.4M-6,23.6l.8,1", color, 0.8, { opacity: 0.5 })]),
  ];
}

// ---------------------------------------------------------------------------
// Accessories, placed from the FACE grid (head space) and the collar (avatar space).

const FRAME = "#2B2B2B";

/** Temple arms from the hinge to the top of the ear; drawn under the hair. */
export function glassesArms(c: AvatarConfig): SvgNode[] {
  if (c.glasses === "none") return [];
  return [stroke("M-21,-7 L-30.4,-5.4 M21,-7 L30.4,-5.4", FRAME, 2)];
}

export function glasses(c: AvatarConfig): SvgNode[] {
  const lens = { "fill-opacity": 0.12, stroke: FRAME };
  /** A small reflection at the top left of each lens, clear of the pupil. */
  const glint = (y: number) => path(leaf([-1, 1].map((s) => `M${s * 12 - 6.2},${y + 6}Q${s * 12 - 6},${y + 0.8} ${s * 12 - 0.6},${y}`).join(""), 1.7), "#FFF", { opacity: 0.8 });
  const hinge = (x: number, y: number) => stroke(`M${-x},${y}l-1.4,.2M${x},${y}l1.4,.2`, GOLD, 1.1);
  switch (c.glasses) {
    case "round":
      return [
        ...[-1, 1].map((s) => circle(s * 11.8, -3.4, 8.9, "#FFF", { ...lens, "stroke-width": 1.9 })),
        glint(-10),
        stroke("M-3.2,-5 Q0,-7.6 3.2,-5", FRAME, 2.1),
        hinge(20.4, -6.6),
      ];
    case "square":
      return [
        ...mir([path("M4.4,-11.2 L19,-11.6 Q21.8,-11.6 21.6,-9 L20.6,0.6 Q20.2,4 17,4 L7,4 Q4,4 3.4,1 L2.4,-8.6 Q2.2,-11.2 4.4,-11.2Z", "#FFF", { ...lens, "stroke-width": 2 })]),
        stroke("M-19,-11.5 L-4.6,-11.1 M4.6,-11.1 L19,-11.5", FRAME, 3),
        glint(-8.6),
        stroke("M-2.6,-6.6 Q0,-8.4 2.6,-6.6", FRAME, 2.3),
        hinge(21.2, -8),
      ];
    case "cat-eye":
      return [
        ...mir([
          path("M3.4,-8 Q5,-10.4 10,-10.6 Q18,-11 24.4,-13.4 Q23.6,3.8 12,4 Q3.4,4 3.4,-8Z", "#FFF", { ...lens, "stroke-width": 1.8 }),
          // Heavier upper rim that sweeps up at the corners.
          path("M3,-7.6 Q5,-11.6 10,-11.8 Q18,-12.2 25.6,-15 Q25,-10 22.6,-7.4 Q18,-9.6 10,-9.2 Q5,-9.2 3,-7.6Z", FRAME),
        ]),
        glint(-7.6),
        stroke("M-3.2,-6 Q0,-8.2 3.2,-6", FRAME, 2),
        dots([[-22.6, -11.2], [22.6, -11.2]], 1.3, GOLD_LIGHT),
      ];
    case "shades":
      return [
        ...mir([path("M2.8,-10.2 Q12,-12.6 21.6,-10.8 Q22.6,0.6 16.4,4 Q8,6.4 4,0 Q2.6,-4 2.8,-10.2Z", "#33302F", { "fill-opacity": 0.93, stroke: "#1C1A1A", "stroke-width": 1.7 })]),
        path([-1, 1].map((s) => `M${s * 12 - 5},-9.6l5,-.5l-7,9.6q-1.6,-2 -1.4,-5.4ZM${s * 12 + 2.4},-10.2l2,0l-8.6,12l-1.4,-1Z`).join(""), "#FFF", { opacity: 0.2 }),
        stroke("M-3,-9.4 L3,-9.4 M-3,-6 Q0,-7.6 3,-6", "#1C1A1A", 1.7),
        hinge(21.4, -8),
      ];
    default:
      return [];
  }
}

/** Hang from the ear lobes. When hair covers the ears, the lobe peeks out below it. */
export function earrings(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.earrings === "none") return [];
  const { lobeX: x, lobeY: y } = FACE;
  const hidden = HAIRS.find((h) => h.key === c.hair)?.hidesEars;
  const lobe = hidden ? [path(`M${-x + 4},${y - 5}C${-x},${y - 5.6} ${-x - 2.8},${y - 3} ${-x - 2.4},${y}C${-x - 2},${y + 2.8} ${-x + 1.6},${y + 3.2} ${-x + 4},${y}Z`, p.skin)] : [];
  const stud = (r: number) => [circle(-x, y, r, GOLD, { stroke: GOLD_DARK, "stroke-width": 0.6 }), circle(-x - 0.5, y - 0.6, r * 0.36, "#FFF")];
  switch (c.earrings) {
    case "hoops":
      return mir([
        ...lobe,
        // The ring hangs from the lobe; a small bead closes it.
        circle(-x, y + 5, 5, "none", { stroke: GOLD_DARK, "stroke-width": 2.4 }),
        circle(-x, y + 5, 5, "none", { stroke: GOLD, "stroke-width": 1.6 }),
        path(leaf(`M${-x - 4.6},${y + 3.4}Q${-x - 5.8},${y + 6.6} ${-x - 3},${y + 9}`, 1.1), GOLD_LIGHT),
        circle(-x, y, 1.3, GOLD_LIGHT, { stroke: GOLD_DARK, "stroke-width": 0.5 }),
      ]);
    case "studs":
      return mir([...lobe, ...stud(2.1)]);
    default:
      return mir([
        ...lobe,
        stroke(`M${-x},${y}l0,4.4`, GOLD_DARK, 1),
        path(`M${-x},${y + 3.6}C${-x - 1.2},${y + 6.4} ${-x - 3.3},${y + 8} ${-x - 3.3},${y + 10.4}A3.3,3.3 0 0 0 ${-x + 3.3},${y + 10.4}C${-x + 3.3},${y + 8} ${-x + 1.2},${y + 6.4} ${-x},${y + 3.6}Z`, p.acc, { stroke: GOLD, "stroke-width": 0.9 }),
        ellipse(-x - 1.1, y + 10, 0.8, 1.3, "#FFF", { opacity: 0.75 }),
        ...stud(1.5),
      ]);
  }
}

/** How far a hairstyle's volume pushes headwear up (px, head space). */
const LIFT: Partial<Record<AvatarConfig["hair"], number>> = {
  none: -1,
  buzz: -1,
  afro: 3,
  "curly-short": 1,
  "long-curly": 1,
  twists: 1,
  wavy: 1,
  mullet: 1,
};
/** Top of the hair (head space) where it differs from the usual -49: the headphone band rests on it. */
const CROWN: Partial<Record<AvatarConfig["hair"], number>> = {
  none: -39,
  buzz: -41.5,
  pompadour: -58,
  quiff: -59,
  afro: -56.5,
  undercut: -54,
  "textured-crop": -52,
  mullet: -52,
  wavy: -52.6,
  crop: -46.8,
  fade: -48.6,
};

export function headwear(c: AvatarConfig, p: Palette): SvgNode[] {
  const lift = LIFT[c.hair] ?? 0;
  const up = (nodes: SvgNode[]): SvgNode[] => (lift ? [group(`translate(0,${-lift})`, nodes)] : nodes);
  const { acc, accDark, accLight } = p;
  const pom = lighten(acc, 18);
  const seam = (d: string, w = 1.6) => path(leaf(d, w), accDark);
  const shade = (d: string) => path(d, accDark, { opacity: 0.55 });
  const glow = (d: string, w = 4) => path(leaf(d, w), accLight, { opacity: 0.55 });
  switch (c.head) {
    case "beret":
      // Soft felt that slouches to the right, a narrow band, folds gathering at the stalk.
      return up([
        path("M-30.6,-22.6 C-17,-31.6 14,-33.4 29,-26.6 L29.4,-22.4 C14,-28.6 -17,-26.8 -30,-18Z", SHADOW, { opacity: 0.14 }),
        stroke("M-3,-55 Q-4,-59 -1.4,-61", accDark, 2.4),
        path("M-30.4,-24 C-41,-31 -37,-47 -21,-53.4 C-3,-60 28,-58 39,-45 C46,-36 41,-25.6 28.6,-26.6 C14,-34 -16,-32.6 -30.4,-24Z", acc),
        shade("M39,-45 C46,-36 41,-25.6 28.6,-26.6 C14,-34 -16,-32.6 -30.4,-24 C-33,-25.8 -34.8,-28.2 -35.6,-31 C-18,-39 8,-38.6 22,-33.6 C32,-31 38.6,-36 39,-45Z"),
        path("M-31,-24.6 C-16,-33.4 14,-34.8 29,-27.4 L28.6,-23.4 C14,-30 -16,-28.4 -30,-20Z", accDark),
        seam("M-3,-55 Q-20,-50 -27,-38 M-3,-55 Q8,-49 11,-38 M-3,-55 Q20,-54 31,-42"),
        glow("M-31,-36 Q-28,-48 -14,-51.6", 4.4),
      ]);
    case "cap":
      return up([
        path("M-31.4,-21 C-35,-44 -20,-55 0,-55 C20,-55 35,-44 31.4,-21 Q0,-32 -31.4,-21Z", acc),
        shade("M31.4,-21 C35,-44 20,-55 0,-55 C19,-50 26,-38 24,-25Z"),
        // Front panel seams meet at the button.
        seam("M0,-55 L0,-27 M0,-55 Q-19,-50 -21,-24.6 M0,-55 Q19,-50 21,-24.6"),
        dots([[-11, -44], [11, -44]], 1.8, accDark),
        ellipse(0, -55, 3.4, 1.8, accDark),
        glow("M-28,-34 Q-26,-46 -14,-50.6"),
        // Curved brim: the underside shows at the front edge.
        path("M-33,-24.4 Q0,-36.4 33,-24.4 C39,-19 38.6,-12.6 34.6,-11.4 Q0,-24.6 -34.6,-11.4 C-38.6,-12.6 -39,-19 -33,-24.4Z", accDark),
        path("M-33,-24.4 Q0,-36.4 33,-24.4 C37,-21 38,-17 36.6,-14.4 Q0,-28.4 -36.6,-14.4 C-38,-17 -37,-21 -33,-24.4Z", acc),
        stroke("M-32,-20.6 Q0,-33 32,-20.6", accDark, 0.9, { "stroke-dasharray": "2.2 1.8" }),
      ]);
    case "beanie":
      return up([
        // Pompom: a ring of tufts.
        circle(0, -54.4, 5, pom),
        stroke("M-4.6,-54.4a4.6,4.6 0 1 1 9.2,0a4.6,4.6 0 1 1 -9.2,0", pom, 3.2, { "stroke-dasharray": "0 3.61" }),
        path(leaf("M-4,-53 Q-2,-56 0.6,-55 M0,-57.6 Q2.6,-57 4,-54.6", 1.4), acc),
        path("M-31,-26 C-34,-42 -21,-51.4 0,-51.4 C21,-51.4 34,-42 31,-26Z", acc),
        shade("M31,-26 C34,-42 21,-51.4 0,-51.4 C18,-47 25,-38 23.4,-26Z"),
        seam("M0,-50.6 L0,-30 M-5,-51 Q-12,-43 -11.6,-29 M5,-51 Q12,-43 11.6,-29 M-11,-49.6 Q-23,-41 -22.4,-28 M11,-49.6 Q23,-41 22.4,-28", 1.8),
        glow("M-28.6,-32 Q-27,-42 -17,-46.8"),
        // The fold, ribbed, wrapping around the head.
        path("M-33.6,-29.6 Q0,-40 33.6,-29.6 Q35.6,-28.6 35.4,-26 L34.4,-19 Q34,-16.6 31.4,-17.4 Q0,-26.6 -31.4,-17.4 Q-34,-16.6 -34.4,-19 L-35.4,-26 Q-35.6,-28.6 -33.6,-29.6Z", acc),
        path("M-34.4,-19 Q-34,-16.6 -31.4,-17.4 Q0,-26.6 31.4,-17.4 Q34,-16.6 34.4,-19 L34.8,-21.8 Q0,-31.4 -34.8,-21.8Z", accDark, { opacity: 0.6 }),
        stroke("M-33.4,-23.6 Q0,-33.4 33.4,-23.6", accDark, 9.6, { "stroke-dasharray": "1.2 3.9", "stroke-linecap": "butt", opacity: 0.75 }),
        path(leaf("M-34,-30 Q0,-40.6 34,-30", 1.4), accDark),
      ]);
    case "bucket":
      return up([
        path("M-29,-27 C-30,-40 -28,-52 -20,-54.6 Q0,-59 20,-54.6 C28,-52 30,-40 29,-27Z", acc),
        shade("M29,-27 C30,-40 28,-52 20,-54.6 L13,-55.4 C20,-51 22,-40 21.4,-27Z"),
        path(leaf("M-24.6,-51 Q0,-45.6 24.6,-51", 1.3), accDark),
        glow("M-25,-34 Q-25.6,-45 -20,-49"),
        // Brim: slopes down all around, dipping at the sides; the eyes stay clear.
        path("M-29.6,-31.4 Q0,-38 29.6,-31.4 C35,-27 40,-20 42.6,-13.6 C43,-11.4 41.6,-10.6 39.6,-11.4 Q0,-26.6 -39.6,-11.4 C-41.6,-10.6 -43,-11.4 -42.6,-13.6 C-40,-20 -35,-27 -29.6,-31.4Z", accDark),
        path("M-29.6,-31.4 Q0,-38 29.6,-31.4 C35,-27 40,-20 42.6,-13.6 Q0,-29 -42.6,-13.6 C-40,-20 -35,-27 -29.6,-31.4Z", acc),
        path(leaf("M-30,-31 Q0,-37.6 30,-31", 1.8), accDark),
        stroke("M-34.6,-24 Q0,-34 34.6,-24 M-38,-19 Q0,-31.4 38,-19", accDark, 0.9, { "stroke-dasharray": "2.4 1.8", opacity: 0.8 }),
      ]);
    case "bandana": {
      const pattern = [[-20, -40], [-9, -46], [4, -47.6], [16, -43.6], [-14, -33.4], [-1, -37.4], [11, -35], [24, -34]];
      return up([
        // Tails behind the knot at the left temple.
        path("M-31,-17 C-38,-14 -43,-8 -45,0 L-39.6,-2.4 L-37.4,3 C-36,-6 -33,-11 -29,-15Z", accDark),
        path("M-31,-19 C-39,-22 -46,-20 -51,-15 L-45.4,-13.6 L-46,-8 C-41,-12 -36,-14 -30,-15Z", acc),
        path("M-31.4,-18 C-36,-42 -20,-52.4 0,-52.4 C20,-52.4 36,-42 31.4,-18 Q0,-30 -31.4,-18Z", acc),
        shade("M31.4,-18 C36,-42 20,-52.4 0,-52.4 C19,-47.6 27,-36 24.4,-20.4Z"),
        dots(pattern, 3.2, CREAM, { opacity: 0.9 }),
        // Folded front edge.
        path("M-31.8,-21.4 Q0,-33.6 31.8,-21.4 L31,-14.6 Q0,-26.4 -31,-14.6Z", accDark),
        path(leaf("M-30,-19.6 Q-4,-30 20,-26 M-30,-17.4 Q-8,-25.6 10,-25.4", 1.4), acc),
        glow("M-27,-34 Q-23,-45 -10,-48.6", 3),
        // Knot.
        path("M-35.6,-20.4 C-33,-23 -28.6,-22 -28,-18.6 C-27.4,-15 -30,-12.6 -33,-13.4 C-36.4,-14.4 -37.4,-18 -35.6,-20.4Z", acc, { stroke: accDark, "stroke-width": 1.1 }),
      ]);
    }
    case "headband":
      return [
        // Wide over the crown, narrow behind the ears, with a twist in the middle.
        path("M-31.4,-8 C-34,-31 -20,-44.4 0,-44.4 C20,-44.4 34,-31 31.4,-8 C29.6,-9 29,-12 28.4,-14 C26,-28 14,-34.6 0,-34.6 C-14,-34.6 -26,-28 -28.4,-14 C-29,-12 -29.6,-9 -31.4,-8Z", acc),
        shade("M31.4,-8 C34,-31 20,-44.4 0,-44.4 C18,-40.6 28.6,-28 28.4,-14Z"),
        path("M-5,-45.6 C-1,-43.6 1,-43.6 5,-45.6 C6.6,-41 6.6,-38 5,-33.4 C1,-35.4 -1,-35.4 -5,-33.4 C-6.6,-38 -6.6,-41 -5,-45.6Z", acc, { stroke: accDark, "stroke-width": 1.1 }),
        path(leaf("M-6,-41.4 Q-18,-40 -25,-28 M6,-41.4 Q18,-40 25,-28 M-6,-37.6 Q-14,-37 -20,-31 M6,-37.6 Q14,-37 20,-31 M-3,-43 Q1,-39 3,-35", 1.4), accDark),
      ];
    case "headphones": {
      const top = CROWN[c.hair] ?? -49;
      const band = `M-33.4,-7 C-38,${round(top * 0.66)} -23,${top - 1.4} 0,${top - 1.4} C23,${top - 1.4} 38,${round(top * 0.66)} 33.4,-7`;
      return [
        stroke(band, "#33353A", 4.6),
        path(leaf(`M-31,${round(top * 0.6)} Q-22,${round(top + 1)} -4,${round(top - 1.8)}`, 1.6), "#8A8D94"),
        // Seen from the front: a soft cushion against the ear and a shell outside.
        ...mir([
          path("M-33,-10 C-42,-10.6 -43.4,-6 -43.4,1 C-43.4,8 -42,12.6 -33,12Z", acc),
          path("M-43.4,1 C-43.4,8 -42,12.6 -33,12 L-33,8 C-39,8.6 -42,6 -43.4,1Z", accDark),
          path(leaf("M-40.6,4 Q-41.4,-6 -36,-8", 1.8), accLight, { opacity: 0.8 }),
          rect(-34.6, -11.6, 7, 25, 3.5, "#33353A"),
        ]),
      ];
    }
    default:
      return [];
  }
}

/** The part of a scarf that goes around the back of the neck. */
const neckwearBack = (c: AvatarConfig, p: Palette): SvgNode[] => (c.neck === "scarf" ? [path("M-20,21.6 Q0,13 20,21.6 L16,36 L-16,36Z", p.accDark)] : []);

export function neckwear(c: AvatarConfig, p: Palette): SvgNode[] {
  const { acc, accDark, accLight } = p;
  switch (c.neck) {
    case "scarf":
      return [
        // Tail with a stripe and fringe, then the wrap, then the loop that holds the tail.
        stroke("M9.6,66 L9,70.6 M13.4,66 L13.2,70.6 M17.2,65.6 L17.6,70 M21,65 L22,69.4", accDark, 1.7),
        path("M6,46 L20,44 C21,52 22,58 23.4,65 L8,67 C8,59 7.4,52 6,46Z", acc, { stroke: accDark, "stroke-width": 1 }),
        path("M7.6,57 L21.8,55 L22.6,59.4 L8,61.4Z", accDark),
        path("M-19,21 C-29,26 -31,38 -23,44.6 C-10,53.6 12,53.4 24,44.4 C31,38 29,26 19,21 L14,28 C6,35 -6,35 -14,28Z", acc),
        path("M-26.8,33 C-29,38 -27.4,41.6 -23,44.6 C-10,53.6 12,53.4 24,44.4 C28,41 29,36 27.4,31.6 C22,44 -14,50 -26.8,33Z", accDark, { opacity: 0.6 }),
        path(leaf("M-22,26 Q-10,43 16,37 M-26,32 Q-10,50 14,45.6 M22,26 Q20,33 13,37.6", 1.7), accDark),
        path(leaf("M-24,29 Q-20,37 -10,40.6", 2.4), accLight, { opacity: 0.7 }),
        path("M4.4,38 C9,35.4 18,34.4 22,36.6 C24.6,40 24,45 21.4,48 C16,50.4 9,50.6 5.6,48.4 C3,45 3,41 4.4,38Z", acc, { stroke: accDark, "stroke-width": 1.2 }),
        path(leaf("M7,40.6 Q8,45 7,48 M12,38.4 Q14,43 12.6,48.6 M18,37.8 Q20,42 18.6,47.4", 1.4), accDark),
      ];
    case "bowtie":
      return [
        path("M-2,41 C-6,36.6 -10,35 -13.4,35.4 Q-15.4,41.4 -13.4,47.4 C-10,47.8 -6,46 -2,42.4Z M2,41 C6,36.6 10,35 13.4,35.4 Q15.4,41.4 13.4,47.4 C10,47.8 6,46 2,42.4Z", acc, { stroke: accDark, "stroke-width": 1.1 }),
        path(leaf("M-3,41.4 L-10.6,39 M-3,42 L-10.6,44.6 M3,41.4 L10.6,39 M3,42 L10.6,44.6", 1.5), accDark),
        path(leaf("M-12.4,37 Q-9,36.8 -6,38.8", 1.4), accLight, { opacity: 0.8 }),
        rect(-3.2, 38, 6.4, 7, 2.2, acc, { stroke: accDark, "stroke-width": 1.1 }),
        path(leaf("M-0.8,39.4 L-0.8,43.6", 1), accDark),
      ];
    case "necklace":
      return [
        stroke("M-14,31.6 C-12,43 -5,48.4 0,49.6 C5,48.4 12,43 14,31.6", GOLD_DARK, 1.9),
        stroke("M-14,31.6 C-12,43 -5,48.4 0,49.6 C5,48.4 12,43 14,31.6", "#F0C35C", 1.2),
        path("M0,49 C-1.6,51.6 -3.6,53 -3.6,55.4 A3.6,3.6 0 0 0 3.6,55.4 C3.6,53 1.6,51.6 0,49Z", acc, { stroke: "#F0C35C", "stroke-width": 1.2 }),
        circle(-1.2, 55, 0.9, "#FFF", { opacity: 0.85 }),
      ];
    case "pearls": {
      // Round dashes along the curve: shadow, pearls and their highlights.
      const row = "M-14,31.8 C-10.6,47 10.6,47 14,31.8";
      const beads = { "stroke-dasharray": "0 4.05" };
      return [
        stroke(row, "#B9AD98", 4.7, { ...beads, transform: "translate(.3,.5)" }),
        stroke(row, "#F8F3E9", 4, beads),
        stroke(row, "#FFF", 1.3, { ...beads, transform: "translate(-.7,-.8)" }),
      ];
    }
    default:
      return [];
  }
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
    ...onBody(c, [...(top.back ?? []), ...neckwearBack(c, p)]),
    ...neck(c, p),
    ...onBody(c, [...(top.inner ?? []), ...top.body, ...neckwear(c, p)]),
    ...onHead([
      ...hairOver(c, p),
      ...ears(c, p),
      ...head(c, p),
      ...blush(c, p),
      ...stubble(c, p),
      ...nose(c, p),
      ...freckles(c, p),
      ...marks(c, p),
      ...eyes(c, p),
      ...glassesArms(c),
      ...beard(c, p),
      ...hairFront(c, p),
      ...brows(c, p),
      ...mouth(c, p),
      ...moustache(c, p),
      ...glasses(c),
      ...earrings(c, p),
      ...headwear(c, p),
    ]),
  ];
}
