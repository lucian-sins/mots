// Builds the deck cover scenes from full-size originals (one image per cover):
//   public/decks/covers/<key>.webp      1280 px wide (deck page header, high-DPI cards)
//   public/decks/covers/<key>-640.webp   640 px wide (deck list cards)
//
// Usage: node scripts/build-deck-covers-hd.mjs <dir with <key>.png|.jpg|.webp>
//
// The originals are not committed. Keys = COVER_KEYS in src/lib/deck-covers.ts.
// Nothing is upscaled; badges still come from scripts/build-deck-covers.mjs.
import sharp from "sharp";
import { existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { COVER_KEYS } from "../src/lib/deck-covers.ts";

const [srcDir] = process.argv.slice(2);
if (!srcDir) {
  console.error("usage: node scripts/build-deck-covers-hd.mjs <dir with <key>.png>");
  process.exit(1);
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public", "decks", "covers");
mkdirSync(outDir, { recursive: true });

for (const key of COVER_KEYS) {
  const src = ["png", "jpg", "jpeg", "webp"].map((ext) => join(srcDir, `${key}.${ext}`)).find((p) => existsSync(p));
  if (!src) throw new Error(`missing original for ${key}`);
  for (const [suffix, width, quality] of [["", 1280, 74], ["-640", 640, 82]]) {
    const out = join(outDir, `${key}${suffix}.webp`);
    await sharp(src).removeAlpha().resize({ width, withoutEnlargement: true }).webp({ quality, effort: 6, smartSubsample: true }).toFile(out);
    console.log(`${key}${suffix}.webp ${Math.round(statSync(out).size / 1024)} KB`);
  }
}
