import { describe, expect, it } from "vitest";
import { defaultDeckMode, offerStorageKey, offeredUiLocale } from "../src/lib/ui-language";

describe("UI language defaults", () => {
  it("starts a new deck as the learner's language → the one they learn", () => {
    expect([defaultDeckMode("es", "fr"), defaultDeckMode("en", "fr")]).toEqual(["esfr", "enfr"]);
    expect([defaultDeckMode("es", "pt"), defaultDeckMode("en", "pt")]).toEqual(["espt", "enpt"]);
    // English is only learnt from Spanish, whatever language the app speaks.
    expect([defaultDeckMode("es", "en"), defaultDeckMode("en", "en")]).toEqual(["esen", "esen"]);
  });


  it("offers the other UI language only when all own decks teach it", () => {
    expect(offeredUiLocale("es", ["fren"])).toBe("en");
    expect(offeredUiLocale("es", ["fren", "enfr"])).toBe("en");
    expect(offeredUiLocale("en", ["fres", "esfr"])).toBe("es");
  });

  it("leaves alone mixed users and users without decks", () => {
    expect(offeredUiLocale("es", ["fres", "fren"])).toBeNull();
    expect(offeredUiLocale("en", ["esfr", "enfr"])).toBeNull();
    expect(offeredUiLocale("es", ["fres", "esfr"])).toBeNull();
    expect(offeredUiLocale("es", [])).toBeNull();
    expect(offeredUiLocale("en", [])).toBeNull();
  });

  it("builds the dismissal key per offered language", () => {
    expect(offerStorageKey("en")).toBe("mots-ui-lang-offer-en");
    expect(offerStorageKey("es")).toBe("mots-ui-lang-offer-es");
  });
});
