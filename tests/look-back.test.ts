import { readFileSync } from "node:fs";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import type { LookBack } from "../src/components/play/look-back";
import { SessionEyebrow } from "../src/components/play/SessionBar";
import { CardTable, Table } from "../src/components/play/table";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { earlierCards, stopwatch } from "../src/lib/look-back";
import { asideClear, asidePose, backLands, belowPose, offTable } from "../src/lib/moves";
import { SWIPE_PX, follow, heading, lean, letGo, pushedTo, take } from "../src/lib/swipe";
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

  it("lands sooner the further the finger has brought it", () => {
    expect(backLands(1)).toBe(BACK_LAND_MS);
    expect(backLands(0.5)).toBeLessThan(BACK_LAND_MS);
    expect(backLands(0)).toBeGreaterThan(60);
  });
});

describe("the table", () => {
  const earlier = [1, 2, 3].map((n) => ({ n, ids: [`c${n}`], face: () => h("div", { class: "game-card" }, `solved ${n}`) }));
  const look = (view: number, coming: -1 | 0 | 1 = 0) => ({ view, coming, earlier, saying: false, labels: { previous: "Anterior", next: "Siguiente" }, hand: {}, back() {}, on() {} }) as unknown as LookBack;
  /** The layers from first to last: [where it is, its pile, what it says, whether it can be used]. */
  const layers = (view: number, coming?: -1 | 0 | 1, pile = 5) =>
    [...renderToString(h(CardTable, { table: new Table(), pile, look: look(view, coming) }, h("form", {}, "in play"))).matchAll(/<div class="card-layer([^>]*)>(.*?)(?=<div class="card-(?:layer|ghosts))/gs)].map(([, attributes, html]) => ({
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

  it("a finger brings the card before from the side, or uncovers the one after", () => {
    expect(layers(0, 1).map(({ at, says }) => [at, says])).toEqual([["here", "in play"], ["before", "solved 3"]]);
    expect(layers(2, 1).map(({ at, says }) => [at, says])).toEqual([["", "in play"], ["before", "solved 1"], ["here", "solved 2"]]);
    expect(layers(2, -1).map(({ at, says, pile }) => [at, says, pile])).toEqual([["", "in play", 2], ["here", "solved 2", 0], ["after", "solved 3", 2]]);
    expect(layers(1, -1).map(({ at, says, usable }) => [at, says, usable])).toEqual([["after", "in play", false], ["here", "solved 3", true]]);
  });

  it("the pile under an earlier card is one card higher: the card in play lies on it", () => {
    expect(layers(1, 0, 0).map(({ pile }) => pile)).toEqual([0, 1]);
    expect(layers(2, 0, 0).at(-1)?.pile).toBe(2);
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
