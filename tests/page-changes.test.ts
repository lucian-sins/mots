import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Mover } from "../src/lib/go";
import { isAppPage, isSession, pageDepth, pageMove } from "../src/lib/page-moves";
import { BACK_MS, FRESH_MS, PageStore, type Page } from "../src/lib/page-store";

const at = (path: string) => new URL(path, "https://mots.test");

describe("which movement joins two pages", () => {
  it.each([
    ["/app", "/app/groups", "forward", "tab"],
    ["/app/me", "/app", "back", "tab"],
    ["/app", "/app/decks/1", "forward", "push"],
    ["/app/decks/1", "/app", "back", "pop"],
    // `‹ Mazos` on a page opened from outside: a link, but the way up.
    ["/app/decks/1", "/app", "forward", "pop"],
    ["/app/decks/1", "/app/read?id=9&from=deck", "forward", "push"],
    ["/app/read?id=9", "/app/read", "back", "pop"],
    ["/app/groups/2", "/app/decks/1", "forward", "push"],
    ["/app/decks/1", "/app/groups/2", "back", "pop"],
    ["/app/decks/1", "/app/study/play?mode=choice", "forward", "rise"],
    ["/app/study/play?mode=choice", "/app/decks/1", "back", "sink"],
    ["/app/study/play?mode=mix", "/app/study/play?mode=choice", "forward", "stay"],
    ["/app/groups/2?ok=1", "/app/groups/2/", "forward", "stay"],
  ] as const)("%s to %s (%s): %s", (from, to, direction, move) => {
    expect(pageMove(at(from), at(to), direction)).toBe(move);
  });

  it("knows the pages of the app, and the one that is played", () => {
    expect(["/app", "/app/decks/1", "/app/study/play"].every(isAppPage)).toBe(true);
    expect(["/", "/login", "/about", "/api/decks", "/apple"].some(isAppPage)).toBe(false);
    expect(isSession("/app/study/play/")).toBe(true);
    expect(isSession("/app/study")).toBe(false);
    expect([at("/app/classes"), at("/app/stats"), at("/app/read?id=3")].map(pageDepth)).toEqual([0, 1, 2]);
  });
});

describe("pages kept in memory", () => {
  let now = 0;
  let asked: string[] = [];
  const page = (href: string, ok = true): Page => ({ url: href, html: `<p>${href} ${asked.length}</p>`, ok });
  const store = (read: (href: string) => Promise<Page | null> = async (href) => page(href)) =>
    new PageStore(
      (href) => {
        asked.push(href);
        return read(href);
      },
      () => now,
    );
  beforeEach(() => {
    now = 1000;
    asked = [];
  });

  it("a page fetched on press is the one shown on release", async () => {
    const pages = store();
    pages.warm("/a");
    pages.warm("/a");
    expect((await pages.take("/a"))?.html).toContain("/a");
    expect(asked).toEqual(["/a"]);
  });

  it("a link shows recent pages only; Back shows the page as it was left", async () => {
    const pages = store();
    await pages.take("/a");
    now += FRESH_MS + 1;
    await pages.take("/a", { back: true });
    expect(asked).toHaveLength(1);
    await pages.take("/a");
    expect(asked).toHaveLength(2);
    now += BACK_MS + 1;
    await pages.take("/a", { back: true });
    expect(asked).toHaveLength(3);
  });

  it("anything that may have changed the data empties the memory, also of what is still on its way", async () => {
    const pages = store();
    pages.warm("/a");
    pages.forget();
    await pages.take("/a");
    await pages.take("/a", { back: true });
    expect(asked).toHaveLength(2);
  });

  it("deals a study round anew on every visit", async () => {
    const pages = store();
    pages.warm("/play");
    await pages.take("/play", { once: true });
    expect(asked).toHaveLength(1);
    await pages.take("/play", { back: true, once: true });
    expect(asked).toHaveLength(2);
  });

  it("does not keep failures and error pages", async () => {
    const pages = store(async (href) => {
      if (asked.length === 1) throw new Error("offline");
      return page(href, asked.length > 2);
    });
    expect(await pages.take("/a")).toBeNull();
    expect((await pages.take("/a"))?.ok).toBe(false);
    expect((await pages.take("/a"))?.ok).toBe(true);
    await pages.take("/a");
    expect(asked).toHaveLength(3);
  });

  it("keeps a limited number, the latest ones", async () => {
    const pages = store();
    for (let i = 0; i < 30; i++) await pages.take(`/${i}`);
    asked = [];
    await pages.take("/29");
    await pages.take("/10");
    expect(asked).toEqual([]);
    await pages.take("/0");
    expect(asked).toEqual(["/0"]);
  });
});

describe("moving from code", () => {
  let place: { pathname: string; assign: ReturnType<typeof vi.fn>; replace: ReturnType<typeof vi.fn>; reload: ReturnType<typeof vi.fn> };
  let listeners: Map<string, Set<() => void>>;
  let screen: { open: boolean; writing: boolean; fields: { value: string; defaultValue: string; offsetParent: unknown }[] };
  const mover = (): Mover => ({ go: vi.fn(), refresh: vi.fn(), warm: vi.fn(), cameFrom: () => "/app/below", settled: () => Promise.resolve() });

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    place = { pathname: "/app/decks/1", assign: vi.fn(), replace: vi.fn(), reload: vi.fn() };
    listeners = new Map();
    screen = { open: false, writing: false, fields: [] };
    vi.stubGlobal("window", {
      location: place,
      setTimeout: (run: () => void, ms: number) => setTimeout(run, ms),
      addEventListener: (type: string, run: () => void) => void listeners.set(type, (listeners.get(type) ?? new Set()).add(run)),
      removeEventListener: (type: string, run: () => void) => void listeners.get(type)?.delete(run),
    });
    vi.stubGlobal("document", {
      referrer: "https://mots.test/app",
      get activeElement() {
        return { matches: () => screen.writing };
      },
      querySelector: () => (screen.open ? {} : null),
      querySelectorAll: () => screen.fields,
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is a plain page load where the page mover is not running", async () => {
    const { cameFrom, go, refresh } = await import("../src/lib/go");
    go("/app");
    go("/app/decks/2", { replace: true });
    refresh();
    expect(place.assign).toHaveBeenCalledWith("/app");
    expect(place.replace).toHaveBeenCalledWith("/app/decks/2");
    expect(place.reload).toHaveBeenCalledTimes(1);
    expect(cameFrom()).toBe("https://mots.test/app");
  });

  it("goes through the page mover inside the app", async () => {
    const { cameFrom, go, setMover } = await import("../src/lib/go");
    const inApp = mover();
    setMover(inApp);
    go("/app/decks/2", { replace: true });
    expect(inApp.go).toHaveBeenCalledWith("/app/decks/2", { replace: true });
    expect(place.replace).not.toHaveBeenCalled();
    expect(cameFrom()).toBe("/app/below");
  });

  it("a refresh from the background waits until nobody is touching, picking or writing", async () => {
    const { refreshWhenCalm, setMover } = await import("../src/lib/go");
    const inApp = mover();
    setMover(inApp);
    refreshWhenCalm();
    await vi.advanceTimersByTimeAsync(500);
    // A finger on the list, then a sheet, a field, and a search that was written.
    listeners.get("pointerdown")?.forEach((run) => run());
    await vi.advanceTimersByTimeAsync(500);
    expect(inApp.refresh).not.toHaveBeenCalled();
    screen.open = true;
    await vi.advanceTimersByTimeAsync(3000);
    [screen.open, screen.writing] = [false, true];
    await vi.advanceTimersByTimeAsync(3000);
    screen.writing = false;
    screen.fields = [{ value: "ann", defaultValue: "", offsetParent: {} }];
    await vi.advanceTimersByTimeAsync(3000);
    expect(inApp.refresh).not.toHaveBeenCalled();
    // A field that is not on screen does not count.
    screen.fields = [{ value: "ann", defaultValue: "", offsetParent: null }];
    await vi.advanceTimersByTimeAsync(400);
    expect(inApp.refresh).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(inApp.refresh).toHaveBeenCalledTimes(1);
    expect([...listeners.values()].every((left) => left.size === 0)).toBe(true);
  });

  it("forgets that refresh when the person has moved on", async () => {
    const { refreshWhenCalm, setMover } = await import("../src/lib/go");
    const inApp = mover();
    setMover(inApp);
    refreshWhenCalm();
    place.pathname = "/app";
    await vi.advanceTimersByTimeAsync(3000);
    expect(inApp.refresh).not.toHaveBeenCalled();
  });
});
