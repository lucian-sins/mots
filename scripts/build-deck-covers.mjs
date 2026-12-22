// Cuts the 8 deck covers and their 8 badges out of the two source sheets:
//   public/decks/covers/<key>.webp   scene, native resolution, square corners (CSS rounds them)
//   public/decks/badges/<key>.webp   square badge with transparent corners
//
// Usage: node scripts/build-deck-covers.mjs <covers-source.png> <badges-source.png> [review-sheet.png]
//
// The sources are not committed. A higher-resolution source with the same layout
// (covers: 2 columns x 4 rows of rounded frames with a caption under each;
// badges: 4 columns x 2 rows, terracotta rounded squares with a caption) can be
// dropped in and re-run: the frames are detected, not hard-coded, and nothing is
// upscaled. Order of both sheets = COVER_KEYS in src/lib/deck-covers.ts.
import sharp from "sharp";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COVER_KEYS, COVER_NAMES } from "../src/lib/deck-covers.ts";

const [coversSrc, badgesSrc, sheetPath] = process.argv.slice(2);
if (!coversSrc || !badgesSrc) {
  console.error("usage: node scripts/build-deck-covers.mjs <covers-source.png> <badges-source.png> [review-sheet.png]");
  process.exit(1);
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const coverDir = join(root, "public", "decks", "covers");
const badgeDir = join(root, "public", "decks", "badges");
mkdirSync(coverDir, { recursive: true });
mkdirSync(badgeDir, { recursive: true });

async function load(path) {
  const { data, info } = await sharp(path).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Median colour of the outer 1% border: the page colour. */
function pageColour({ data, width, height }) {
  const m = Math.max(2, Math.round(Math.min(width, height) * 0.01));
  const px = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x < m || y < m || x >= width - m || y >= height - m) px.push((y * width + x) * 3);
    }
  }
  const med = (c) => px.map((p) => data[p + c]).sort((a, b) => a - b)[px.length >> 1];
  return [med(0), med(1), med(2)];
}

/**
 * Runs of consecutive indexes where `counts[i] >= min`, as [start, end] (inclusive).
 * Runs closer than `maxGap` are merged (a drawing that touches the frame's edges can interrupt it).
 */
function runs(counts, min, minLength, maxGap = 0) {
  const raw = [];
  let start = -1;
  for (let i = 0; i <= counts.length; i++) {
    const on = i < counts.length && counts[i] >= min;
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      if (i - start >= 1) raw.push([start, i - 1]);
      start = -1;
    }
  }
  const out = [];
  for (const run of raw) {
    const last = out[out.length - 1];
    if (last && run[0] - last[1] - 1 <= maxGap) last[1] = run[1];
    else out.push([...run]);
  }
  return out.filter(([a, b]) => b - a + 1 >= minLength);
}

/** Projects a mask over a box onto the x axis and the y axis. */
function project(mask, width, box, extent = false) {
  const [x0, y0, x1, y1] = box;
  const cols = new Array(x1 - x0 + 1).fill(0);
  const rows = new Array(y1 - y0 + 1).fill(0);
  const firstX = new Array(y1 - y0 + 1).fill(Infinity), lastX = new Array(y1 - y0 + 1).fill(-1);
  const firstY = new Array(x1 - x0 + 1).fill(Infinity), lastY = new Array(x1 - x0 + 1).fill(-1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (mask[y * width + x]) {
        cols[x - x0]++;
        rows[y - y0]++;
        firstX[y - y0] = Math.min(firstX[y - y0], x);
        lastX[y - y0] = Math.max(lastX[y - y0], x);
        firstY[x - x0] = Math.min(firstY[x - x0], y);
        lastY[x - x0] = Math.max(lastY[x - x0], y);
      }
    }
  }
  // "extent": how far the mask reaches along the line, so a drawing inside a frame does not open gaps.
  if (extent) {
    return {
      cols: cols.map((c, i) => (c ? lastY[i] - firstY[i] + 1 : 0)),
      rows: rows.map((c, i) => (c ? lastX[i] - firstX[i] + 1 : 0)),
    };
  }
  return { cols, rows };
}

/**
 * Frames of a sheet laid out as a grid: columns first (a frame column is
 * mostly filled over the sheet's height), then rows inside each column.
 * Returns boxes [x0, y0, x1, y1], row-major.
 */
function findGrid(img, mask, nCols, nRows, what, gapFraction = 0) {
  const extent = true;
  const { width, height } = img;
  const whole = project(mask, width, [0, 0, width - 1, height - 1], extent);
  const colRuns = runs(whole.cols, height * 0.12, Math.round(width * 0.05));
  if (colRuns.length !== nCols) throw new Error(`${what}: found ${colRuns.length} columns, expected ${nCols}`);
  const grid = [];
  const perCol = colRuns.map(([cx0, cx1]) => {
    const { rows } = project(mask, width, [cx0, 0, cx1, height - 1], extent);
    const rowRuns = runs(rows, (cx1 - cx0 + 1) * 0.6, Math.round(height * 0.04), Math.round((cx1 - cx0 + 1) * gapFraction));
    if (rowRuns.length !== nRows) throw new Error(`${what}: found ${rowRuns.length} rows in column at x=${cx0}, expected ${nRows}: ${JSON.stringify(rowRuns)}`);
    return rowRuns.map(([ry0, ry1]) => {
      // Tighten the column range to this frame.
      const { cols } = project(mask, width, [cx0, ry0, cx1, ry1], extent);
      const cr = runs(cols, (ry1 - ry0 + 1) * 0.5, 4);
      return [cx0 + cr[0][0], ry0, cx0 + cr[cr.length - 1][1], ry1];
    });
  });
  for (let r = 0; r < nRows; r++) for (let c = 0; c < nCols; c++) grid.push(perCol[c][r]);
  return grid;
}

/**
 * Corner radius of a rounded-rectangle frame, fitted on its four corners: for each row
 * near a corner, how far in from the frame's side the mask starts, compared with a
 * circle of radius R (least squares over R).
 */
function cornerRadius(mask, width, [x0, y0, x1, y1]) {
  const limit = Math.round(Math.min(x1 - x0, y1 - y0) * 0.45);
  const samples = []; // offsets[dy] per corner
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
    const offsets = [];
    for (let dy = 0; dy < limit; dy++) {
      let ox = limit;
      for (let dx = 0; dx < limit; dx++) {
        if (mask[(cy + sy * dy) * width + (cx + sx * dx)]) { ox = dx; break; }
      }
      offsets.push(ox);
    }
    samples.push(offsets);
  }
  let best = 0, bestErr = Infinity;
  for (let R = 1; R <= limit; R += 0.5) {
    let err = 0;
    for (const offsets of samples) {
      for (let dy = 0; dy < limit; dy++) {
        const t = R - dy - 0.5;
        const expected = t > 0 ? R - Math.sqrt(Math.max(0, R * R - t * t)) : 0;
        err += (offsets[dy] - expected) ** 2;
      }
    }
    if (err < bestErr) { bestErr = err; best = R; }
  }
  return best;
}

const webpOptions = { quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true };

// ---- scenes -------------------------------------------------------------

const covers = await load(coversSrc);
{
  const bg = pageColour(covers);
  const mask = new Uint8Array(covers.width * covers.height);
  for (let i = 0; i < mask.length; i++) {
    const d = Math.max(Math.abs(covers.data[i * 3] - bg[0]), Math.abs(covers.data[i * 3 + 1] - bg[1]), Math.abs(covers.data[i * 3 + 2] - bg[2]));
    mask[i] = d > 12 ? 1 : 0;
  }
  covers.frames = findGrid(covers, mask, 2, 4, "covers");
  const sizes = covers.frames.map((f) => [f[2] - f[0] + 1, f[3] - f[1] + 1]);
  const [mw, mh] = [0, 1].map((k) => sizes.map((z) => z[k]).sort((a, b) => a - b)[sizes.length >> 1]);
  if (sizes.some(([w, h]) => Math.abs(w - mw) > 3 || Math.abs(h - mh) > 3)) {
    throw new Error(`covers: frames differ in size (${sizes.map((z) => z.join("x")).join(", ")}); a scene's edge is probably too close to the page colour`);
  }
  covers.mask = mask;
  covers.bg = bg;
}

const sceneBuffers = [];
// One radius for all frames (they share a style): the median of the per-frame fits.
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const sceneRadius = median(covers.frames.map((f) => cornerRadius(covers.mask, covers.width, f)));
for (let n = 0; n < COVER_KEYS.length; n++) {
  const frame = covers.frames[n];
  const radius = sceneRadius;
  // Cut inside the frame: a square corner at inset d stays inside a rounded one when d >= r * (1 - 1/sqrt 2);
  // add a margin for the frame's antialiased edge. CSS rounds the corners again.
  const inset = Math.ceil(radius * 0.3) + 3;
  const left = frame[0] + inset;
  const top = frame[1] + inset;
  const width = frame[2] - frame[0] + 1 - 2 * inset;
  const height = frame[3] - frame[1] + 1 - 2 * inset;
  const buf = await sharp(coversSrc).removeAlpha().extract({ left, top, width, height }).webp(webpOptions).toBuffer();
  // Safety net: no page colour in the four corners of what we cut.
  const raw = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  const at = (x, y) => [0, 1, 2].map((c) => raw.data[(y * raw.info.width + x) * raw.info.channels + c]);
  for (const [x, y] of [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]]) {
    const p = at(x, y);
    if (Math.max(...p.map((v, c) => Math.abs(v - covers.bg[c]))) <= 10) console.warn(`  warning: ${COVER_KEYS[n]} corner (${x},${y}) is close to the page colour`);
  }
  const file = join(coverDir, `${COVER_KEYS[n]}.webp`);
  writeFileSync(file, buf);
  sceneBuffers.push({ buf, width, height });
  console.log(`cover ${COVER_KEYS[n].padEnd(13)} ${width}x${height} (frame ${frame[2] - frame[0] + 1}x${frame[3] - frame[1] + 1}, r=${radius}, inset ${inset})  ${(buf.length / 1024).toFixed(1)} KB`);
}

// ---- badges -------------------------------------------------------------

const badges = await load(badgesSrc);
const badgeBuffers = [];
{
  const mask = new Uint8Array(badges.width * badges.height);
  // Terracotta fill and gold drawing: warm and saturated. Captions and the title are grey, the page is cream.
  for (let i = 0; i < mask.length; i++) {
    const r = badges.data[i * 3], b = badges.data[i * 3 + 2];
    mask[i] = r > 150 && r - b > 70 ? 1 : 0;
  }
  const frames = findGrid(badges, mask, 4, 2, "badges", 0.25);
  const badgeRadius = median(frames.map((f) => cornerRadius(mask, badges.width, f)));
  for (let n = 0; n < COVER_KEYS.length; n++) {
    const f = frames[n];
    const side = Math.min(f[2] - f[0] + 1, f[3] - f[1] + 1) - 2; // one pixel off each edge: no page colour in the antialiased rim
    const left = Math.round((f[0] + f[2] + 1 - side) / 2);
    const top = Math.round((f[1] + f[3] + 1 - side) / 2);
    const radius = Math.max(2, badgeRadius - 1.5);
    const rounded = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}"><rect width="${side}" height="${side}" rx="${radius}" ry="${radius}" fill="#fff"/></svg>`);
    const buf = await sharp(badgesSrc)
      .extract({ left, top, width: side, height: side })
      .ensureAlpha()
      .composite([{ input: rounded, blend: "dest-in" }])
      .webp(webpOptions)
      .toBuffer();
    writeFileSync(join(badgeDir, `${COVER_KEYS[n]}.webp`), buf);
    badgeBuffers.push(buf);
    console.log(`badge ${COVER_KEYS[n].padEnd(13)} ${side}x${side} (r=${radius})  ${(buf.length / 1024).toFixed(1)} KB`);
  }
}

// ---- review sheet -------------------------------------------------------
// The cards as the app draws them (src/styles/global.css, `.cover-card`): cream panel with an
// elliptical right edge over the scene (object-fit: cover, anchored right), the badge at the top
// left, then name, language pair + count and status. The app has no dark mode, so there is one theme.
// The text uses a generic serif / sans: the app's own fonts are not available to this renderer, so
// compare the layout, not the typography. The badges alone follow at 48 and 32 px.
if (sheetPath) {
  const CREAM = "#f3eee3", INK = "#1e1b16", SOFT = "#5c564c", ACCENT = "#c4553d";
  const CARD_W = 520, CARD_H = 168, GAP = 20, PAD = 24, COLS = 2;
  const SCENE_SHARE = 0.46; // visible scene width / card width
  const ARC = 40; // how far the panel's edge bulges to the right
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const names = {
    "cafe-matinal": "Café y conversación", bibliotheque: "Verbes du quotidien", fenetre: "Vue sur les toits",
    marche: "Au marché", jardin: "Promenade au jardin", bouquinistes: "Les quais", atelier: "Écrire en français", train: "Voyage en train",
  };
  const cards = [];
  const rows = Math.ceil(COVER_KEYS.length / COLS);
  const W = PAD * 2 + COLS * CARD_W + (COLS - 1) * GAP;
  const stripH = 48 + 20 + 16;
  const H = PAD * 2 + rows * CARD_H + (rows - 1) * GAP + 28 + stripH;
  const composites = [];
  for (let n = 0; n < COVER_KEYS.length; n++) {
    const x = PAD + (n % COLS) * (CARD_W + GAP);
    const y = PAD + Math.floor(n / COLS) * (CARD_H + GAP);
    // Scene: cover-fit into the card, anchored right; the panel hides its left part.
    const scene = await sharp(sceneBuffers[n].buf).resize(CARD_W, CARD_H, { fit: "cover", position: "right" }).png().toBuffer();
    const sceneLeft = Math.round(CARD_W * (1 - SCENE_SHARE));
    const panelW = sceneLeft + ARC;
    const badge = await sharp(badgeBuffers[n]).resize(44, 44).png().toBuffer();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}">
      <defs><clipPath id="c"><rect width="${CARD_W}" height="${CARD_H}" rx="18"/></clipPath></defs>
      <g clip-path="url(#c)">
        <path d="M0 0H${panelW - ARC}A${ARC} ${CARD_H / 2} 0 0 1 ${panelW - ARC} ${CARD_H}H0Z" fill="${CREAM}"/>
        <text x="20" y="${CARD_H - 62}" font-family="Georgia, serif" font-size="21" font-weight="600" fill="${INK}">${esc(names[COVER_KEYS[n]])}</text>
        <text x="20" y="${CARD_H - 38}" font-family="Arial, sans-serif" font-size="12.5" fill="${INK}">FR → ES · 48 cartes</text>
        <text x="20" y="${CARD_H - 18}" font-family="Arial, sans-serif" font-size="12.5" fill="${ACCENT}">8 nouvelles · 2 à revoir</text>
        <text x="${CARD_W - 12}" y="${CARD_H - 10}" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="#fff" opacity="0.85">${esc(COVER_NAMES[COVER_KEYS[n]])}</text>
      </g>
      <rect x="0.5" y="0.5" width="${CARD_W - 1}" height="${CARD_H - 1}" rx="17.5" fill="none" stroke="#1e1b16" stroke-opacity="0.12"/>
    </svg>`;
    // Scene under the panel: crop the scene to its visible part, then draw the panel's arc over it.
    const roundedCard = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CARD_W}" height="${CARD_H}"><rect width="${CARD_W}" height="${CARD_H}" rx="18" fill="#fff"/></svg>`);
    const card = await sharp({ create: { width: CARD_W, height: CARD_H, channels: 4, background: CREAM } })
      .composite([
        { input: scene, left: 0, top: 0 },
        { input: Buffer.from(svg), left: 0, top: 0 },
        { input: badge, left: 20, top: 16 },
      ])
      .png()
      .toBuffer()
      .then((flat) => sharp(flat).composite([{ input: roundedCard, blend: "dest-in" }]).png().toBuffer());
    composites.push({ input: card, left: x, top: y });
    cards.push(card);
  }
  const stripTop = PAD + rows * CARD_H + (rows - 1) * GAP + 28;
  for (let n = 0; n < COVER_KEYS.length; n++) {
    composites.push({ input: await sharp(badgeBuffers[n]).resize(48, 48).png().toBuffer(), left: PAD + n * 64, top: stripTop });
    composites.push({ input: await sharp(badgeBuffers[n]).resize(32, 32).png().toBuffer(), left: PAD + COVER_KEYS.length * 64 + 24 + n * 44, top: stripTop + 8 });
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: "#faf7f1" } }).composite(composites).png().toFile(sheetPath);
  console.log("sheet", sheetPath);
}
