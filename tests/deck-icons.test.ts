import { readFileSync } from "node:fs";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { DeckTile } from "../src/components/DeckTile";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { DECK_ICON_KEYS, DECK_ICONS, deckIconValue } from "../src/lib/deck-icons";

describe("drawn deck icons", () => {
  it("has 18 icons, each with a non-empty path and a label in both dictionaries", () => {
    expect(DECK_ICON_KEYS).toHaveLength(18);
    for (const key of DECK_ICON_KEYS) {
      const icon = DECK_ICONS[key];
      expect(icon.path.trim().length, key).toBeGreaterThan(0);
      expect(es.deckUi.iconNames[key].trim().length, key).toBeGreaterThan(0);
      expect(en.deckUi.iconNames[key].trim().length, key).toBeGreaterThan(0);
    }
  });
});

describe("deck icons stay out of the i18n dictionaries", () => {
  it("does not import them (they would be bundled into every deck tile chunk)", () => {
    const source = readFileSync(new URL("../src/lib/deck-icons.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/from\s+["'][^"']*i18n/);
  });
});

describe("deck tile glyph rendering", () => {
  it("renders a known icon as inline SVG using the tile ink colour", () => {
    const html = render(
      h(DeckTile, { deck: { id: "d1", name: "Cocina", emoji: deckIconValue("cafe"), color: "teal" }, size: 48 }),
    );
    expect(html).toContain("<svg");
    expect(html).toContain('class="deck-icon"');
    expect(html).toContain(`d="${DECK_ICONS.cafe.path}"`);
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('stroke-width="1.75"');
    expect(html).not.toContain("deck-tile-initial");
    expect(html).not.toContain("deck-tile-emoji");
  });

  it("renders an emoji as text", () => {
    const html = render(h(DeckTile, { deck: { id: "d2", name: "Viaje", emoji: "✈️", color: "olive" }, size: 48 }));
    expect(html).toContain('class="deck-tile-emoji"');
    expect(html).toContain("✈️");
    expect(html).not.toContain("deck-icon");
    expect(html).not.toContain("deck-tile-initial");
  });

  it("falls back to the initial when there is no glyph, or an unknown icon key", () => {
    for (const emoji of ["", "   ", "icon:unknown"]) {
      const html = render(h(DeckTile, { deck: { id: "d3", name: "épicerie", emoji, color: "sage" }, size: 48 }));
      expect(html, emoji).toContain('class="deck-tile-initial"');
      expect(html, emoji).toContain("É");
      expect(html, emoji).not.toContain("<svg");
    }
  });
});
