import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { Scene } from "../src/components/Scene";
import { COVER_HEIGHT, COVER_KEYS, COVER_WIDTH } from "../src/lib/deck-covers";
import { allParts, lifeSrc, SCENE_LIFE, type LifePart } from "../src/lib/scene-life";

const file = (path: string) => new URL(`../public${path}`, import.meta.url);
const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
const every = COVER_KEYS.flatMap((key) => allParts(SCENE_LIFE[key]).map((part) => ({ key, part, name: `${key}/${part.art ?? part.move ?? "frame"}` })));
const scene = (cover: (typeof COVER_KEYS)[number], eager = false) => render(h(Scene, { cover, class: "cover-card-scene", sizes: "92vw", eager }));

describe("what moves in the scenes", () => {
  it("is something in every one of them", () => {
    for (const key of COVER_KEYS) expect(allParts(SCENE_LIFE[key]).some((part) => part.move), key).toBe(true);
  });

  it("has a small drawing for every part, in the place the table says, and no drawing without a part", () => {
    const drawn = new Set<string>();
    for (const { key, part, name } of every) {
      if (!part.art) continue;
      const src = lifeSrc(key, part.art);
      expect(existsSync(file(src)), src).toBe(true);
      expect(statSync(file(src)).size, src).toBeLessThan(12_000);
      // Drawn in units of the picture and cut to the size of its box (its first place, when it has several).
      const [, w, h2] = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(readFileSync(file(src), "utf8"))!;
      expect(Number(w) / Number(h2), name).toBeCloseTo(part.box[2] / part.box[3], 2);
      drawn.add(`${key}-${part.art}.svg`);
    }
    expect(readdirSync(file("/decks/life/")).sort()).toEqual([...drawn].sort());
  });

  it("stays in the picture: only what passes behind a pane is wider than its frame", () => {
    const inside = (parts: readonly LifePart[], pane: boolean, name: string) => {
      for (const part of parts) {
        const [x, y, w, height] = part.box;
        if (!pane) {
          expect(x >= 0 && x + w <= COVER_WIDTH, `${name}: across`).toBe(true);
          expect(y >= 0 && y + height <= COVER_HEIGHT, `${name}: down`).toBe(true);
        }
        // What repeats needs a whole round more than the window shows.
        if (part.move === "pass") expect(w, name).toBeGreaterThanOrEqual(656 + (part.by as number));
        inside(part.inside ?? [], pane || part.pane !== undefined, `${name}/${part.art ?? part.move ?? "frame"}`);
      }
    };
    for (const key of COVER_KEYS) inside(SCENE_LIFE[key], false, key);
  });

  it("moves with animations that exist, only for people who have not asked for less movement", () => {
    const start = css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .life-steam".replaceAll("\n", css.includes("\r\n") ? "\r\n" : "\n"));
    const moving = css.slice(start, css.indexOf("@keyframes life-", start));
    expect(start).toBeGreaterThan(0);
    for (const { part, name } of every) {
      if (!part.move) continue;
      const rule = new RegExp(`\\.life-${part.move} \\{\\s*animation: ([^;]+);`).exec(moving);
      expect(rule, name).not.toBeNull();
      for (const one of rule![1].split(/, (?=life-)/)) expect(css, name).toContain(`@keyframes ${one.split(" ")[0]} {`);
      // Nowhere else, or it would move for everybody.
      expect(css.split(`animation: ${rule![1]}`).length, name).toBe(2);
    }
  });

  it("only moves and fades (no layout or painting while a list of decks is on the screen)", () => {
    for (const [, name, body] of css.matchAll(/@keyframes (life-[\w-]+) \{([\s\S]*?)\r?\n\}/g)) {
      const props = [...body.matchAll(/^\s+([a-z-]+):/gm)].map((m) => m[1]);
      expect(props.length, name).toBeGreaterThan(0);
      for (const prop of props) expect(["transform", "translate", "opacity", "animation-timing-function"], name).toContain(prop);
    }
  });
});

describe("the scene of a cover", () => {
  it("is the still picture with its parts over it, all decorative", () => {
    const html = scene("fenetre");
    expect(html).toMatch(/^<span class="scene cover-card-scene" data-scene="fenetre" aria-hidden="true">/);
    expect(html).toMatch(/<img class="scene-still" src="\/decks\/covers\/fenetre-640\.webp\?v=2"[^>]* loading="lazy" decoding="async"/);
    // Three puffs of smoke, and the tail with its tip inside.
    expect(html.match(/src="\/decks\/life\/fenetre-puff\.svg\?v=2"/g)).toHaveLength(3);
    expect(html).toMatch(/<span class="life life-sway" style="[^"]*"><img class="life-art" src="\/decks\/life\/fenetre-tail\.svg\?v=2"[^>]*><img class="life life-sway"[^>]*src="\/decks\/life\/fenetre-tip\.svg\?v=2"/);
    expect(html.match(/<img /g)!.length).toBe(html.match(/ alt/g)!.length);
  });

  it("puts each part in its place in shares of the picture, so it fits at any size", () => {
    // [596, 384, 40, 98] of 1280 × 800, rising 30 units of its own 98.
    expect(scene("cafe-matinal")).toContain('style="left:46.563%;top:48%;width:3.125%;height:12.25%;--by:30.612%;animation-duration:5s"');
    // A boat leans round its keel and starts later in its round.
    expect(scene("port")).toMatch(/style="[^"]*transform-origin:49\.474% 94\.652%;--by:1\.07%;animation-duration:5\.2s;animation-delay:-1\.4s"/);
    // The land behind the train window is cut to the window.
    expect(scene("train")).toMatch(/<span class="life life-pane" style="[^"]*border-radius:8\.841%\/13\.81%"/);
  });

  it("waits until it is near the screen in lists, and comes at once on the sign-in pages", () => {
    expect(scene("train")).not.toContain('loading="eager"');
    expect(scene("train", true)).not.toContain('loading="lazy"');
  });
});
