import { readFileSync } from "node:fs";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LookBack } from "../src/components/play/look-back";
import { SessionEyebrow } from "../src/components/play/SessionBar";
import { CardTable, Table } from "../src/components/play/table";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { earlierCards, stopwatch } from "../src/lib/look-back";
import { asideClear, asidePose, belowPose, carryOn, offTable } from "../src/lib/moves";
import { SWIPE_PX, follow, heading, lean, letGo, pushedTo, speedAt, take } from "../src/lib/swipe";
import { BACK_LAND_MS } from "../src/lib/timeline";

/** A finger that goes through `path` ([x, ms]) from 0 at time 0. */
function pushed(...path: [x: number, ms: number][]) {
  const push = take(100, 0);
  const felt = path.map(([x, ms]) => follow(push, 100 + x, ms));
  return { push, felt };
}

describe("a card that is pushed with a finger", () => {
  it("counts beyond a certain way, to either side", () => {
    expect([pushedTo(-SWIPE_PX - 1), pushedTo(-SWIPE_PX), pushedTo(0), pushedTo(SWIPE_PX), pushedTo(SWIPE_PX + 1)]).toEqual([-1, 0, 0, 0, 1]);
    // Slowly, and at rest before it is let go.
    expect(letGo(pushed([60, 300], [120, 600]).push, 1000)).toBe(1);
    expect(letGo(pushed([-60, 300], [-120, 600]).push, 1000)).toBe(-1);
    expect(letGo(pushed([40, 300], [70, 600]).push, 1000)).toBe(0);
  });

  it("a short flick counts too, but not once the finger has stopped, nor when it was only a tremble", () => {
    const flick = () => pushed([20, 16], [45, 32]).push;
    expect(letGo(flick(), 40)).toBe(1);
    expect(letGo(flick(), 200)).toBe(0);
    expect(letGo(pushed([-10, 8], [-20, 16]).push, 20)).toBe(0);
    // Out to the right and quickly back: it is let go on its way home.
    expect(letGo(pushed([60, 60], [30, 76]).push, 80)).toBe(0);
  });

  it("is let go at the speed the finger had, or at none once it has rested", () => {
    const { push } = pushed([-30, 20], [-60, 40], [-90, 60]);
    expect(speedAt(push, 64)).toBeCloseTo(-1.5, 1);
    expect(speedAt(push, 160)).toBe(0);
  });

  it("is felt once, when it starts to count", () => {
    expect(pushed([50, 50], [90, 90], [130, 130], [60, 200], [95, 240]).felt).toEqual([false, true, false, false, true]);
  });

  it("is told apart from a page that is scrolled", () => {
    expect(heading(6, 5, 10)).toBe("");
    expect(heading(14, 6, 10)).toBe("side");
    expect(heading(-14, 6, 10)).toBe("side");
    expect(heading(7, 15, 10)).toBe("page");
    expect(heading(12, 12, 10)).toBe("page");
    // A mouse has further to go before a click becomes a push.
    expect(heading(12, 0, 16)).toBe("");
  });

  it("gives way a little where there is nothing to see", () => {
    expect(lean(0)).toBe(0);
    expect(lean(-200)).toBe(-lean(200));
    expect(lean(40)).toBeGreaterThan(5);
    expect(lean(2000)).toBeLessThanOrEqual(28);
    expect(lean(120) - lean(60)).toBeLessThan(lean(60));
  });
});

describe("looking back changes nothing and gives nothing away", () => {
  const card = (n: number, ...ids: string[]) => ({ n, ids });

  it("the earlier card of a word that is asked again stays away until it is answered", () => {
    const solved = [card(1, "chat"), card(2, "chien"), card(3, "loup")];
    expect(earlierCards(solved, "chien").map(({ n }) => n)).toEqual([1, 3]);
    expect(earlierCards(solved, "ours").map(({ n }) => n)).toEqual([1, 2, 3]);
    expect(earlierCards(solved, "").map(({ n }) => n)).toEqual([1, 2, 3]);
    expect(earlierCards([card(1, "chat", "chien")], "chien")).toEqual([]);
  });

  it("the clock of an answer stands still meanwhile", () => {
    let time = 1_000;
    const clock = stopwatch(() => time);
    const from = clock.now();
    time += 2_000;
    clock.stop();
    time += 30_000;
    expect(clock.now() - from).toBe(2_000);
    // Further back, or stopped twice: it is one absence.
    clock.stop();
    time += 5_000;
    clock.go();
    time += 1_500;
    expect(clock.now() - from).toBe(3_500);
    clock.go();
    clock.stop();
    time += 100;
    clock.go();
    expect(clock.now() - from).toBe(3_500);
  });
});

describe("an earlier card on its way", () => {
  it("lies where it belongs, or is off the table", () => {
    expect(asidePose(0, 392)).toBe("translate(0.0px, 0.0px) rotate(0.00deg) scale(1)");
    expect(asidePose(1, 392)).toBe("translate(-392.0px, 16.0px) rotate(-7.00deg) scale(1)");
    expect(belowPose(0)).toBe("translateY(0.00px) scaleX(1.0000)");
    // Off a phone: past the edge of the screen. Off a wide page: just beside its place.
    expect(offTable({ right: 370, width: 350 })).toBe(392);
    expect(offTable({ right: 940, width: 600 })).toBe(672);
    expect([asideClear(0), asideClear(0.5), asideClear(1)]).toEqual([1, 1, 0]);
  });

  it("goes under just where the pile shows its first edge", () => {
    const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
    const edge = /\.card-place::before \{\s*display: block;\s*transform: translateY\((\d+)px\) scaleX\(([\d.]+)\);/.exec(css);
    expect(belowPose(1)).toBe(`translateY(${Number(edge?.[1]).toFixed(2)}px) scaleX(${Number(edge?.[2]).toFixed(4)})`);
  });

  it("can be pulled in from the edge of the screen, where a thumb begins", () => {
    const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
    const margin = /\.app-shell-immersive \.app-main \{[^}]*padding: calc\([^;]*\) ([\d.]+rem) env/.exec(css)?.[1];
    expect(margin).toBeTruthy();
    expect(/\.card-table::before \{[^}]*inset: 0 -([\d.]+rem);/.exec(css)?.[1]).toBe(margin);
  });

  it("goes on at the speed of the finger that let it go", () => {
    /** Pixels per millisecond at the very start of a way of `px`. */
    const starts = (px: number, { ms, easing }: { ms: number; easing: string }) => {
      const [x, y] = easing.replace("cubic-bezier(", "").split(",").map(Number);
      return ((y / x) * px) / ms;
    };
    for (const stays of [true, false]) {
      for (const speed of [0.6, 1, 1.5]) expect(starts(200, carryOn(200, speed, BACK_LAND_MS, stays)), `${speed} ${stays}`).toBeCloseTo(speed, 1);
    }
  });

  it("neither crawls after a slow finger nor flies off after a fast one", () => {
    expect(carryOn(200, 0, BACK_LAND_MS, true).ms).toBe(BACK_LAND_MS);
    expect(carryOn(200, 0.2, BACK_LAND_MS, true).ms).toBe(BACK_LAND_MS);
    expect(carryOn(200, 30, BACK_LAND_MS, true).ms).toBe(BACK_LAND_MS / 2);
    // Even with nothing left of its way.
    for (const speed of [0, 2]) expect(carryOn(0, speed, 150, true).easing).toMatch(/^cubic-bezier\(0\.3, \d\.\d{3}, 0\.35, 1\)$/);
    expect(carryOn(0, 2, 150, true).ms).toBe(75);
  });

  it("has a layer of its own on a touch screen, so that a phone need not draw it again for every step", () => {
    const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
    const touch = /@media \(pointer: coarse\) \{\s*\.card-place > \.game-card,\s*\.swipe-card \{([^}]*)\}/.exec(css)?.[1];
    expect(touch).toContain("will-change: transform");
  });
});

describe("the moment a move starts", () => {
  afterEach(() => void vi.unstubAllGlobals());

  it("is when its first picture can be there: later on a slow device, never by much", () => {
    let time = 1_000;
    let shown = () => {};
    vi.stubGlobal("performance", { now: () => time });
    vi.stubGlobal("requestAnimationFrame", (run: () => void) => ((shown = run), 0));
    const table = new Table();
    /** How long a move waits, on a page that needs `ms` for its next picture. */
    const waits = (ms: number, what?: "card" | "look") => {
      const wait = table.begin(what) - time;
      time += ms;
      shown();
      return wait;
    };
    expect(waits(8)).toBe(0);
    expect(waits(8)).toBe(0);
    expect(waits(60)).toBe(0);
    expect(waits(60)).toBeGreaterThan(20);
    for (let i = 0; i < 8; i++) waits(60);
    expect(waits(60)).toBeCloseTo(48, 0);
    // A new card is more work than one that is there already: each has its own measure.
    expect(waits(8, "look")).toBe(0);
    for (let i = 0; i < 8; i++) waits(200);
    expect(waits(200)).toBeLessThanOrEqual(70);
    // The page was in the background: that says nothing about the device.
    for (let i = 0; i < 12; i++) waits(8);
    waits(20_000);
    expect(waits(8)).toBeLessThan(1);
  });
});

describe("the table", () => {
  const earlier = [1, 2, 3].map((n) => ({ n, ids: [`c${n}`], face: () => h("div", { class: "game-card" }, `solved ${n}`) }));
  const look = (view: number, made: readonly number[]) => ({ view, made, earlier, saying: false, labels: { previous: "Anterior", next: "Siguiente" }, hand: {}, back() {}, on() {} }) as unknown as LookBack;
  /** The layers from first to last: [where it is, its pile, what it says, whether it can be used]. */
  const layers = (view: number, made: readonly number[] = [], pile = 5) =>
    [...renderToString(h(CardTable, { table: new Table(), pile, look: look(view, made) }, h("form", {}, "in play"))).matchAll(/<div class="card-layer([^>]*)>(.*?)(?=<div class="card-(?:layer|ghosts))/gs)].map(([, attributes, html]) => ({
      at: /data-at="([^"]*)"/.exec(attributes)?.[1] ?? "",
      pile: Number(/data-pile="(\d)"/.exec(attributes)?.[1]),
      says: /in play|solved \d/.exec(html)?.[0],
      usable: !/\binert\b/.test(attributes),
      off: /<button[^>]*disabled/.test(html),
    }));

  it("the card in play is first and alone until an earlier one is looked at", () => {
    expect(layers(0)).toEqual([{ at: "here", pile: 2, says: "in play", usable: true, off: false }]);
  });

  it("only the card in view can be used; the others wait", () => {
    expect(layers(1)).toEqual([
      { at: "", pile: 2, says: "in play", usable: false, off: false },
      { at: "here", pile: 2, says: "solved 3", usable: true, off: false },
    ]);
    // Behind the first card there is nothing.
    expect(layers(3).at(-1)).toMatchObject({ at: "here", says: "solved 1", off: true });
  });

  it("the cards beside the one in view are made ahead, and wait where nobody sees or reaches them", () => {
    const placed = (view: number, made: readonly number[]) => layers(view, made).map(({ at, says, usable }) => [at, says, usable]);
    expect(placed(0, [3])).toEqual([["here", "in play", true], ["", "solved 3", false]]);
    expect(placed(2, [1, 2, 3])).toEqual([["", "in play", false], ["", "solved 1", false], ["here", "solved 2", true], ["", "solved 3", false]]);
    // The one in view is there even before anything was made ahead.
    expect(placed(2, [3])).toEqual([["", "in play", false], ["here", "solved 2", true], ["", "solved 3", false]]);
    const css = readFileSync(new URL("../src/styles/global.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.card-layer\[data-at=""\]:not\(\[data-moves\]\),[^{]*\{\s*visibility: hidden;/);
  });

  it("the pile under an earlier card is one card higher: the card in play lies on it", () => {
    expect(layers(1, [], 0).map(({ pile }) => pile)).toEqual([0, 1]);
    expect(layers(2, [], 0).at(-1)?.pile).toBe(2);
  });
});

describe("the line above the card", () => {
  it.each([["es", es, "Ver la tarjeta anterior", "3 de 20"], ["en", en, "See the previous card", "3 of 20"]] as const)("%s: the arrow is there when there is a card to go back to", (_, dict, label, place) => {
    const line = (back?: () => void) => renderToString(h(SessionEyebrow, { title: "Top 100", place, back, backLabel: dict.shell.lookBack }));
    expect(line()).not.toContain("<button");
    expect(line(() => undefined)).toContain(`aria-label="${label}"`);
    expect(line()).toContain(place);
    expect(dict.shell.previousCard && dict.shell.nextCard).toBeTruthy();
  });
});
