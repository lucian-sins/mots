// Shapes and colours shared by every illustration of the app (scenes, badges, icons, papers).
// Everything is drawn in code: flat shapes, one palette, light from the top left, no outlines, no lettering.

/** The app's colours (DESIGN.md) with the lights and shades a flat picture needs. */
export const C = {
  paper: "#fbf7ef",
  cream: "#f6ebd6",
  sand: "#ead7b4",
  stone: "#d9c39b",
  tan: "#b98f5e",
  wood: "#8f6240",
  bark: "#5b3d2c",
  ink: "#2a211b",
  blush: "#f2cdb0",
  coral: "#e08d6d",
  terra: "#c4553d",
  brick: "#a5442f",
  wine: "#7c3223",
  butter: "#f6dd9f",
  honey: "#ecc06a",
  gold: "#d9a441",
  ochre: "#b98228",
  mist: "#dfe6d3",
  leaf: "#adbf9c",
  moss: "#86a07f",
  sage: "#5f7a61",
  pine: "#3f5a48",
  forest: "#2b4137",
  night: "#1d2f2a",
  sky: "#d6e5e4",
  haze: "#a9c6cd",
  steel: "#7ba0b1",
  blue: "#3d6e8f",
  navy: "#264c66",
  deep: "#193546",
  lilac: "#c9b2cc",
  lavender: "#9f82ab",
  plum: "#7a4a6d",
  white: "#fffdf8",
};

const n = (v) => (typeof v === "number" ? String(Math.round(v * 100) / 100) : v);
const attrs = (o = {}) =>
  Object.entries(o)
    .map(([k, v]) => ` ${k}="${n(v)}"`)
    .join("");

export const rect = (x, y, w, h, fill, rx = 0, o) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${rx ? ` rx="${n(rx)}"` : ""} fill="${fill}"${attrs(o)}/>`;
export const circle = (cx, cy, r, fill, o) => `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${attrs(o)}/>`;
export const ellipse = (cx, cy, rx, ry, fill, o) =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"${attrs(o)}/>`;
export const path = (d, fill, o) => `<path d="${d}" fill="${fill}"${attrs(o)}/>`;
export const poly = (points, fill, o) => `<polygon points="${points.map((p) => p.map(n).join(",")).join(" ")}" fill="${fill}"${attrs(o)}/>`;
/** A stroke without a fill. */
export const line = (d, stroke, width, o) =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"${attrs(o)}/>`;
export const group = (content, o) => `<g${attrs(o)}>${[content].flat(Infinity).join("")}</g>`;
export const at = (x, y, content, extra = "") => `<g transform="translate(${n(x)} ${n(y)})${extra ? ` ${extra}` : ""}">${[content].flat(Infinity).join("")}</g>`;

let clips = 0;
/** What is drawn inside a shape only. */
export const clipped = (shape, content) => {
  const id = `k${++clips}`;
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${[content].flat(Infinity).join("")}</g>`;
};
export const resetIds = () => {
  clips = 0;
};

/** Always the same "random" numbers for a picture, so a rebuild gives the same file. */
export const dice = (seed) => {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    between: (lo, hi) => lo + next() * (hi - lo),
    pick: (list) => list[Math.floor(next() * list.length)],
  };
};

export const range = (count, fn) => Array.from({ length: count }, (_, i) => fn(i));

export const svg = (w, h, content, { viewBox = `0 0 ${w} ${h}` } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${n(w)}" height="${n(h)}">${[content].flat(Infinity).join("")}</svg>`;
