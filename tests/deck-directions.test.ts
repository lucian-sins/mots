import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import NewDeckSheet from "../src/components/NewDeckSheet";
import { DIRECTION_TILES } from "../src/components/deck-directions";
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
        expect(dict.deckUi[tile.name].trim().length).toBeGreaterThan(3);
        expect(dict.deckUi[tile.hint].trim().length).toBeGreaterThan(3);
      }
    }
    expect(DIRECTION_TILES.find((d) => d.mode === "fren")).toMatchObject({ from: "fr", to: "en" });
    expect(DIRECTION_TILES.find((d) => d.mode === "enfr")).toMatchObject({ from: "en", to: "fr" });
  });

  it("renders all four tiles with flags in the new-deck sheet", () => {
    const html = render(
      h(NewDeckSheet, {
        labels: es.deckUi,
        deckLabels: es.deck,
        articleLabels: es.articles,
        closeLabel: es.ui.close,
        defaultMode: "fres",
        defaultColor: "terracotta",
        openLabel: es.shell.newShort,
        articlesLabel: es.dashboard.articles,
      }),
    );
    for (const tile of DIRECTION_TILES) {
      expect(html).toContain(`name="mode" value="${tile.mode}"`);
      expect(html).toContain(es.deckUi[tile.name]);
      expect(html).toContain(es.deckUi[tile.hint]);
    }
    expect(html).toContain("#flag-es");
    expect(html).toContain("#flag-fr");
    expect(html).toContain("#flag-en");
  });
});
