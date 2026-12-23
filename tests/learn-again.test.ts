import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { DeckRepo } from "../src/lib/decks";
import { LEARN_AHEAD_MS, comesBackIn, nextFirst, settle } from "../src/lib/learn-again";
import { StudyService } from "../src/lib/study";

const USER = "u@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const later = (seconds: number) => new Date(NOW.getTime() + seconds * 1000);

describe("which cards come back in the session", () => {
  it("those due within 20 minutes, like Anki", () => {
    expect(comesBackIn("<1m")).toBe(0);
    expect(comesBackIn("1m")).toBe(60_000);
    expect(comesBackIn("20m")).toBe(1_200_000);
    for (const label of ["21m", "14h", "5d", "2mo", "1.2y", ""]) expect(comesBackIn(label), label).toBeNull();
  });
  it("waits for its time while there are other cards, then goes first", () => {
    const back = { id: "back", backAt: 100 };
    const rest = [{ id: "a" }, { id: "b" }, back];
    expect(nextFirst(rest, 50).map((c) => c.id)).toEqual(["a", "b", "back"]);
    expect(nextFirst(rest, 100).map((c) => c.id)).toEqual(["back", "a", "b"]);
  });
  it("comes at once when nothing else is left, the longest waiting first", () => {
    expect(nextFirst([{ id: "y", backAt: 900 }, { id: "x", backAt: 500 }], 0).map((c) => c.id)).toEqual(["x", "y"]);
    expect(nextFirst([], 0)).toEqual([]);
  });
});

describe("the server's answer", () => {
  const card = (id: string, backAt?: number) => ({ id, backAt, intervals: "old" });
  it("gives a waiting card its new times and date, and leaves the others alone", () => {
    const queue = [card("a"), card("b"), card("a", 100)];
    expect(settle(queue, 1, "a", { intervals: "new", due: 700 }, 0)).toEqual([queue[0], queue[1], { id: "a", backAt: 700, intervals: "new" }]);
  });
  it("takes a card that is due too late out of the pile, but never the one in play", () => {
    const far = { intervals: "new", due: LEARN_AHEAD_MS + 1 };
    expect(settle([card("a"), card("b"), card("a", 100)], 1, "a", far, 0).map((c) => c.id)).toEqual(["a", "b"]);
    expect(settle([card("a"), card("a", 100)], 1, "a", far, 0)).toHaveLength(2);
  });
});

describe("answering a card that came back", () => {
  async function setup() {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const study = new StudyService(client, repo);
    const deck = await repo.createDeck(USER, { name: "D", mode: "fres", articleMode: "none" });
    await repo.addCards(USER, deck.id, [{ text: "chat", answer: "gato" }]);
    const { cards } = await study.buildQueue(USER, deck.id, NOW);
    return { study, card: cards[0] };
  }

  it("counts although its minute is not over, and brings the new times", async () => {
    const { study, card } = await setup();
    expect(comesBackIn(card.intervals.again)).not.toBeNull();
    expect(comesBackIn(card.intervals.good)).toBeNull();
    const again = await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 1 }, NOW);
    if (!again.ok) throw new Error(again.error);
    expect(again.intervals?.good).toMatch(/\d/);
    const good = await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 3 }, later(10));
    expect(good).toMatchObject({ ok: true, counted: true });
    // Anki's steps: a minute, ten minutes, then a day.
    if (good.ok) expect(Date.parse(good.due)).toBeGreaterThan(later(5 * 60).getTime());
    const known = await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 3 }, later(20));
    expect(known).toMatchObject({ ok: true, counted: true });
    if (known.ok) {
      expect(Date.parse(known.due)).toBeGreaterThan(later(12 * 3600).getTime());
      expect(comesBackIn(known.intervals?.good ?? "")).toBeNull();
    }
  });
  it("does not count twice once it is learned, nor early in the other games", async () => {
    const { study, card } = await setup();
    await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 1 }, NOW);
    expect(await study.submitAnswer(USER, { cardId: card.id, game: "choice", verdict: "correct" }, later(5))).toMatchObject({ counted: false });
    await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 4 }, later(10));
    expect(await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 4 }, later(20))).toMatchObject({ counted: false });
  });
});
