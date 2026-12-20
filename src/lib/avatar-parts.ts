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
  switch (c.hair) {
    case "bob":
      return [path("M-36,-10 Q-38,-48 0,-46 Q38,-48 36,-10 L36,20 Q30,24 24,20 L24,-4 L-24,-4 L-24,20 Q-30,24 -36,20Z", h)];
    case "long":
      return [path("M-36,-8 Q-40,-50 0,-48 Q40,-50 36,-8 L40,52 Q20,58 22,30 L22,0 L-22,0 L-22,30 Q-20,58 -40,52Z", h)];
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
      return [
        path("M-33,-8 Q-37,-46 0,-46 Q37,-46 33,-8Z", h),
        path("M22,-36 Q52,-36 47,-4 Q46,18 38,30 Q31,14 35,-2 Q36,-16 20,-24Z", h),
      ];
    case "side-swept":
    case "pixie":
    case "braids":
      return [path("M-33,-8 Q-37,-46 0,-46 Q37,-46 33,-8Z", h)];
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
  const knot = spec?.knot && c.head !== "beret" ? [circle(0, -52, 11, h)] : [];
  return [...knot, ...hairTop(c, p)];
}

/** Temple locks that stay visible below a cap or beanie. */
function sideLocks(fill: string): SvgNode[] {
  return [1, -1].map((s) => path(`M${31 * s},-20 L${33 * s},0 Q${27 * s},-2 ${25 * s},-10 Q${25 * s},-16 ${27 * s},-20Z`, fill));
}

function hairTop(c: AvatarConfig, p: Palette): SvgNode[] {
  const h = p.hair;
  switch (c.hair) {
    case "short":
      return [path("M-31,-12 Q-31,-44 0,-42 Q31,-44 31,-12 Q22,-28 0,-28 Q-18,-32 -31,-12Z", h)];
    case "buzz":
      return [path("M-30,-14 Q-31,-41 0,-41 Q31,-41 30,-14 Q22,-25 0,-26 Q-22,-25 -30,-14Z", h, { opacity: 0.9 })];
    case "wavy":
      return [
        path("M-32,-10 Q-36,-46 -4,-46 Q30,-48 32,-14 Q26,-30 10,-28 Q4,-36 -6,-30 Q-18,-34 -24,-24 Q-30,-20 -32,-10Z", h),
        stroke("M-14,-44 Q-6,-56 4,-48", h, 4),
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
    case "bob":
      return [path("M-30,-14 Q-28,-40 0,-40 Q28,-40 30,-14 Q15,-24 0,-22 Q-14,-27 -30,-14Z", h)];
    case "pixie":
      return [path("M31,-12 Q31,-44 0,-43 Q-31,-44 -31,-6 L-31,5 Q-24,-3 -21,-13 Q-4,-17 12,-30 Q24,-26 31,-12Z", h)];
    case "braids":
      return [
        path("M-31,-12 Q-30,-42 0,-41 Q30,-42 31,-12 Q18,-30 0,-28 Q-18,-30 -31,-12Z", h),
        stroke("M0,-41 L0,-29", p.hairDark, 1.6),
      ];
    case "long":
    case "side-swept":
      return [path("M-31,-10 Q-30,-42 0,-41 Q22,-40 31,-16 Q8,-34 -12,-24 Q-22,-20 -31,-10Z", h)];
    case "long-curly":
      return [
        path("M-31,-12 Q-30,-38 0,-38 Q30,-38 31,-12 Q20,-26 0,-26 Q-20,-26 -31,-12Z", h),
        circle(-20, -33, 9, h),
        circle(-7, -39, 10, h),
        circle(7, -39, 10, h),
        circle(20, -33, 9, h),
      ];
    case "ponytail":
      return [
        path("M-31,-12 Q-31,-44 0,-42 Q31,-44 31,-12 Q22,-28 0,-28 Q-18,-32 -31,-12Z", h),
        circle(31, -28, 4, p.hairDark),
      ];
    case "bun":
      return [
        path("M-31,-12 Q-31,-44 0,-42 Q31,-44 31,-12 Q22,-28 0,-28 Q-18,-32 -31,-12Z", h),
        stroke("M-9,-43 Q0,-39 9,-43", p.hairDark, 2),
      ];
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
  return [path("M-28,-2 Q-28,28 0,30 Q28,28 28,-2 Q20,8 0,8 Q-20,8 -28,-2Z", p.hairDark)];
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
  return [path("M-12,5 Q-6,1 0,4 Q6,1 12,5 Q6,8 0,6 Q-6,8 -12,5Z", p.hairDark)];
}

/** Soft flat beard shadow over jaw, chin and upper lip (never dots). Drawn under the mouth. */
export function stubble(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.facial !== "stubble") return [];
  const d =
    "M-27,0 Q-26,18 -9,21 Q0,22.5 9,21 Q26,18 27,0 Q20,9 0,9 Q-20,9 -27,0Z" + // jaw and chin
    "M-12,3 Q0,-1 12,3 L11,7 Q0,4 -11,7Z"; // upper lip
  return [path(d, darken(p.hair, 20), { opacity: 0.26 })];
}

// ---------------------------------------------------------------------------
// Accessories

export function glasses(c: AvatarConfig): SvgNode[] {
  const g = "#2B2B2B";
  if (c.glasses === "round") {
    return [
      circle(-11, -6, 9, "none", { stroke: g, "stroke-width": 2 }),
      circle(11, -6, 9, "none", { stroke: g, "stroke-width": 2 }),
      stroke("M-2,-7 L2,-7", g, 2),
    ];
  }
  if (c.glasses === "square") {
    return [
      rect(-21, -13.5, 19, 15, 3.5, "none", { stroke: g, "stroke-width": 2 }),
      rect(2, -13.5, 19, 15, 3.5, "none", { stroke: g, "stroke-width": 2 }),
      stroke("M-2,-7 L2,-7", g, 2),
    ];
  }
  return [];
}

export function earrings(c: AvatarConfig): SvgNode[] {
  if (c.earrings === "hoops") {
    return [-30, 30].map((x) => circle(x, 6, 5, "none", { stroke: GOLD, "stroke-width": 2.5 }));
  }
  if (c.earrings === "studs") return [-30, 30].map((x) => circle(x, 1.5, 2.4, GOLD));
  return [];
}

export function headwear(c: AvatarConfig, p: Palette): SvgNode[] {
  switch (c.head) {
    case "beret":
      return [ellipse(6, -40, 32, 10, p.acc), circle(8, -51, 3, p.accDark)];
    case "cap":
      return [path("M-31,-18 Q-30,-46 0,-46 Q30,-46 31,-18Z", p.acc), ellipse(20, -18, 26, 6, p.accDark)];
    case "beanie":
      return [
        path("M-33,-22 Q-34,-54 0,-54 Q34,-54 33,-22Z", p.acc),
        rect(-35, -28, 70, 12, 6, p.accDark),
        circle(0, -57, 6, p.accDark),
      ];
    case "headphones":
      return [
        stroke("M-35,-6 Q-36,-54 0,-54 Q36,-54 35,-6", "#3A3A3A", 5),
        rect(-41, -14, 11, 20, 5, "#3A3A3A"),
        rect(30, -14, 11, 20, 5, "#3A3A3A"),
      ];
    default:
      return [];
  }
}

export function neckwear(c: AvatarConfig, p: Palette): SvgNode[] {
  if (c.neck === "scarf") {
    return [
      path("M-40,34 Q0,48 40,34 L42,46 Q0,60 -42,46Z", p.acc),
      rect(14, 44, 12, 30, 3, p.accDark),
    ];
  }
  if (c.neck === "bowtie") {
    return [path("M-14,38 L-2,42 L-14,48Z M14,38 L2,42 L14,48Z", p.acc), circle(0, 43, 3, p.accDark)];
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
