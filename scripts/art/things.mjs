// Things that appear in more than one picture. Each is drawn around its own origin.
import { C, circle, clipped, ellipse, group, line, path, range, rect } from "./kit.mjs";

/** A croissant, `w` wide, centred on (0, 0): five rolls of dough on an arc, thickest in the middle, the ends turned down. */
export function croissant(w = 100) {
  const rad = Math.PI / 180;
  // A point of the dough: `deg` along the arc, `out` from its middle line (positive is the crust side).
  const spot = (deg, out) => {
    const [s, c] = [Math.sin(deg * rad), Math.cos(deg * rad)];
    const k = Math.hypot(25 * s, 37 * c);
    return [37 * s + (25 * s * out) / k, 13 - 25 * c - (37 * c * out) / k];
  };
  const thick = (deg) => 2.4 + 16 * Math.cos(deg * rad * 0.94) ** 2;
  const mid = (p, m, q) => [2 * m[0] - (p[0] + q[0]) / 2, 2 * m[1] - (p[1] + q[1]) / 2];
  const xy = (p) => p.map((v) => v.toFixed(2)).join(" ");
  /** One roll from `a` to `b` degrees, between `lo` and `hi` (-1 is the inside of the arc, 1 the crust). */
  const roll = (a, b, lo, hi, swell = 3.4) => {
    const m = (a + b) / 2;
    const [p, q, r, s] = [spot(a, thick(a) * hi), spot(b, thick(b) * hi), spot(b, thick(b) * lo), spot(a, thick(a) * lo)];
    return `M${xy(p)}Q${xy(mid(p, spot(m, thick(m) * hi + (hi > 0.5 ? swell : 0)), q))} ${xy(q)}L${xy(r)}Q${xy(mid(r, spot(m, thick(m) * lo), s))} ${xy(s)}Z`;
  };
  const cuts = [-98, -62, -23, 23, 62, 98];
  const rolls = [0, 4, 1, 3, 2].map((i) => [cuts[i], cuts[i + 1], i === 2 ? [C.honey, C.gold, C.butter] : [C.gold, C.ochre, C.honey]]);
  return group(
    rolls.map(([a, b, [tone, under, glow]]) => [
      path(roll(a, b, -0.72, 1), C.ochre, { stroke: C.ochre, "stroke-width": 1.6, "stroke-linejoin": "round" }),
      path(roll(a + 1.6, b - 1.6, -0.66, 0.96), tone, { stroke: tone, "stroke-width": 1, "stroke-linejoin": "round" }),
      path(roll(a + 1.6, b - 1.6, -0.66, -0.06), under, { opacity: 0.55 }),
      line(`M${xy(spot(a + (b - a) * 0.24, thick(a + (b - a) * 0.24) * 0.84))}Q${xy(spot(a + (b - a) * 0.36, thick(a + (b - a) * 0.36) + 0.4))} ${xy(spot(a + (b - a) * 0.52, thick(a + (b - a) * 0.52) * 0.96))}`, glow, 3),
    ]),
    { transform: `scale(${w / 86})` },
  );
}

/** A cup on its saucer, seen from the side; the saucer stands on y = 0. */
export function cup(w = 80, { body = C.white, shade = C.sand, band = C.terra, saucer = C.white, saucerShade = shade } = {}) {
  const s = w / 80;
  return group(
    [
      line("M22 -34C40 -38 42 -14 18 -16", body, 6.5),
      path("M-26 -42H26C26 -18 16 -6 0 -6S-26 -18 -26 -42Z", body),
      path("M10 -42H26C26 -18 16 -6 0 -6C10 -14 12 -28 10 -42Z", shade),
      path("M-25.4 -33H25.4C24.9 -29.7 24.2 -27 23.2 -24.5H-23.2C-24.2 -27 -24.9 -29.7 -25.4 -33Z", band),
      ellipse(0, -42, 26, 4.6, C.bark),
      line("M-26 -42a26 4.6 0 0 0 52 0", body, 1.6),
      path("M-40 -7H40C36 0 24 0 0 0S-36 0 -40 -7Z", saucer),
      path("M6 -7H40C36 0 24 0 0 0C10 -1 8 -4 6 -7Z", saucerShade),
    ],
    { transform: `scale(${s})` },
  );
}

/** A clipped ball of box in a pot; the pot stands on y = 0. */
export function topiary(r = 58, { pot = C.terra, potShade = C.brick, leaf = C.sage, light = C.moss, dark = C.pine } = {}) {
  const potH = r * 1.35;
  const potW = r * 1.24;
  const cy = -potH - r * 0.92;
  return group([
    rect(-r * 0.08, cy, r * 0.16, r * 1.4, C.bark),
    clipped(circle(0, cy, r, "#000"), [
      circle(0, cy, r, dark),
      circle(-r * 0.16, cy - r * 0.14, r, leaf),
      circle(-r * 0.42, cy - r * 0.4, r * 0.78, light),
    ]),
    path(`M${-potW / 2} ${-potH}H${potW / 2}L${potW * 0.4} 0H${-potW * 0.4}Z`, pot),
    path(`M${potW * 0.1} ${-potH}H${potW / 2}L${potW * 0.4} 0H${potW * 0.06}Z`, potShade),
    rect(-potW * 0.57, -potH - r * 0.02, potW * 1.14, r * 0.24, pot, r * 0.05),
    rect(potW * 0.1, -potH - r * 0.02, potW * 0.47, r * 0.24, potShade, r * 0.05),
  ]);
}

/** Cane, as on the chairs of a terrace: a small chequer. */
export function weave(x, y, w, h, a, b, step = 12) {
  const out = [rect(x, y, w, h, a)];
  const cols = Math.ceil(w / step);
  const rows = Math.ceil(h / step);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if ((i + j) % 2) out.push(rect(x + i * step, y + j * step, step, step, b));
  return out.join("");
}

/** A terrace chair seen from the front; its feet stand on y = 0. */
export function bistroChair(s = 1, { frame = C.tan, a = C.white, b = C.terra } = {}) {
  const back = "M-52 -140V-196C-52 -238 -30 -262 0 -262S52 -238 52 -196V-140Z";
  return group(
    [
      // Back legs, then the back.
      line("M-46 -118L-50 -8M46 -118L50 -8", C.wood, 8),
      clipped(`<path d="${back}"/>`, weave(-54, -264, 108, 126, a, b, 13)),
      line(back.replace("Z", ""), frame, 10),
      line("M-52 -146H52", frame, 9),
      // Seat and front legs.
      path("M-58 -124C-58 -132 -50 -134 -42 -134H42C50 -134 58 -132 58 -124L62 -108C62 -102 58 -100 52 -100H-52C-58 -100 -62 -102 -62 -108Z", frame),
      clipped(`<path d="M-50 -128H50L53 -110H-53Z"/>`, weave(-54, -130, 108, 24, a, b, 13)),
      line("M-54 -98L-62 0M54 -98L62 0", frame, 9),
      line("M-57 -52H57", frame, 6),
    ],
    { transform: `scale(${s})` },
  );
}

/** A cypress; its foot stands on y = 0. */
export const cypress = (h, w, fill, shade) => [
  path(`M0 ${-h}C${w * 0.62} ${-h * 0.62} ${w * 0.6} ${-h * 0.12} 0 0C${-w * 0.6} ${-h * 0.12} ${-w * 0.62} ${-h * 0.62} 0 ${-h}Z`, fill),
  path(`M0 ${-h}C${w * 0.62} ${-h * 0.62} ${w * 0.6} ${-h * 0.12} 0 0C${w * 0.14} ${-h * 0.3} ${w * 0.16} ${-h * 0.7} 0 ${-h}Z`, shade),
];

/** A few leaves on a stem, drawn upwards from (0, 0). */
export function sprig(h, { stem = C.pine, leaf = C.sage, light = C.moss, pairs = 5, size = 0.2 } = {}) {
  const out = [line(`M0 0C${h * 0.03} ${-h * 0.35} ${-h * 0.03} ${-h * 0.65} 0 ${-h}`, stem, Math.max(2, h * 0.016))];
  for (let i = 0; i < pairs; i++) {
    const y = -h * (0.2 + (0.72 * i) / pairs);
    const l = h * size * (1 - i * 0.09);
    for (const side of [-1, 1])
      out.push(group(path(`M0 0C${l * 0.2} ${-l * 0.42} ${l * 0.78} ${-l * 0.42} ${l} 0C${l * 0.78} ${l * 0.42} ${l * 0.2} ${l * 0.42} 0 0Z`, side < 0 ? light : leaf), { transform: `translate(0 ${y}) scale(${side} 1) rotate(-32)` }));
  }
  const t = h * size * 0.7;
  out.push(group(path(`M0 0C${t * 0.42} ${-t * 0.3} ${t * 0.42} ${-t * 0.8} 0 ${-t}C${-t * 0.42} ${-t * 0.8} ${-t * 0.42} ${-t * 0.3} 0 0Z`, light), { transform: `translate(0 ${-h * 0.95})` }));
  return group(out);
}

/** An open book lying on a table, seen from the front; it lies on y = 0. */
export const openBook = (w, { page = C.white, shade = C.cream, edge = C.stone, cover = C.terra } = {}) => {
  const s = w / 200;
  return group(
    [
      path("M-104 -8H104V0H-104Z", cover),
      path("M-98 -8V-30C-70 -46 -24 -46 0 -28C24 -46 70 -46 98 -30V-8Z", edge),
      path("M-98 -14V-36C-70 -52 -24 -52 0 -34V-12C-24 -28 -70 -28 -98 -14Z", page),
      path("M98 -14V-36C70 -52 24 -52 0 -34V-12C24 -28 70 -28 98 -14Z", shade),
      line("M-82 -32C-60 -39 -34 -39 -16 -31M-82 -24C-60 -31 -34 -31 -16 -23M82 -32C60 -39 34 -39 16 -31M82 -24C60 -31 34 -31 16 -23", edge, 2.5),
    ],
    { transform: `scale(${s})` },
  );
};

