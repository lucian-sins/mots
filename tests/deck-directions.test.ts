import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import NewDeckSheet from "../src/components/NewDeckSheet";
import { DeckDirection } from "../src/components/DeckDirection";
import { DIRECTION_TILES, directionOf, flipMode } from "../src/components/deck-directions";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { MODE_LANGS, MODES } from "../src/lib/lang";

describe("new-deck direction tiles", () => {
  it("has the four French directions with their flags and labels", () => {
    expect(DIRECTION_TILES.map((d) => d.mode).sort()).toEqual([...MODES].sort());
    expect(DIRECTION_TILES.map((d) => d.mode)).toEqual(["esfr", "fres", "enfr", "fren"]);
    for (const tile of DIRECTION_TILES) {
      expect({ from: tile.from, to: tile.to }).toEqual({
        from: MODE_LANGS[tile.mode].source,
        to: MODE_LANGS[tile.mode].target,
      });
      for (const dict of [es, en]) {
        expect(dict.deckUi[tile.hint].trim().length).toBeGreaterThan(3);
      }
    }
    expect(DIRECTION_TILES.find((d) => d.mode === "fren")).toMatchObject({ from: "fr", to: "en" });
    expect(DIRECTION_TILES.find((d) => d.mode === "enfr")).toMatchObject({ from: "en", to: "fr" });
  });

  it("flips a direction to the other way round within the same pair of languages", () => {
    expect(flipMode("esfr")).toBe("fres");
    expect(flipMode("fres")).toBe("esfr");
    expect(flipMode("enfr")).toBe("fren");
    expect(flipMode("fren")).toBe("enfr");
    for (const mode of MODES) expect(flipMode(flipMode(mode))).toBe(mode);
    expect(directionOf("esfr")).toMatchObject({ from: "es", to: "fr" });
  });

  it("shows one row for the direction, with a switch button and the hint", () => {
    const html = render(h(DeckDirection, { mode: "esfr", onChange: () => {}, labels: es.deckUi }));
    expect(html).toContain("Español");
    expect(html).toContain("Français");
    expect(html.indexOf("Español")).toBeLessThan(html.indexOf("Français"));
    expect(html).toContain(es.deckUi.dirEsFrHint);
    expect(html).not.toContain(es.deckUi.dirFrEsHint);
    expect(html).toContain(`aria-label="${es.deckUi.switchDirection}"`);
    expect(html).toContain('aria-pressed="false"');
    const flipped = render(h(DeckDirection, { mode: "fres", onChange: () => {}, labels: es.deckUi }));
    expect(flipped.indexOf("Français")).toBeLessThan(flipped.indexOf("Español"));
    expect(flipped).toContain(es.deckUi.dirFrEsHint);
    expect(flipped).toContain('aria-pressed="true"');
  });

  it("the new-deck sheet offers one direction row, no cover picker and a switch for typing", () => {
    const html = render(
      h(NewDeckSheet, {
        labels: en.deckUi,
        deckLabels: en.deck,
        articleLabels: en.articles,
        closeLabel: en.ui.close,
        defaultMode: "enfr",
        openLabel: en.shell.newShort,
        articlesLabel: en.dashboard.articles,
      }),
    );
    expect(html).toContain("English");
    expect(html).toContain(en.deckUi.dirEnFrHint);
    expect(html).not.toContain(en.deckUi.dirEsFrHint);
    expect(html).not.toContain("cover-pick");
    expect(html).not.toContain('name="mode"');
    expect(html).toContain('role="switch"');
    expect(html).not.toContain('type="radio"');
  });
});
