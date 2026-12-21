/**
 * Avatar drawing: one small function per part, each returning framework-neutral
 * nodes. `avatar-render.ts` turns the same tree into a string (server) or
 * Preact vnodes (client), so both outputs are identical.
 * Flat "sticker" style: no gradients, outlines only where noted.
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
const stroke = (d: string, color: string, width: number, extra: Attrs = {}) =>
  el("path", { d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round", ...extra });
const circle = (cx: number, cy: number, r: number, fill: string, extra: Attrs = {}) => el("circle", { cx, cy, r, fill, ...extra });
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra: Attrs = {}) =>
  el("ellipse", { cx, cy, rx, ry, fill, ...extra });
const rect = (x: number, y: number, width: number, height: number, rx: number, fill: string, extra: Attrs = {}) =>
  el("rect", { x, y, width, height, rx, fill, ...extra });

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
const CREAM = "#F5F1EA";
const GOLD = "#D9A441";
const BLUSH = "#E9A38F";

export interface Palette {
  skin: string;
  mouth: string;
  hair: string;
  hairDark: string;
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
    mouth: darken(skin, 45),
    hair,
    hairDark: darken(hair, 15),
    top,
    topDark: darken(top, 22),
    acc,
    accDark: darken(acc, 22),
    bg: BACKGROUNDS[c.bg].hex,
  };
}

// ---------------------------------------------------------------------------
// Helpers for curls

/** Circles placed along an arc around (cx, cy); angles in degrees, 0 = right, -90 = up. */
function ring(cx: number, cy: number, radius: number, from: number, to: number, n: number, r: number, fill: string): SvgNode[] {
  const out: SvgNode[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((from + ((to - from) * i) / (n - 1)) * Math.PI) / 180;
    out.push(circle(round(cx + radius * Math.cos(a)), round(cy + radius * Math.sin(a)), r, fill));
  }
  return out;
}
const round = (v: number) => Math.round(v * 10) / 10;
const mirror = (x: number) => -x;

// ---------------------------------------------------------------------------
// Hair

export function hairBack(c: AvatarConfig, p: Palette): SvgNode[] {
  const h = p.hair;
  const skull = path("M-33,-8 Q-37,-46 0,-46 Q37,-46 33,-8Z", h);
  switch (c.hair) {
    case "bob":
      return [path("M-36,-10 Q-38,-48 0,-46 Q38,-48 36,-10 L36,20 Q30,24 24,20 L24,-4 L-24,-4 L-24,20 Q-30,24 -36,20Z", h)];
    case "lob-bangs":
      return [
        path("M-37,-10 Q-40,-48 0,-47 Q40,-48 37,-10 L41,28 Q31,34 22,26 L22,0 L-22,0 L-22,26 Q-31,34 -41,28Z", h),
        path("M22,4 L22,26 Q31,34 41,28 L40,22 Q32,24 27,18Z", p.hairDark),
      ];
    case "long":
      return [path("M-36,-8 Q-40,-50 0,-48 Q40,-50 36,-8 L40,52 Q20,58 22,30 L22,0 L-22,0 L-22,30 Q-20,58 -40,52Z", h)];
    case "curtain-bangs":
      return [
        path("M-36,-8 Q-40,-50 0,-48 Q40,-50 36,-8 L39,40 Q30,48 20,40 L20,0 L-20,0 L-20,40 Q-30,48 -39,40Z", h),
        path("M22,8 L20,40 Q30,48 39,40 L38,32 Q30,34 26,24Z", p.hairDark),
      ];
    case "wavy-long":
      return [
        path(
          "M-36,-10 Q-40,-50 0,-48 Q40,-50 36,-10 Q43,2 36,15 Q30,27 39,39 Q45,51 35,55 L22,51 L22,6 L-22,6 L-22,51 L-35,55 Q-45,51 -39,39 Q-30,27 -36,15 Q-43,2 -36,-10Z",
          h,
        ),
        path("M36,15 Q30,27 39,39 Q45,51 35,55 L30,53 Q38,44 31,34 Q27,26 32,16Z", p.hairDark),
      ];
    case "half-up":
      return [path("M-35,-10 Q-39,-48 0,-47 Q39,-48 35,-10 L37,34 Q29,40 22,32 L22,2 L-22,2 L-22,32 Q-29,40 -37,34Z", h)];
    case "long-curly":
      return [
        path("M-34,-12 Q-40,-50 0,-48 Q40,-50 34,-12 L36,38 L-36,38Z", h),
        ...[-30, -16, -2, 12, 26, 38].flatMap((y) => [circle(-35, y, 10, h), circle(35, y, 10, h)]),
        ...ring(0, -10, 34, 195, 345, 8, 10, h),
      ];
    case "curly-short":
      return ring(0, -10, 30, 195, 345, 9, 10, h);
    case "afro":
      return [circle(0, -22, 32, h), ...ring(0, -22, 34, 150, 390, 12, 12, h)];
    case "ponytail":
      return [skull, path("M22,-36 Q52,-36 47,-4 Q46,18 38,30 Q31,14 35,-2 Q36,-16 20,-24Z", h)];
    case "high-ponytail":
      return [
        skull,
        path("M-5,-46 Q-10,-74 -36,-62 Q-54,-50 -47,-22 Q-45,-6 -37,8 Q-37,-8 -34,-22 Q-30,-38 -9,-40Z", h),
        path("M-47,-22 Q-45,-6 -37,8 Q-37,-8 -39,-20Z", p.hairDark),
      ];
    case "mullet":
      return [
        path("M-31,-8 Q-38,16 -28,34 Q-12,44 0,37 Q12,44 28,34 Q38,16 31,-8Z", h),
        path("M-18,30 Q-9,38 0,36 Q9,38 18,30 Q9,32 0,30 Q-9,32 -18,30Z", p.hairDark),
      ];
    case "shoulder":
      return [
        path("M-35,-10 Q-40,-48 0,-47 Q40,-48 35,-10 L38,32 Q30,40 21,31 L21,6 L-21,6 L-21,31 Q-30,40 -38,32Z", h),
        path("M23,10 L21,31 Q30,40 38,32 L37,26 Q30,28 26,20Z", p.hairDark),
      ];
    case "side-swept":
    case "pixie":
    case "braids":
    case "space-buns":
      return [skull];
    default:
      return [];
  }
}

/** Hair that hangs over the clothes (braids); drawn after the shoulders, before the head. */
export function hairOver(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.hair !== "braids") return [];
  return [1, -1].flatMap((s) => {
    const out: SvgNode[] = [];
    for (let i = 0; i < 6; i++) {
      const y = 4 + i * 9;
      const x = s * (35 + (i % 2 ? 1.5 : -1.5));
      out.push(ellipse(x, y, 6.5, 6, p.hair));
      out.push(stroke(`M${x - 4},${y - 2.5} L${x + 4},${y + 2.5}`, p.hairDark, 1.3));
    }
    out.push(ellipse(s * 35, 58, 4.5, 4, p.accDark));
    return out;
  });
}

export function hairFront(c: AvatarConfig, p: Palette): SvgNode[] {
  const h = p.hair;
  const spec = HAIRS.find((x) => x.key === c.hair);
  if (c.head === "cap" || c.head === "beanie") return spec?.sides ? sideLocks(h) : [];
  const knots = spec?.knot && c.head !== "beret" ? hairKnots(c, p) : [];
  return [...knots, ...hairTop(c, p)];
}

/** Buns and knots on top of the head (hidden under a beret, cap or beanie). */
function hairKnots(c: AvatarConfig, p: Palette): SvgNode[] {
  const h = p.hair;
  switch (c.hair) {
    case "man-bun":
      return [circle(0, -51, 9, h), stroke("M-5,-53 Q0,-47 5,-53", p.hairDark, 1.6)];
    case "space-buns":
      return [-1, 1].flatMap((s) => [
        circle(22 * s, -46, 10, h),
        stroke(`M${22 * s - 5},-48 Q${22 * s},-42 ${22 * s + 5},-48`, p.hairDark, 1.6),
      ]);
    case "half-up":
      return [circle(0, -49, 7.5, h), stroke("M-4,-50 Q0,-45 4,-50", p.hairDark, 1.4)];
    default:
      return [circle(0, -52, 11, h)];
  }
}

/** Temple locks that stay visible below a cap or beanie. */
function sideLocks(fill: string): SvgNode[] {
  return [1, -1].map((s) => path(`M${29 * s},-21 L${30.6 * s},-3 L${27.6 * s},-5 Q${27.4 * s},-14 ${28 * s},-21Z`, fill));
}

/** A shape and its mirror image around x = 0 (the path is written for the left side). */
function pair(d: string, fill: string): SvgNode[] {
  return [path(d, fill), path(d, fill, { transform: "scale(-1,1)" })];
}

/** Slicked-back crown with a hairline: for styles whose interest is elsewhere. */
const SLICKED = "M-31,-12 Q-31,-44 0,-42 Q31,-44 31,-12 Q22,-28 0,-28 Q-18,-32 -31,-12Z";

function hairTop(c: AvatarConfig, p: Palette): SvgNode[] {
  const h = p.hair;
  const d = p.hairDark;
  switch (c.hair) {
    case "short":
      return [
        path("M-31,-12 Q-31,-44 0,-46 Q31,-45 31,-12 Q22,-28 0,-28 Q-18,-32 -31,-12Z", h),
        path("M-22,-40 Q-6,-55 14,-48 Q25,-44 26,-35 Q4,-44 -22,-40Z", h),
        stroke("M-14,-39 Q-4,-44 8,-41", d, 1.6),
      ];
    case "buzz":
      return [path("M-29.5,-15 Q-31,-39 0,-39.5 Q31,-39 29.5,-15 Q22,-27 0,-28 Q-22,-27 -29.5,-15Z", h, { opacity: 0.45 })];
    case "wavy":
      return [
        path(
          "M-32,-10 Q-37,-54 0,-51 Q37,-54 32,-10 Q31,-20 27,-24 Q23,-31 16,-26 Q10,-34 2,-27 Q-6,-34 -13,-26 Q-20,-31 -25,-23 Q-30,-20 -32,-10Z",
          h,
        ),
        stroke("M-20,-42 Q-10,-50 0,-42 Q10,-35 20,-44", d, 2),
        stroke("M-24,-33 Q-14,-39 -6,-33", d, 1.6),
      ];
    case "curly-short":
      return [
        path("M-30,-12 Q-30,-36 0,-36 Q30,-36 30,-12 Q20,-24 0,-24 Q-20,-24 -30,-12Z", h),
        circle(-17, -35, 9, h),
        circle(-5, -40, 10, h),
        circle(8, -40, 10, h),
        circle(19, -34, 9, h),
        circle(-27, -24, 8, h),
        circle(27, -24, 8, h),
      ];
    case "side-swept":
      return [
        path("M-32,-10 Q-36,-46 -4,-47 Q36,-46 32,-12 Q31,-22 27,-27 Q15,-13 -4,-25 Q-18,-30 -26,-20 Q-30,-16 -32,-10Z", h),
        stroke("M-6,-44 Q16,-42 26,-30", d, 1.8),
        stroke("M-22,-38 Q-14,-42 -6,-40", d, 1.5),
      ];
    case "middle-part":
      return [
        path("M-32,-6 Q-37,-49 0,-49 Q37,-49 32,-6 Q31,-14 27,-19 Q10,-18 0,-34 Q-10,-18 -27,-19 Q-31,-14 -32,-6Z", h),
        stroke("M0,-33 L0,-48", p.skin, 1.8),
        stroke("M-5,-44 Q-17,-38 -24,-26 M5,-44 Q17,-38 24,-26", d, 1.5),
      ];
    case "pompadour":
      return [
        path("M-31,-10 Q-37,-34 -27,-47 Q-14,-70 16,-60 Q41,-52 31,-10 Q29,-24 22,-30 Q4,-37 -12,-30 Q-26,-27 -31,-10Z", h),
        stroke("M-18,-48 Q-6,-62 12,-56", d, 2.2),
        stroke("M-8,-40 Q4,-50 20,-44", d, 1.6),
      ];
    case "crop":
      return [
        path(
          "M-31,-10 Q-34,-43 0,-43 Q34,-43 31,-10 Q29,-18 27,-23 L21,-21 L17,-26 L11,-21 L6,-26 L0,-21 L-6,-26 L-11,-21 L-17,-26 L-21,-21 L-27,-24 Q-29,-18 -31,-10Z",
          h,
        ),
        stroke("M-14,-37 L-10,-31 M-2,-40 L0,-33 M10,-38 L8,-32 M20,-33 L17,-28", d, 1.7),
      ];
    case "mullet":
      return [
        path("M-31,-10 Q-34,-47 0,-46 Q34,-47 31,-10 Q29,-18 25,-25 Q13,-31 0,-24 Q-13,-31 -25,-25 Q-29,-18 -31,-10Z", h),
        circle(-24, -37, 7, h),
        circle(-12, -44, 7, h),
        circle(3, -46, 7, h),
        circle(17, -43, 7, h),
        circle(26, -34, 6.5, h),
        stroke("M-12,-38 Q-2,-34 8,-38", d, 1.6),
      ];
    case "quiff":
      return [
        path("M-31,-10 Q-37,-30 -27,-43 Q-20,-65 6,-58 Q10,-63 20,-56 Q40,-48 31,-10 Q28,-22 23,-27 Q6,-36 -10,-29 Q-24,-26 -31,-10Z", h),
        stroke("M-14,-50 Q-2,-60 10,-52", d, 2),
      ];
    case "man-bun":
      return [
        path("M-30,-12 Q-31,-43 0,-42 Q31,-43 30,-12 Q24,-24 17,-27 Q0,-33 -17,-27 Q-24,-24 -30,-12Z", h),
        stroke("M-14,-37 Q-6,-42 -2,-47 M14,-37 Q6,-42 2,-47", d, 1.6),
      ];
    case "shoulder":
      return [
        path("M-33,-8 Q-35,-46 -2,-45 Q35,-46 33,-8 Q31,-20 26,-26 Q12,-37 -10,-29 Q-20,-22 -33,-8Z", h),
        stroke("M-6,-42 Q14,-40 25,-27", d, 1.6),
      ];
    case "bob":
      return [path("M-30,-14 Q-28,-40 0,-40 Q28,-40 30,-14 Q15,-24 0,-22 Q-14,-27 -30,-14Z", h)];
    case "lob-bangs":
      return [
        path("M-33,-6 Q-35,-45 0,-44 Q35,-45 33,-6 L28,-12 Q27,-21 22,-20 Q0,-17 -22,-20 Q-27,-21 -28,-12Z", h),
        stroke("M-14,-38 L-16,-24 M0,-40 L0,-23 M14,-38 L16,-24", d, 1.4),
      ];
    case "curtain-bangs":
      return [
        ...pair("M-1,-44 Q-36,-49 -34,0 Q-31,-12 -28,-17 Q-10,-18 -1,-35Z", h),
        stroke("M-4,-41 Q-18,-34 -26,-22", d, 1.5),
        stroke("M4,-41 Q18,-34 26,-22", d, 1.5),
      ];
    case "pixie":
      return [path("M31,-12 Q31,-44 0,-43 Q-31,-44 -31,-6 L-31,5 Q-24,-3 -21,-13 Q-4,-17 12,-30 Q24,-26 31,-12Z", h)];
    case "braids":
      return [path("M-31,-12 Q-30,-42 0,-41 Q30,-42 31,-12 Q18,-30 0,-28 Q-18,-30 -31,-12Z", h), stroke("M0,-41 L0,-29", d, 1.6)];
    case "long":
      return [path("M-31,-10 Q-30,-42 0,-41 Q22,-40 31,-16 Q8,-34 -12,-24 Q-22,-20 -31,-10Z", h)];
    case "wavy-long":
      return [
        path("M-33,-8 Q-35,-46 0,-45 Q35,-46 33,-8 Q29,-17 22,-26 Q8,-37 -7,-27 Q-18,-23 -33,-8Z", h),
        stroke("M-4,-42 Q10,-42 22,-30", d, 1.6),
        stroke("M-26,-22 Q-30,-14 -33,-8", d, 1.4),
      ];
    case "long-curly":
      return [
        path("M-31,-12 Q-30,-38 0,-38 Q30,-38 31,-12 Q20,-26 0,-26 Q-20,-26 -31,-12Z", h),
        circle(-20, -33, 9, h),
        circle(-7, -39, 10, h),
        circle(7, -39, 10, h),
        circle(20, -33, 9, h),
      ];
    case "ponytail":
      return [path(SLICKED, h), circle(31, -28, 4, d)];
    case "high-ponytail":
      return [path(SLICKED, h), stroke("M-8,-38 Q-6,-44 -4,-46", d, 1.6), circle(-6, -45, 5, p.acc), circle(-6, -45, 2, p.accDark)];
    case "space-buns":
      return [path(SLICKED, h), stroke("M0,-42 L0,-30", d, 1.6)];
    case "half-up":
      return [path(SLICKED, h), stroke("M-6,-40 Q-8,-34 -14,-31", d, 1.5)];
    case "bun":
      return [path(SLICKED, h), stroke("M-9,-43 Q0,-39 9,-43", d, 2)];
    case "afro":
      return [path("M-30,-16 Q-30,-39 0,-38 Q30,-39 30,-16 Q18,-28 0,-27 Q-18,-28 -30,-16Z", h)];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------
// Body

export function clothes(c: AvatarConfig, p: Palette): SvgNode[] {
  void c;
  return [path("M-62,80 Q-56,36 0,33 Q56,36 62,80Z", p.top)];
}

export function clothesDetails(c: AvatarConfig, p: Palette): SvgNode[] {
  switch (c.top) {
    case "stripes":
      return [43, 53, 58].map((x, i) => stroke(`M${-x},${[50, 62, 74][i]} L${x},${[50, 62, 74][i]}`, CREAM, 5, { "stroke-linecap": "butt" }));
    case "hoodie":
      return [
        path("M-26,38 Q0,60 26,38 Q18,31 0,31 Q-18,31 -26,38Z", p.topDark),
        stroke("M-22,36 Q0,52 22,36", p.topDark, 3),
        stroke("M-9,46 L-9,60", darken(p.top, 40), 2.5),
        stroke("M9,46 L9,60", darken(p.top, 40), 2.5),
      ];
    case "shirt":
      return [
        path("M-14,34 L0,46 L14,34Z", p.skin),
        stroke("M-14,34 L0,46 L14,34", p.topDark, 2),
        stroke("M0,46 L0,72", p.topDark, 1.5),
        circle(0, 56, 1.4, p.topDark),
        circle(0, 66, 1.4, p.topDark),
      ];
    default: // t-shirt: round neckline
      return [path("M-14,33 Q0,50 14,33Z", p.skin), stroke("M-14,33 Q0,50 14,33", p.topDark, 2.5)];
  }
}

export function neck(_c: AvatarConfig, p: Palette): SvgNode[] {
  return [rect(-9, 10, 18, 26, 6, darken(p.skin, 6))];
}

export function ears(c: AvatarConfig, p: Palette): SvgNode[] {
  if (HAIRS.find((x) => x.key === c.hair)?.hidesEars) return [];
  return [circle(-29, -6, 6, p.skin), circle(29, -6, 6, p.skin)];
}

export function head(_c: AvatarConfig, p: Palette): SvgNode[] {
  return [circle(0, -8, 30, p.skin)];
}

// ---------------------------------------------------------------------------
// Face

export function beard(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "beard") return [];
  return [
    path("M-30,-4 Q-32,26 0,35 Q32,26 30,-4 Q27,6 19,10 Q9,5 0,8 Q-9,5 -19,10 Q-27,6 -30,-4Z", p.hairDark),
    path("M-30,-4 Q-32,26 0,35 Q-4,30 -10,27 Q-24,22 -28,6Z", darken(p.hair, 32), { opacity: 0.5 }),
  ];
}

export function eyes(c: AvatarConfig): SvgNode[] {
  switch (c.eyes) {
    case "happy":
      return [stroke("M-14,-6 Q-10,-10 -6,-6", INK, 2), stroke("M6,-6 Q10,-10 14,-6", INK, 2)];
    case "wink":
      return [circle(-10, -6, 3, INK), stroke("M6,-6 Q10,-10 14,-6", INK, 2)];
    case "big":
      return [
        circle(-10, -6, 4, INK),
        circle(10, -6, 4, INK),
        circle(-8.8, -7.4, 1.3, "#fff"),
        circle(11.2, -7.4, 1.3, "#fff"),
      ];
    default:
      return [circle(-10, -6, 3, INK), circle(10, -6, 3, INK)];
  }
}

export function brows(c: AvatarConfig, p: Palette): SvgNode[] {
  const color = darken(p.hair, 25);
  if (c.brows === "soft") return [stroke("M-15,-14 Q-10,-17 -5,-14", color, 2), stroke("M5,-14 Q10,-17 15,-14", color, 2)];
  if (c.brows === "bold") return [stroke("M-16,-13 Q-10,-18 -4,-15", color, 3.4), stroke("M4,-15 Q10,-18 16,-13", color, 3.4)];
  return [];
}

export function freckles(c: AvatarConfig, p: Palette): SvgNode[] {
  if (!c.extras.includes("freckles")) return [];
  const color = darken(p.skin, 40);
  const dots = [[-22, 3], [-18, 6], [-14, 3]];
  return dots.flatMap(([x, y]) => [circle(x, y, 1.9, color), circle(mirror(x), y, 1.9, color)]);
}

export function blush(c: AvatarConfig): SvgNode[] {
  if (!c.extras.includes("blush")) return [];
  return [ellipse(-18, 5, 5, 3, BLUSH, { opacity: 0.7 }), ellipse(18, 5, 5, 3, BLUSH, { opacity: 0.7 })];
}

export function mouth(c: AvatarConfig, p: Palette): SvgNode[] {
  const beard = c.facial === "beard";
  const line = beard ? lighten(p.hairDark, 55) : p.mouth;
  const dy = beard ? 7 : 0; // with a beard the mouth sits lower, inside the beard
  switch (c.mouth) {
    case "grin":
      return [
        path(`M-9,${5 + dy} Q0,${19 + dy} 9,${5 + dy}Z`, "#3A1F1A"),
        path(`M-7.4,${6.4 + dy} Q0,${9 + dy} 7.4,${6.4 + dy} L6.6,${9 + dy} Q0,${11.4 + dy} -6.6,${9 + dy}Z`, "#fff"),
      ];
    case "neutral":
      return [stroke(`M-6,${10 + dy / 2} L6,${10 + dy / 2}`, line, 2)];
    case "surprised":
      return [
        ellipse(0, 10 + dy, 3.5, 4.5, beard ? "#3A1F1A" : darken(p.mouth, 25), beard ? { stroke: line, "stroke-width": 1.6 } : {}),
      ];
    default:
      return [beard ? stroke("M-7,14 L7,14", line, 2) : stroke("M-8,7 Q0,14 8,7", line, 2)];
  }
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
// Accessories. Geometry: head circle centre (0,-8) r30; ears (±29,-6) r6, lobes at y≈0;
// eyes (±10,-6); neck x∈[-9,9]; the chin is at y≈22 and the shoulders start at y≈33.

const FRAME = "#2B2B2B";

export function glasses(c: AvatarConfig): SvgNode[] {
  const arms = (y: number) => [1, -1].map((s) => stroke(`M${s * 23},${y} L${s * 30},${y - 1.5}`, FRAME, 2));
  if (c.glasses === "round") {
    return [
      ...[-1, 1].flatMap((s) => [
        circle(s * 12.5, -6, 9.5, "#FFFFFF", { opacity: 0.22 }),
        circle(s * 12.5, -6, 9.5, "none", { stroke: FRAME, "stroke-width": 2.2 }),
        stroke(`M${s * 17},-11 Q${s * 13},-13 ${s * 9},-11`, "#FFFFFF", 1.4, { opacity: 0.7 }),
      ]),
      stroke("M-3,-8 Q0,-10.5 3,-8", FRAME, 2.2),
      ...arms(-7),
    ];
  }
  if (c.glasses === "square") {
    return [
      ...[-1, 1].flatMap((s) => [
        rect(s * 12.5 - 10, -14, 20, 16, 3.5, "#FFFFFF", { opacity: 0.22 }),
        rect(s * 12.5 - 10, -14, 20, 16, 3.5, "none", { stroke: FRAME, "stroke-width": 2.4 }),
        stroke(`M${s * 12.5 - 6},-10.5 L${s * 12.5 - 2},-10.5`, "#FFFFFF", 1.4, { opacity: 0.7 }),
      ]),
      stroke("M-2.5,-9 L2.5,-9", FRAME, 2.4),
      ...arms(-9),
    ];
  }
  return [];
}

export function earrings(c: AvatarConfig): SvgNode[] {
  if (c.earrings === "hoops") {
    return [-32, 32].map((x) => circle(x, 7.5, 5.5, "none", { stroke: GOLD, "stroke-width": 2.6 }));
  }
  if (c.earrings === "studs") {
    return [-31.5, 31.5].flatMap((x) => [circle(x, 1.5, 3, GOLD), circle(x - 0.8, 0.7, 1, "#FFF3C9")]);
  }
  return [];
}

/** How far a hairstyle's volume pushes headwear up (px). */
const LIFT: Partial<Record<AvatarConfig["hair"], number>> = {
  afro: 14,
  pompadour: 12,
  quiff: 10,
  wavy: 5,
  mullet: 4,
  "curly-short": 6,
  "long-curly": 4,
};

export function headwear(c: AvatarConfig, p: Palette): SvgNode[] {
  const lift = LIFT[c.hair] ?? 0;
  const up = (nodes: SvgNode[]): SvgNode[] => (lift ? [el("g", { transform: `translate(0,${-lift})` }, nodes)] : nodes);
  switch (c.head) {
    case "beret":
      // Tilted dome on the crown (left side lower), stalk on top, hair visible below the rim.
      return up([
        el("g", { transform: "rotate(-10 0 -34)" }, [
          path("M-30,-29 Q-35,-52 -3,-52 Q31,-52 34,-30 Q35,-23 21,-22 L-19,-22 Q-31,-22 -30,-29Z", p.acc),
          path("M-30,-26 Q-28,-21 -16,-21 L19,-21 Q32,-22 34,-27 Q22,-24 0,-24 Q-20,-24 -30,-26Z", p.accDark),
          path("M2,-52 Q-1,-57 5,-58 Q8,-55 6,-52Z", p.accDark),
        ]),
      ]);
    case "cap":
      // Crown plus a brim that grows out of the crown's lower edge.
      return up([
        path("M-32,-23 Q-34,-50 0,-50 Q34,-50 32,-23 Q0,-29 -32,-23Z", p.acc),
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
        rect(-35, -30, 70, 12, 6, p.accDark),
        stroke("M-26,-28 L-26,-20 M-17,-28 L-17,-20 M-8,-28 L-8,-20 M1,-28 L1,-20 M10,-28 L10,-20 M19,-28 L19,-20 M28,-28 L28,-20", p.acc, 1.2, { opacity: 0.55 }),
        circle(0, -58, 6.5, p.accDark),
        circle(-1.5, -59.5, 2, p.acc, { opacity: 0.5 }),
      ]);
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
      path("M-28,28 Q0,44 28,28 L33,40 Q0,58 -33,40Z", p.acc),
      path("M-33,40 Q0,58 33,40 L32,44 Q0,62 -32,44Z", p.accDark),
      stroke("M-22,33 Q0,45 22,33", p.accDark, 1.3, { opacity: 0.7 }),
      path("M8,44 L24,41 L29,76 L13,79Z", p.acc),
      path("M9.5,56 L26,53 L26.8,58.5 L10.5,61.5Z M11.5,68 L28,65 L28.8,70.5 L12.5,73.5Z", p.accDark),
      circle(12, 46, 6, p.accDark),
    ];
  }
  if (c.neck === "bowtie") {
    // Big wings with a dark outline so it reads on any shirt colour, and a prominent knot.
    const line = darken(p.acc, 55);
    return [
      path("M-3,40 L-24,28 Q-28,40 -24,52Z", p.acc, { stroke: line, "stroke-width": 1.8, "stroke-linejoin": "round" }),
      path("M3,40 L24,28 Q28,40 24,52Z", p.acc, { stroke: line, "stroke-width": 1.8, "stroke-linejoin": "round" }),
      stroke("M-9,40 L-20,34 M-9,40 L-20,46 M9,40 L20,34 M9,40 L20,46", p.accDark, 1.4),
      rect(-5, 34, 10, 12, 3.5, p.accDark, { stroke: line, "stroke-width": 1.2 }),
    ];
  }
  return [];
}

// ---------------------------------------------------------------------------
// Whole avatar

/** All layers, back → front. */
export function avatarLayers(c: AvatarConfig): SvgNode[] {
  const p = paletteOf(c);
  return [
    circle(0, 0, 70, p.bg),
    ...hairBack(c, p),
    ...clothes(c, p),
    ...clothesDetails(c, p),
    ...hairOver(c, p),
    ...neck(c, p),
    ...ears(c, p),
    ...head(c, p),
    ...hairFront(c, p),
    ...beard(c, p),
    ...stubble(c, p),
    ...eyes(c),
    ...brows(c, p),
    ...freckles(c, p),
    ...blush(c),
    ...mouth(c, p),
    ...moustache(c, p),
    ...glasses(c),
    ...earrings(c),
    ...headwear(c, p),
    ...neckwear(c, p),
  ];
}
