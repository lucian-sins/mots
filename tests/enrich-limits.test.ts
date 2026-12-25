import { describe, expect, it, vi } from "vitest";
import { mapPool } from "../src/lib/pool";

describe("mapPool", () => {
  it("keeps the order and never runs more than `limit` at once", async () => {
    let active = 0;
    let peak = 0;
    const out = await mapPool([1, 2, 3, 4, 5, 6, 7], 3, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5 - (n % 3)));
      active--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12, 14]);
    expect(peak).toBe(3);
    expect(await mapPool([], 3, async (n) => n)).toEqual([]);
  });
});

describe("card creation with enrich (#5)", () => {
  async function post(count: number) {
    vi.resetModules();
    let active = 0;
    let peak = 0;
    const wordInfo = vi.fn(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
      return { gender: "m", ipa: "/x/" };
    });
    const addCards = vi.fn(async (_u: string, _d: string, items: unknown[]) => ({ added: items.length, skipped: 0, ids: [], results: [] }));
    vi.doMock("../src/lib/decks", () => ({
      getDeckRepo: () => ({ getDeck: async () => ({ id: "d", name: "D", mode: "fres", access: "owner" }), addCards }),
    }));
    vi.doMock("../src/lib/kaikki", () => ({ getKaikki: () => ({ wordInfo }) }));
    vi.doMock("../src/lib/groups", () => ({ getGroups: () => ({ addDeckActivity: async () => undefined }) }));
    const { POST, MAX_ENRICH_NOW } = await import("../src/pages/api/decks/[id]/cards");
    const items = Array.from({ length: count }, (_, i) => ({ text: `mot${i}`, answer: `palabra${i}` }));
    const response = await POST({
      request: new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items, enrich: true }) }),
      locals: { user: { email: "a@example.com" } },
      params: { id: "d" },
    } as never);
    return { response, wordInfo, addCards, peak: () => peak, max: MAX_ENRICH_NOW };
  }

  it("looks up only the first cards, three at a time, and still saves every card", async () => {
    const { response, wordInfo, addCards, peak, max } = await post(40);
    expect(response.status).toBe(200);
    expect((await response.json()) as { added: number }).toMatchObject({ added: 40 });
    const saved = addCards.mock.calls[0][2] as { sourceGender: string }[];
    expect(saved).toHaveLength(40);
    expect(saved.slice(0, max).every((c) => c.sourceGender === "m")).toBe(true);
    expect(saved[max].sourceGender).toBe("");
    expect(wordInfo.mock.calls.length).toBeLessThanOrEqual(max * 2);
    expect(peak()).toBeLessThanOrEqual(3);
  });
});

describe("deck audio route (#5)", () => {
  it("reads the body through readBody (size capped) and tolerates no body", async () => {
    vi.resetModules();
    const retry = vi.fn(async () => ({ processed: 0, remaining: 0, found: 0, checked: 0 }));
    vi.doMock("../src/lib/decks", async (original) => ({
      ...(await original<typeof import("../src/lib/decks")>()),
      getDeckRepo: () => ({ getDeck: async () => ({ id: "d", access: "owner" }) }),
    }));
    vi.doMock("../src/lib/enrich", () => ({ retryDeckAudio: retry }));
    const { POST } = await import("../src/pages/api/decks/[id]/audio");
    const locals = { user: { email: "a@example.com" } };
    const past = "2026-01-01T00:00:00.000Z";
    await POST({ request: new Request("http://x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ before: past }) }), locals, params: { id: "d" } } as never);
    expect(retry.mock.calls[0][2]).toBe(past);
    await POST({ request: new Request("http://x", { method: "POST" }), locals, params: { id: "d" } } as never);
    expect(retry.mock.calls[1][2]).toBeUndefined();
    await expect(
      POST({ request: new Request("http://x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ before: "x".repeat(10_000) }) }), locals, params: { id: "d" } } as never),
    ).rejects.toThrow();
  });
});
