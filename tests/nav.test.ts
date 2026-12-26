import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  TABS,
  autoStudyTarget,
  parentOf,
  pickerHref,
  playHref,
  sessionExitHref,
  shouldUseHistoryBack,
  tabFor,
} from "../src/lib/nav";
import { DEFAULT_STUDY_PREFS, MODE_GROUPS, parseStudyPrefs, serializeStudyPrefs } from "../src/lib/study-prefs";
import { GAME_MODES } from "../src/lib/games";

describe("parent map", () => {
  it("maps depth-2 screens to their parent tab", () => {
    expect(parentOf("/app/decks/abc")).toEqual({ tab: "decks", href: "/app" });
    expect(parentOf("/app/people/abc")).toEqual({ tab: "decks", href: "/app" });
    expect(parentOf("/app/kiosk")).toEqual({ tab: "decks", href: "/app" });
    expect(parentOf("/app/kiosk/travel")).toEqual({ tab: "kiosk", href: "/app/kiosk" });
    expect(parentOf("/app/groups/g1")).toEqual({ tab: "groups", href: "/app/groups" });
    expect(parentOf("/app/stats")).toEqual({ tab: "me", href: "/app/me" });
    expect(parentOf("/app/read")).toEqual({ tab: "me", href: "/app/me" });
    expect(parentOf("/app/profile")).toEqual({ tab: "me", href: "/app/me" });
    expect(parentOf("/about")).toEqual({ tab: "me", href: "/app/me" });
    expect(parentOf("/app/study/play")).toEqual({ tab: "study", href: "/app/study" });
  });

  it("sends a challenge session back to its group", () => {
    expect(parentOf("/app/study/play", { challengeGroupId: "g9" })).toEqual({ tab: "groups", href: "/app/groups/g9" });
  });

  it("has no parent for roots and unknown pages; tolerates a trailing slash", () => {
    for (const tab of TABS) expect(parentOf(tab.href)).toBeNull();
    expect(parentOf("/app/unknown")).toBeNull();
    expect(parentOf("/app/decks/abc/")).toEqual({ tab: "decks", href: "/app" });
  });

  it("finds the tab of a root or a child", () => {
    expect(tabFor("/app")).toBe("decks");
    expect(tabFor("/app/me")).toBe("me");
    expect(tabFor("/app/decks/x")).toBe("decks");
    expect(tabFor("/app/kiosk/travel")).toBe("decks");
    expect(tabFor("/app/stats")).toBe("me");
    expect(tabFor("/app/welcome")).toBeNull();
  });
});

describe("?auto=1", () => {
  it("starts the smart mix over all decks", () => {
    expect(autoStudyTarget(new URLSearchParams("auto=1"))).toBe("/app/study/play?mode=mix&size=10");
  });
  it("ignores a deck and keeps a valid size", () => {
    expect(autoStudyTarget(new URLSearchParams("auto=1&deck=abc&size=20"))).toBe("/app/study/play?mode=mix&size=20");
    expect(autoStudyTarget(new URLSearchParams("auto=1&size=7"))).toBe("/app/study/play?mode=mix&size=10");
  });
  it("is off for a normal picker visit", () => {
    expect(autoStudyTarget(new URLSearchParams(""))).toBeNull();
    expect(autoStudyTarget(new URLSearchParams("auto=0"))).toBeNull();
    expect(autoStudyTarget(new URLSearchParams("deck=abc"))).toBeNull();
  });
});

describe("study hrefs", () => {
  it("builds the session url", () => {
    expect(playHref({ deck: "d1", mode: "write", size: 5 })).toBe("/app/study/play?mode=write&deck=d1&size=5");
    expect(playHref({})).toBe("/app/study/play?mode=mix&size=10");
  });
  it("sends ✕ and the end-of-round buttons to the same place", () => {
    expect(sessionExitHref({ deckId: "d1" })).toBe(pickerHref("d1"));
    expect(sessionExitHref({})).toBe("/app/study");
    expect(sessionExitHref({ deckId: "d1", challengeGroupId: "g1" })).toBe("/app/groups/g1");
  });
});

describe("history.back() enhancement", () => {
  const base = { origin: "https://mots.test", historyLength: 4 };
  it("only when the previous entry is the parent", () => {
    expect(shouldUseHistoryBack({ ...base, referrer: "https://mots.test/app", parentHref: "/app" })).toBe(true);
    expect(shouldUseHistoryBack({ ...base, referrer: "https://mots.test/app?notice=x", parentHref: "/app" })).toBe(true);
    expect(shouldUseHistoryBack({ ...base, referrer: "https://mots.test/app/study", parentHref: "/app" })).toBe(false);
    expect(shouldUseHistoryBack({ ...base, referrer: "https://mots.test/app/groups/", parentHref: "/app/groups" })).toBe(true);
  });
  it("never for a foreign or empty referrer, or a one-entry history", () => {
    expect(shouldUseHistoryBack({ ...base, referrer: "https://evil.test/app", parentHref: "/app" })).toBe(false);
    expect(shouldUseHistoryBack({ ...base, referrer: "", parentHref: "/app" })).toBe(false);
    expect(shouldUseHistoryBack({ ...base, historyLength: 1, referrer: "https://mots.test/app", parentHref: "/app" })).toBe(false);
  });
});

describe("remembered study choices", () => {
  it("falls back to defaults for junk", () => {
    expect(parseStudyPrefs(null)).toEqual(DEFAULT_STUDY_PREFS);
    expect(parseStudyPrefs("{not json")).toEqual(DEFAULT_STUDY_PREFS);
    expect(parseStudyPrefs(JSON.stringify({ deck: "d1", mode: "nope", size: 7 }), ["d1"])).toEqual({ deck: "d1", mode: "mix", size: 10 });
  });
  it("ignores a remembered mode of the removed voice game", () => {
    expect(parseStudyPrefs(JSON.stringify({ deck: "d1", mode: "speak", size: 20 }), ["d1"])).toEqual({ deck: "d1", mode: "mix", size: 20 });
    expect(GAME_MODES as readonly string[]).not.toContain("speak");
    expect(MODE_GROUPS.flatMap((g) => g.modes) as string[]).not.toContain("speak");
  });
  it("drops a deck that no longer exists", () => {
    expect(parseStudyPrefs(JSON.stringify({ deck: "gone", mode: "write", size: 20 }), ["d1"])).toEqual({ deck: "", mode: "write", size: 20 });
  });
  it("round-trips", () => {
    const prefs = { deck: "d1", mode: "gender" as const, size: 5 };
    expect(parseStudyPrefs(serializeStudyPrefs(prefs), ["d1"])).toEqual(prefs);
  });
  it("lists every game mode exactly once in the picker groups", () => {
    const grouped = MODE_GROUPS.flatMap((g) => g.modes);
    expect([...grouped].sort()).toEqual([...GAME_MODES].sort());
  });
});

describe("old header is gone", () => {
  function files(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = join(dir, name);
      return statSync(full).isDirectory() ? files(full) : [full];
    });
  }
  it("no page, layout or component imports AppHeader", () => {
    const offenders = ["src/pages", "src/components", "src/layouts"]
      .flatMap(files)
      .filter((f) => /\.(astro|tsx?)$/.test(f))
      .filter((f) => /import[^;\n]*AppHeader/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
