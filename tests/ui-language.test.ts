import { describe, expect, it } from "vitest";
import { defaultDeckMode, directionsFor, offerStorageKey, offeredUiLocale } from "../src/lib/ui-language";

describe("UI language defaults", () => {
  it("uses the UI language's pair when there are no decks yet", () => {
    expect(defaultDeckMode("es", null)).toBe("fres");
    expect(defaultDeckMode("en", null)).toBe("fren");
    expect(defaultDeckMode("es", undefined)).toBe("fres");
    expect(defaultDeckMode("en", undefined)).toBe("fren");
  });

  it("keeps the latest deck's direction when the user already has decks", () => {
    expect(defaultDeckMode("es", "enfr")).toBe("enfr");
    expect(defaultDeckMode("en", "fres")).toBe("fres");
    expect(defaultDeckMode("en", "esfr")).toBe("esfr");
  });

  it("lists the UI language's two directions first", () => {
    expect(directionsFor("es")).toEqual(["esfr", "fres", "enfr", "fren"]);
    expect(directionsFor("en")).toEqual(["enfr", "fren", "esfr", "fres"]);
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
