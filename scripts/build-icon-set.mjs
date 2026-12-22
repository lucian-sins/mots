// Cuts the 16 illustrated icons out of the 4x4 source sheet into public/icons/set/<key>.webp.
// Usage: node scripts/build-icon-set.mjs <path-to-icon-set-source.png> [contact-sheet.png]
// The source (1024x1024, cream background, rounded-square frames) is not committed.
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const KEYS = [
  "book-open", "books", "pen", "croissant",
  "coffee", "baguette", "beret", "bubbles",
  "globe", "bicycle", "cafe", "bulb",
  "sparkles", "headphones", "glasses", "map",
];
const OUT = 160; // displayed at up to ~64 px
const PAD = 10; // even padding inside the square canvas
const TOL = 34; // max channel distance from the background colour that still counts as background

const src = process.argv[2];
if (!src) {
  console.error("usage: node scripts/build-icon-set.mjs <source.png> [contact-sheet.png]");
  process.exit(1);
}
const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons", "set");
mkdirSync(outDir, { recursive: true });

const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W = info.width;

// Frames: 4x4 grid; cell pitch and offset measured from the sheet.
const FRAME0 = 68, FRAME_SIZE = 196, STEP = 231.3;
const INSET = 16; // cut well inside the frame line

function cutTile(col, row) {
  const x0 = Math.round(FRAME0 + col * STEP + INSET);
  const y0 = Math.round(FRAME0 + row * STEP + INSET);
  const s = FRAME_SIZE - 2 * INSET;
  const buf = Buffer.alloc(s * s * 4);
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const si = ((y0 + y) * W + (x0 + x)) * 3;
      const di = (y * s + x) * 4;
      buf[di] = data[si]; buf[di + 1] = data[si + 1]; buf[di + 2] = data[si + 2]; buf[di + 3] = 255;
    }
  }
  return { buf, s };
}

function removeBackground(buf, s) {
  // Background colour: median of the border pixels.
  const border = [];
  for (let i = 0; i < s; i++) for (const [x, y] of [[i, 0], [i, s - 1], [0, i], [s - 1, i]]) border.push((y * s + x) * 4);
  const med = (c) => border.map((p) => buf[p + c]).sort((a, b) => a - b)[border.length >> 1];
  const bg = [med(0), med(1), med(2)];
  const isBg = (p) => Math.max(Math.abs(buf[p] - bg[0]), Math.abs(buf[p + 1] - bg[1]), Math.abs(buf[p + 2] - bg[2])) <= TOL;
  const mask = new Uint8Array(s * s); // 1 = background (reached from the edge)
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= s || y >= s) return;
    const i = y * s + x;
    if (mask[i] || !isBg(i * 4)) return;
    mask[i] = 1; stack.push(i);
  };
  for (let i = 0; i < s; i++) { push(i, 0); push(i, s - 1); push(0, i); push(s - 1, i); }
  while (stack.length) {
    const i = stack.pop(), x = i % s, y = (i / s) | 0;
    push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1);
  }
  // Alpha: 255 for foreground. Grow the background 1px so the cream blended into
  // antialiased edge pixels goes too, then soften the edge a little.
  const grown = new Uint8Array(mask);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    if (mask[y * s + x]) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < s && ny < s && mask[ny * s + nx]) { grown[y * s + x] = 1; break; }
    }
  }
  const alpha = Buffer.alloc(s * s);
  for (let i = 0; i < s * s; i++) alpha[i] = grown[i] ? 0 : 255;
  return alpha;
}

const tiles = [];
for (let n = 0; n < 16; n++) {
  const { buf, s } = cutTile(n % 4, (n / 4) | 0);
  const alpha = removeBackground(buf, s);
  const soft = await sharp(alpha, { raw: { width: s, height: s, channels: 1 } }).blur(0.6).toColourspace("b-w").raw().toBuffer({ resolveWithObject: true }).then((r) => { if (r.info.channels !== 1) throw new Error("channels " + r.info.channels); return r.data; });
  for (let i = 0; i < s * s; i++) buf[i * 4 + 3] = soft[i];
  // Drop specks: keep only what trims to a sensible box.
  const img = sharp(buf, { raw: { width: s, height: s, channels: 4 } });
  const trimmed = await img.png().toBuffer();
  const t = await sharp(trimmed).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 }).toBuffer();
  const webp = await sharp(t)
    .resize(OUT - 2 * PAD, OUT - 2 * PAD, { fit: "inside", kernel: "lanczos3" })
    .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .toBuffer()
    .then(async (b) => {
      // Centre exactly on a square canvas.
      const m = await sharp(b).metadata();
      return sharp({ create: { width: OUT, height: OUT, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: b, left: Math.round((OUT - m.width) / 2), top: Math.round((OUT - m.height) / 2) }])
        .webp({ quality: 88, alphaQuality: 90, effort: 6 })
        .toBuffer();
    });
  const file = join(outDir, `${KEYS[n]}.webp`);
  await sharp(webp).toFile(file);
  tiles.push({ key: KEYS[n], webp, bytes: webp.length });
  console.log(`${KEYS[n].padEnd(10)} ${(webp.length / 1024).toFixed(1)} KB`);
}

// Contact sheet: all 16 on light, dark and each deck colour.
const sheetPath = process.argv[3];
if (sheetPath) {
  const DECK = ["#f3e7dc", "#1f1a17", "#c8553d", "#3d7a5a", "#d9a441", "#4a6fa5", "#8b5e9b", "#d9728a", "#5aa5a0", "#8a7f74"];
  const CELL = 80, GAP = 4, rowW = 16 * (CELL + GAP);
  const composites = [];
  DECK.forEach((color, r) => {
    composites.push({
      input: { create: { width: rowW, height: CELL + GAP, channels: 3, background: color } },
      left: 0, top: r * (CELL + GAP),
    });
  });
  for (let r = 0; r < DECK.length; r++) {
    for (let c = 0; c < 16; c++) {
      const small = await sharp(tiles[c].webp).resize(CELL - 8, CELL - 8).toBuffer();
      composites.push({ input: small, left: c * (CELL + GAP) + 4, top: r * (CELL + GAP) + 6 });
    }
  }
  await sharp({ create: { width: rowW, height: DECK.length * (CELL + GAP), channels: 3, background: "#ffffff" } })
    .composite(composites).png().toFile(sheetPath);
  console.log("sheet", sheetPath);
}
