// Draws every picture of the app from code (scripts/art/) into public/:
//   decks/covers/<key>.webp (1280 px) and <key>-640.webp   the scenes of the deck cards
//   decks/badges/<key>.webp                                the badge of each scene
//   decks/papers/<key>.svg                                 the pattern behind a deck on wide screens
//   decks/life/<key>-<part>.svg                            what moves in each scene (src/lib/scene-life.ts)
//   icons/set/<key>.webp                                   the icons for groups, classes and decks
//   icons/kiosk/<key>.webp, stand-<language>.webp          the ready-made decks of the kiosk and the stand itself
//   favicon.svg, icon-*.png, apple-touch-icon.png          the logo (src/lib/logo.ts)
//
// Usage: node scripts/build-art.mjs
// After changing a picture, raise VERSION in public/sw.js: the app keeps these files on the device.
import sharp from "sharp";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COVER_HEIGHT, COVER_KEYS, COVER_WIDTH } from "../src/lib/deck-covers.ts";
import { ICON_SET_KEYS } from "../src/lib/icon-set.ts";
import { logoMark } from "../src/lib/logo.ts";
import { allParts, SCENE_LIFE } from "../src/lib/scene-life.ts";
import { BADGES } from "./art/badges.mjs";
import { ICONS } from "./art/icons.mjs";
import { KIOSKS, KIOSK_ICONS } from "./art/kiosk.mjs";
import { resetIds, svg } from "./art/kit.mjs";
import { LIFE } from "./art/life.mjs";
import { PAPERS } from "./art/papers.mjs";
import { SCENES } from "./art/scenes.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "public");
const folder = (...parts) => {
  const dir = join(root, ...parts);
  mkdirSync(dir, { recursive: true });
  return dir;
};
/** Rasters at exactly `width` px: the drawing is scaled before it becomes pixels, so edges stay sharp. */
const raster = (text, size, width) => sharp(Buffer.from(text), { density: (72 * width) / size }).resize({ width });
const draw = (parts, key, w, h) => {
  if (!parts[key]) throw new Error(`nothing drawn for ${key}`);
  resetIds();
  return svg(w, h, parts[key]());
};

const covers = folder("decks", "covers");
const badges = folder("decks", "badges");
const papers = folder("decks", "papers");
const life = folder("decks", "life");
const icons = folder("icons", "set");
const kiosk = folder("icons", "kiosk");

/** Every drawing of a scene that moves, with the place in the picture it is drawn at (its first box). */
const moving = (key) => new Map(allParts(SCENE_LIFE[key]).filter((part) => part.art).reverse().map((part) => [part.art, part.box]));
for (const file of readdirSync(life)) rmSync(join(life, file));

for (const key of COVER_KEYS) {
  const scene = draw(SCENES, key, COVER_WIDTH, COVER_HEIGHT);
  await raster(scene, COVER_WIDTH, COVER_WIDTH).removeAlpha().webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(join(covers, `${key}.webp`));
  await raster(scene, COVER_WIDTH, 640).removeAlpha().webp({ quality: 90, effort: 6, smartSubsample: true }).toFile(join(covers, `${key}-640.webp`));
  await raster(draw(BADGES, key, 64, 64), 64, 192).webp({ lossless: true, effort: 6 }).toFile(join(badges, `${key}.webp`));
  writeFileSync(join(papers, `${key}.svg`), draw(PAPERS, key, 144, 144));
  for (const [art, [x, y, w, h]] of moving(key)) {
    if (!LIFE[key]?.[art]) throw new Error(`nothing drawn for ${key}/${art}`);
    resetIds();
    writeFileSync(join(life, `${key}-${art}.svg`), svg(w, h, LIFE[key][art](), { viewBox: `${x} ${y} ${w} ${h}` }));
  }
}
for (const key of ICON_SET_KEYS) await raster(draw(ICONS, key, 64, 64), 64, 160).webp({ lossless: true, effort: 6 }).toFile(join(icons, `${key}.webp`));
for (const key of Object.keys(KIOSK_ICONS)) await raster(draw(KIOSK_ICONS, key, 64, 64), 64, 192).webp({ lossless: true, effort: 6 }).toFile(join(kiosk, `${key}.webp`));
for (const lang of Object.keys(KIOSKS)) await raster(draw(KIOSKS, lang, 120, 104), 120, 360).webp({ lossless: true, effort: 6 }).toFile(join(kiosk, `stand-${lang}.webp`));

// The logo. The tab icon lies on whatever colour the browser has; the app icons lie on the app's paper.
const PAPER = "#faf7f1";
writeFileSync(join(root, "favicon.svg"), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none">${logoMark("#fbf7ef")}</svg>`);
/** The logo on a square of paper, taking `share` of its width. */
const onPaper = (share) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200"><rect width="200" height="200" fill="${PAPER}"/><g transform="translate(100 100) scale(${share}) translate(-100 -100)">${logoMark(PAPER)}</g></svg>`;
for (const [name, size, share] of [["icon-192", 192, 0.8], ["icon-512", 512, 0.8], ["icon-maskable-512", 512, 0.62], ["apple-touch-icon", 180, 0.76]])
  await raster(onPaper(share), 200, size).png({ palette: true, compressionLevel: 9 }).toFile(join(root, `${name}.png`));

console.log("done");
