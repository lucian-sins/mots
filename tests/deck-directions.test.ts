import { createClient } from "@libsql/client";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import NewDeckSheet from "../src/components/NewDeckSheet";
import { DeckDirection } from "../src/components/DeckDirection";
import { DIRECTION_TILES, directionOf, flipMode } from "../src/components/deck-directions";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { DeckRepo } from "../src/lib/decks";
import { MODE_LANGS, MODES } from "../src/lib/lang";

describe("new-deck direction tiles", () => {
  it("has both directions of every pair of languages, with their flags and labels", () => {
    expect(DIRECTION_TILES.map((d) => d.mode).sort()).toEqual([...MODES].sort());
    expect(DIRECTION_TILES.map((d) => d.mode)).toEqual(["esfr", "fres", "enfr", "fren", "esen", "enes", "espt", "ptes", "enpt", "pten"]);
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
    expect(DIRECTION_TILES.find((d) => d.mode === "esen")).toMatchObject({ from: "es", to: "en" });
  });

  it("flips a direction to the other way round within the same pair of languages", () => {
    expect(flipMode("esfr")).toBe("fres");
    expect(flipMode("fres")).toBe("esfr");
    expect(flipMode("enfr")).toBe("fren");
    expect(flipMode("fren")).toBe("enfr");
    expect(flipMode("esen")).toBe("enes");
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

describe("turning an existing deck around", () => {
  const ANA = "ana@example.com";

  async function deck() {
    const client = createClient({ url: ":memory:" });
    const decks = new DeckRepo(client);
    const { id } = await decks.createDeck(ANA, { name: "Casa", mode: "fres", articleMode: "none" });
    await decks.addCards(ANA, id, [
      { text: "table", answer: "mesa", sourceGender: "f", targetGender: "f", exampleFr: "La table.", exampleEs: "La mesa." },
      { text: "nez", answer: "nariz", sourceGender: "m", targetGender: "f" },
      // Both ways round in the same deck: the swap may not trip over the unique (text, answer).
      { text: "a", answer: "b" },
      { text: "b", answer: "a" },
    ]);
    const sides = async () => (await decks.listCards(ANA, id)).map((c) => `${c.text}|${c.answer}|${c.sourceGender}${c.targetGender}`).sort();
    return { client, decks, id, sides };
  }

  it("swaps the two sides and their genders, keeps the rest, and comes back the same", async () => {
    const { client, decks, id, sides } = await deck();
    const before = await sides();
    const nez = (await decks.listCards(ANA, id)).find((c) => c.text === "nez")!;
    await client.execute({ sql: "INSERT INTO card_progress VALUES (?, ?, 'fwd', '{\"a\":1}', '2027-01-01', '2026-12-20')", args: [ANA, nez.id] });

    await decks.updateDeck(ANA, id, { mode: "esfr" });
    expect((await decks.getDeck(ANA, id))?.mode).toBe("esfr");
    expect(await sides()).toEqual(["a|b|", "b|a|", "mesa|table|ff", "nariz|nez|fm"]);
    const cards = await decks.listCards(ANA, id);
    expect(cards.find((c) => c.answer === "table")).toMatchObject({ exampleFr: "La table.", exampleEs: "La mesa." });
    expect(cards.find((c) => c.id === nez.id)).toMatchObject({ due: "2027-01-01", fsrs: '{"a":1}' });

    await decks.updateDeck(ANA, id, { mode: "fres" });
    expect(await sides()).toEqual(before);
  });

  it("does not swap twice when saved twice at once, nor into another language", async () => {
    const { decks, id, sides } = await deck();
    await Promise.all([decks.updateDeck(ANA, id, { mode: "esfr" }), decks.updateDeck(ANA, id, { mode: "esfr" })]);
    expect((await decks.getDeck(ANA, id))?.mode).toBe("esfr");
    expect(await sides()).toContain("nariz|nez|fm");
    await decks.updateDeck(ANA, id, { mode: "enfr" });
    expect((await decks.getDeck(ANA, id))?.mode).toBe("esfr");
    expect(await sides()).toContain("nariz|nez|fm");
  });
});
