import { createClient } from "@libsql/client";
import { describe, expect, it, vi } from "vitest";
import { cacheGet, cacheSet, maybePruneExpired } from "../src/lib/cache";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { Kaikki, entryUrl } from "../src/lib/kaikki";
import { singleFlight } from "../src/lib/single-flight";

describe("singleFlight (#24)", () => {
  it("shares one run between simultaneous callers and forgets it afterwards", async () => {
    const flights = new Map<string, Promise<number>>();
    let runs = 0;
    const job = async () => {
      runs++;
      await new Promise((r) => setTimeout(r, 5));
      return runs;
    };
    const [a, b, c] = await Promise.all([singleFlight(flights, "k", job), singleFlight(flights, "k", job), singleFlight(flights, "other", job)]);
    expect(a).toBe(b);
    expect(runs).toBe(2);
    expect(c).not.toBeUndefined();
    expect(flights.size).toBe(0);
    await singleFlight(flights, "k", job);
    expect(runs).toBe(3);
  });

  it("does not keep a failed run", async () => {
    const flights = new Map<string, Promise<number>>();
    await expect(singleFlight(flights, "k", async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    expect(await singleFlight(flights, "k", async () => 7)).toBe(7);
  });
});

describe("Kaikki downloads (#24)", () => {
  it("downloads an entry once when two requests ask for it at the same time", async () => {
    const client = createClient({ url: ":memory:" });
    const urls: string[] = [];
    const kaikki = new Kaikki(client, async (url: string) => {
      urls.push(url);
      await new Promise((r) => setTimeout(r, 5));
      return JSON.stringify({ word: "chat", pos: "noun", lang_code: "fr", senses: [{ glosses: ["cat"] }] });
    });
    const [a, b] = await Promise.all([kaikki.entries("fr", "fr", "chat"), kaikki.entries("fr", "fr", "chat")]);
    expect(urls.filter((u) => u === entryUrl("fr", "fr", "chat"))).toHaveLength(1);
    expect(a).toEqual(b);
    expect(a.length).toBe(1);
  });
});

describe("cache housekeeping (#24)", () => {
  it("removes expired rows in a throttled batch and keeps live ones", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const now = Math.floor(Date.now() / 1000);
    await client.execute({ sql: "INSERT INTO cache (key, value, expires_at) VALUES ('old1', '1', ?), ('old2', '2', ?), ('live', '3', ?)", args: [now - 100, now - 1, now + 1000] });
    const t0 = Date.now();
    expect(await maybePruneExpired(client, t0)).toBe(2);
    // Throttled: a second call within ten minutes does nothing, a later one runs again.
    await client.execute({ sql: "INSERT INTO cache (key, value, expires_at) VALUES ('old3', '3', ?)", args: [now - 5] });
    expect(await maybePruneExpired(client, t0 + 60_000)).toBe(0);
    expect(await maybePruneExpired(client, t0 + 11 * 60_000)).toBe(1);
    const left = (await client.execute("SELECT key FROM cache")).rows.map((r) => String(r.key));
    expect(left).toEqual(["live"]);
    // The expiry range is an index scan.
    const plan = (await client.execute("EXPLAIN QUERY PLAN SELECT key FROM cache WHERE expires_at < 5 LIMIT 5")).rows.map((r) => String(r.detail)).join("\n");
    expect(plan).toContain("idx_cache_expires");
  });

  it("an expired value still reads as missing", async () => {
    vi.resetModules();
    const key = `k-${crypto.randomUUID()}`;
    const client = createClient({ url: ":memory:" });
    await cacheSet(key, { a: 1 }, -10, client);
    expect(await cacheGet(key, client)).toBeNull();
    await cacheSet(key, { a: 2 }, 100, client);
    expect(await cacheGet(key, client)).toEqual({ a: 2 });
  });
});

describe("enrichment counting (#24)", () => {
  it("counts the cards left without reading any", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const deck = await repo.createDeck("a@x.com", { name: "D", mode: "fres", articleMode: "definite" });
    await repo.addCards("a@x.com", deck.id, [{ text: "chat", answer: "gato" }, { text: "chien", answer: "perro" }]);
    let selects = 0;
    const execute = client.execute.bind(client);
    client.execute = ((...a: Parameters<typeof execute>) => {
      const sql = typeof a[0] === "string" ? a[0] : a[0].sql;
      if (/FROM cards c\s+LEFT JOIN card_progress/.test(sql)) selects++;
      return execute(...a);
    }) as typeof client.execute;
    expect(await repo.cardsToEnrich(deck.id, 0)).toEqual({ cards: [], remaining: 2 });
    expect(selects).toBe(0);
    expect((await repo.cardsToEnrich(deck.id, 1)).cards).toHaveLength(1);
  });
});
