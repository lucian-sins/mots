import { describe, expect, it } from "vitest";
import {
  desktopTabs,
  formatClassCode,
  normalizeClassCode,
  phoneTabActive,
  phoneTabs,
  shouldShowClassesTab,
} from "../src/lib/class-ui";

describe("class code normalisation", () => {
  it("accepts XXXX-XXXX and plain 8 characters in any case", () => {
    expect(normalizeClassCode("ABCD-EFGH")).toBe("ABCDEFGH");
    expect(normalizeClassCode("abcdefgh")).toBe("ABCDEFGH");
    expect(normalizeClassCode("  abcd-efgh  ")).toBe("ABCDEFGH");
    expect(normalizeClassCode("ab cd ef gh")).toBe("ABCDEFGH");
    expect(normalizeClassCode("A1b2-C3d4")).toBe("A1B2C3D4");
  });

  it("rejects missing, short, long or non-alphanumeric codes", () => {
    for (const bad of [undefined, null, 123, "", "ABCD", "ABCD-EFG", "ABCD-EFGHI", "ABCD_EFGH", "ABCD/EFGH", "ñÑñÑ-1234"]) {
      expect(normalizeClassCode(bad), String(bad)).toBeNull();
    }
  });

  it("formats a valid code for display", () => {
    expect(formatClassCode("abcdefgh")).toBe("ABCD-EFGH");
    expect(formatClassCode("ABCD-EFGH")).toBe("ABCD-EFGH");
    expect(formatClassCode("nope")).toBeNull();
  });
});

describe("classes tab visibility", () => {
  it("is shown only when the user belongs to a class", () => {
    expect(shouldShowClassesTab(true)).toBe(true);
    expect(shouldShowClassesTab(false)).toBe(false);
    expect(desktopTabs(false)).toEqual(["decks", "groups"]);
    expect(desktopTabs(true)).toEqual(["decks", "classes", "groups"]);
  });

  it("keeps the phone bar at four tabs, swapping Groups for Classes", () => {
    expect(phoneTabs(false).map((tab) => tab.key)).toEqual(["decks", "study", "groups", "me"]);
    expect(phoneTabs(true).map((tab) => tab.key)).toEqual(["decks", "study", "classes", "me"]);
    expect(phoneTabs(true)[2]?.href).toBe("/app/classes");
    expect(phoneTabs(false)[2]?.href).toBe("/app/groups");
  });

  it("lights the Classes slot while browsing Groups when classes exist", () => {
    expect(phoneTabActive("groups", true)).toBe("classes");
    expect(phoneTabActive("groups", false)).toBe("groups");
    expect(phoneTabActive("classes", true)).toBe("classes");
    expect(phoneTabActive("classes", false)).toBe("groups");
  });
});
