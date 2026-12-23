import { existsSync, readdirSync, readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { badgeSrc, COVER_KEYS, coverSrc, coverSrcSmall, paperSrc } from "../src/lib/deck-covers";
import { DRAWN } from "../src/lib/drawn";
import { ICON_SET_KEYS, iconSetSrc } from "../src/lib/icon-set";
import { allParts, lifeSrc, SCENE_LIFE } from "../src/lib/scene-life";

// public/sw-rules.js is a plain browser script: run it the way the service worker does.
const sandbox: Record<string, unknown> = {};
runInNewContext(readFileSync(new URL("../public/sw-rules.js", import.meta.url), "utf8"), sandbox);
const rules = sandbox.MotsRules as {
  QUEUED_PATHS: string[];
  ownerAction(stored: string, seen: string): "none" | "same" | "purge";
  mayServePrivate(stored: string): boolean;
  mayStore(stored: string, seen: string): boolean;
  makeQueueItem(path: string, body: string, userId: string, idem: string, now: number): Record<string, unknown>;
  flushableItems(items: { key: number; value: Record<string, unknown> }[], userId: string): { key: number }[];
  flushDecision(status: number): "done" | "drop" | "stop";
  singleFlight<T>(fn: () => Promise<T>): () => Promise<T>;
  PAGES_MAX: number;
  PAGE_MAX_AGE_MS: number;
  pagesToEvict(entries: { url: string; at: number }[], now: number, keep?: string[]): string[];
  mayWarm(connection?: { saveData?: boolean; effectiveType?: string } | null): boolean;
  isPageRequest(mode: string, header: string | null): boolean;
  isArt(pathname: string): boolean;
};

const item = (key: number, userId: string, url = "/api/study/review", body = "{}") => ({
  key,
  value: rules.makeQueueItem(url, body, userId, `idem-${key}`, 1),
});

describe("service worker: whose data is cached", () => {
  it("purges private caches when a different account shows up, keeps them for the same one", () => {
    expect(rules.ownerAction("user-a", "user-a")).toBe("same");
    expect(rules.ownerAction("user-a", "user-b")).toBe("purge");
    // First account seen on this worker: nothing is trusted, start clean.
    expect(rules.ownerAction("", "user-a")).toBe("purge");
    // A response that names nobody (login page, offline page) never changes anything.
    expect(rules.ownerAction("user-a", "")).toBe("none");
  });

  it("serves cached private pages only while the owner is known", () => {
    expect(rules.mayServePrivate("user-a")).toBe(true);
    expect(rules.mayServePrivate("")).toBe(false); // after logout
  });

  it("stores a response only for the current owner", () => {
    expect(rules.mayStore("user-a", "user-a")).toBe(true);
    expect(rules.mayStore("user-b", "user-a")).toBe(false);
    expect(rules.mayStore("user-a", "")).toBe(false);
  });
});

describe("service worker: which requests are pages", () => {
  it("knows a page the browser loads and one the app fetches to put in place, and nothing else", () => {
    expect(rules.isPageRequest("navigate", null)).toBe(true);
    expect(rules.isPageRequest("cors", "1")).toBe(true);
    expect(rules.isPageRequest("cors", null)).toBe(false);
    expect(rules.isPageRequest("same-origin", "")).toBe(false);
  });
});

describe("service worker: which requests are illustrations", () => {
  it("knows every icon, and every deck cover (both sizes, what moves in it, its badge and its paper)", () => {
    const art = [...ICON_SET_KEYS.map(iconSetSrc), ...COVER_KEYS.flatMap((key) => [coverSrc(key), coverSrcSmall(key), badgeSrc(key), paperSrc(key), ...allParts(SCENE_LIFE[key]).flatMap((part) => (part.art ? [lifeSrc(key, part.art)] : []))])];
    for (const src of art) {
      const { pathname } = new URL(src, "https://mots.test");
      expect(rules.isArt(pathname), src).toBe(true);
      expect(existsSync(new URL(`../public${pathname}`, import.meta.url)), src).toBe(true);
    }
  });

  it("gives redrawn pictures a new address, so one kept on the device is never mixed with the new ones", () => {
    const srcs = [iconSetSrc("map"), coverSrc("train"), coverSrcSmall("train"), badgeSrc("train"), paperSrc("train"), lifeSrc("train", "far")];
    for (const src of srcs) expect(src.endsWith(DRAWN), src).toBe(true);
    // No picture is named anywhere else, or it would miss the edition.
    for (const file of readdirSync(new URL("../src/", import.meta.url), { recursive: true, encoding: "utf8" })) {
      if (!/\.(ts|tsx|astro)$/.test(file) || /lib[\\/](deck-covers|scene-life|icon-set)\.ts$/.test(file)) continue;
      expect(readFileSync(new URL(`../src/${file.replaceAll("\\", "/").replaceAll("[", "%5B").replaceAll("]", "%5D")}`, import.meta.url), "utf8"), file).not.toMatch(/["'`]\/(icons\/set|decks\/(covers|badges|papers|life))\//);
    }
  });

  it("leaves pages, private audio and other files alone", () => {
    for (const path of ["/app", "/api/audio", "/icon-192.png", "/_astro/x.css", "/icons/set/", "/decks/covers/../../app.webp", "/app/decks/covers/a.webp", "/decks/papers/x.js", "/decks/life/x.webp", "/app/decks/life/x.svg"]) {
      expect(rules.isArt(path), path).toBe(false);
    }
  });
});

describe("service worker: offline queue", () => {
  it("records the account on every queued item", () => {
    expect(rules.makeQueueItem("/api/rounds", "{}", "user-a", "k1", 5)).toEqual({
      url: "/api/rounds",
      body: "{}",
      userId: "user-a",
      idem: "k1",
      at: 5,
    });
  });

  it("flushes only the items of the current account", () => {
    const queue = [item(1, "user-a"), item(2, "user-b"), item(3, "user-a", "/api/rounds")];
    expect(rules.flushableItems(queue, "user-b").map((i) => i.key)).toEqual([2]);
    expect(rules.flushableItems(queue, "user-a").map((i) => i.key)).toEqual([1, 3]);
    expect(rules.flushableItems(queue, "user-c")).toEqual([]);
    expect(rules.flushableItems(queue, "")).toEqual([]);
  });

  it("never sends items of unknown origin or for other paths", () => {
    const legacy = { key: 9, value: { body: "{}", at: 1 } }; // queued by the old worker, no account
    const unattributed = item(10, "");
    const elsewhere = item(11, "user-a", "/api/admin/users");
    expect(rules.flushableItems([legacy, unattributed, elsewhere], "user-a")).toEqual([]);
    expect(rules.flushableItems([unattributed], "")).toEqual([]);
  });

  it("deletes on success and on answers that can never work, but keeps on 401/403/409/429/5xx", () => {
    for (const status of [200, 201, 202]) expect(rules.flushDecision(status)).toBe("done");
    for (const status of [400, 404, 410, 413, 422]) expect(rules.flushDecision(status)).toBe("drop");
    for (const status of [401, 403, 409, 429, 500, 502, 503]) expect(rules.flushDecision(status)).toBe("stop");
  });

  it("runs one flush at a time and shares its result with concurrent callers", async () => {
    let running = 0;
    let maxRunning = 0;
    let runs = 0;
    const flush = rules.singleFlight(async () => {
      running++;
      runs++;
      maxRunning = Math.max(maxRunning, running);
      await new Promise((resolve) => setTimeout(resolve, 10));
      running--;
      return runs;
    });
    const results = await Promise.all([flush(), flush(), flush()]);
    expect(runs).toBe(1);
    expect(maxRunning).toBe(1);
    expect(results).toEqual([1, 1, 1]);
    // Once it is done the next call starts a new run.
    expect(await flush()).toBe(2);
  });

  it("lets the next flush run after a failure", async () => {
    let calls = 0;
    const flush = rules.singleFlight(async () => {
      calls++;
      if (calls === 1) throw new Error("offline");
      return calls;
    });
    await expect(flush()).rejects.toThrow("offline");
    expect(await flush()).toBe(2);
  });
});

describe("service worker: page cache limits (#26)", () => {
  const NOW = 1_800_000_000_000;
  const DAY = 86_400_000;

  it("drops pages older than the age limit, never the tab roots", () => {
    const entries = [
      { url: "https://x/app", at: NOW - 100 * DAY },
      { url: "https://x/app/decks/old", at: NOW - 15 * DAY },
      { url: "https://x/app/decks/new", at: NOW - 1 * DAY },
    ];
    expect(rules.pagesToEvict(entries, NOW, ["https://x/app"])).toEqual(["https://x/app/decks/old"]);
  });

  it("drops the oldest beyond the size limit", () => {
    const entries = Array.from({ length: rules.PAGES_MAX + 3 }, (_, i) => ({ url: `https://x/app/d/${i}`, at: NOW - (rules.PAGES_MAX + 3 - i) * 1000 }));
    expect(rules.pagesToEvict(entries, NOW, [])).toEqual(["https://x/app/d/0", "https://x/app/d/1", "https://x/app/d/2"]);
    expect(rules.pagesToEvict(entries.slice(0, rules.PAGES_MAX), NOW, [])).toEqual([]);
  });

  it("treats a page without a date as fresh", () => {
    expect(rules.pagesToEvict([{ url: "https://x/app/a", at: 0 }], NOW, [])).toEqual([]);
  });

  it("does not warm the tab roots on data saver or a 2g connection", () => {
    expect(rules.mayWarm(undefined)).toBe(true);
    expect(rules.mayWarm({ effectiveType: "4g" })).toBe(true);
    expect(rules.mayWarm({ saveData: true, effectiveType: "4g" })).toBe(false);
    expect(rules.mayWarm({ effectiveType: "2g" })).toBe(false);
    expect(rules.mayWarm({ effectiveType: "slow-2g" })).toBe(false);
  });
});
