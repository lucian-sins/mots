import { describe, expect, it } from "vitest";
import {
  desktopTabs,
  formatClassCode,
  normalizeClassCode,
  phoneTabActive,
  phoneTabs,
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

describe("navigation tabs", () => {
  it("shows Decks, Groups and Classes in the desktop bar, with no Study entry", () => {
    expect(desktopTabs()).toEqual(["decks", "groups", "classes"]);
  });

  it("has Decks, Groups, Classes and Tú on the phone, with no Study tab", () => {
    expect(phoneTabs().map((tab) => tab.key)).toEqual(["decks", "groups", "classes", "me"]);
    expect(phoneTabs().map((tab) => tab.href)).toEqual(["/app", "/app/groups", "/app/classes", "/app/me"]);
  });

  it("adds the teacher tab for teachers only", () => {
    expect(desktopTabs(true)).toEqual(["decks", "groups", "classes", "teach"]);
    expect(phoneTabs(true).map((tab) => tab.href)).toEqual(["/app", "/app/groups", "/app/classes", "/app/teach", "/app/me"]);
    expect(phoneTabActive("teach")).toBe("teach");
  });

  it("lights each tab for its own page and none for the study screens", () => {
    for (const key of ["decks", "groups", "classes", "me"] as const) expect(phoneTabActive(key)).toBe(key);
    expect(phoneTabActive("study")).toBeNull();
  });
});
