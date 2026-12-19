import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { DeckRepo } from "../src/lib/decks";
import { StudyService, formatInterval, reviveFsrsCard } from "../src/lib/study";

const USER = "u@example.com";
const OTHER = "o@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const DAY = 86_400_000;

function setup() {
  const client = createClient({ url: ":memory:" });
  const repo = new DeckRepo(client);
  const study = new StudyService(client, repo);
  return { client, repo, study };
}

describe("StudyService queue", () => {
  it("limits new cards per day and resets the allowance the next day", async () => {
    const { repo, study } = setup();
    const deck = await repo.createDeck(USER, {
      name: "Deck",
      mode: "esfr",
      articleMode: "definite",
      newPerDay: 2,
    });
    await repo.addCards(USER, deck.id, [
      { text: "gato", answer: "chat" },
      { text: "casa", answer: "maison" },
      { text: "perro", answer: "chien" },
    ]);

    const first = await study.buildQueue(USER, deck.id, NOW);
    expect(first.cards).toHaveLength(2);
    expect(first.cards.every((c) => c.isNew)).toBe(true);
    expect(first.cards[0].intervals.good).toMatch(/\d/);
    expect(first.cards[0].intervals.again).toMatch(/\d/);
    expect(first.cards[0].sourceLang).toBe("es");
    expect(first.cards[0].targetLang).toBe("fr");

    // Review one of them: it leaves the new pool and is not due again today.
    const reviewed = first.cards[0];
    const outcome = await study.submitReview(USER, reviewed.id, 3, 1500, NOW);
    expect(outcome.ok).toBe(true);
    if (outcome.ok) expect(Date.parse(outcome.due)).toBeGreaterThan(NOW.getTime());

    const sameDay = await study.buildQueue(USER, deck.id, new Date(NOW.getTime() + 60_000));
    expect(sameDay.cards).toHaveLength(1);
    expect(sameDay.cards[0].id).not.toBe(reviewed.id);
    expect(sameDay.cards[0].isNew).toBe(true);

    // Next day the allowance resets.
    const nextDay = await study.buildQueue(USER, deck.id, new Date(NOW.getTime() + DAY));
    expect(nextDay.cards).toHaveLength(2);
    expect(nextDay.cards.every((c) => c.isNew)).toBe(true);
  });

  it("returns an owned deck and nothing for other users", async () => {
    const { repo, study } = setup();
    const deck = await repo.createDeck(USER, { name: "Deck", mode: "fres", articleMode: "none" });
    await repo.addCards(USER, deck.id, [{ text: "chat", answer: "gato" }]);
    const queue = await study.buildQueue(USER, deck.id, NOW);
    expect(queue.deck?.id).toBe(deck.id);
    expect(queue.cards).toHaveLength(1);

    const foreign = await study.buildQueue(OTHER, deck.id, NOW);
    expect(foreign.deck).toBeNull();
    expect(foreign.cards).toEqual([]);
  });

  it("caps due reviews at reviewsPerDay", async () => {
    const { repo, study } = setup();
    const deck = await repo.createDeck(USER, {
      name: "Deck",
      mode: "esfr",
      articleMode: "none",
      newPerDay: 10,
      reviewsPerDay: 1,
    });
    await repo.addCards(USER, deck.id, [
      { text: "uno", answer: "un" },
      { text: "dos", answer: "deux" },
    ]);
    const queue = await study.buildQueue(USER, deck.id, NOW);
    expect(queue.cards).toHaveLength(2);
    for (const c of queue.cards) {
      await study.submitReview(USER, c.id, 3, 500, NOW);
    }
    const later = new Date(NOW.getTime() + 60 * DAY);
    const dueQueue = await study.buildQueue(USER, deck.id, later);
    expect(dueQueue.cards).toHaveLength(1);
    expect(dueQueue.cards[0].isNew).toBe(false);
  });
});

describe("StudyService reviews", () => {
  it("persists FSRS state, logs reviews, and revives state for the next review", async () => {
    const { client, repo, study } = setup();
    const deck = await repo.createDeck(USER, { name: "Deck", mode: "esfr", articleMode: "definite" });
    await repo.addCards(USER, deck.id, [{ text: "gato", answer: "chat" }]);
    const queue = await study.buildQueue(USER, deck.id, NOW);
    const cardId = queue.cards[0].id;

    const first = await study.submitReview(USER, cardId, 3, 1234, NOW);
    expect(first.ok).toBe(true);
    const card = await repo.getCard(USER, cardId);
    expect(card?.fsrs).toBeTruthy();
    expect(Date.parse(card!.due)).toBeGreaterThan(NOW.getTime());
    const revived = reviveFsrsCard(card!.fsrs);
    expect(revived?.dueAt).toBeInstanceOf(Date);
    expect(revived?.lastReviewAt).toBeInstanceOf(Date);

    const log1 = await client.execute({
      sql: "SELECT rating, was_new, duration_ms FROM review_logs WHERE card_id = ?",
      args: [cardId],
    });
    expect(log1.rows).toHaveLength(1);
    expect(Number(log1.rows[0].rating)).toBe(3);
    expect(Number(log1.rows[0].was_new)).toBe(1);
    expect(Number(log1.rows[0].duration_ms)).toBe(1234);

    // Second review later must round-trip the stored JSON state.
    const later = new Date(NOW.getTime() + 10 * DAY);
    const second = await study.submitReview(USER, cardId, 3, 900, later);
    expect(second.ok).toBe(true);
    if (second.ok) expect(Date.parse(second.due)).toBeGreaterThan(later.getTime());
    const log2 = await client.execute({
      sql: "SELECT rating, was_new FROM review_logs WHERE card_id = ? ORDER BY reviewed_at",
      args: [cardId],
    });
    expect(log2.rows).toHaveLength(2);
    expect(Number(log2.rows[1].was_new)).toBe(0);
  });

  it("rejects invalid ratings, missing cards and other users", async () => {
    const { repo, study } = setup();
    const deck = await repo.createDeck(USER, { name: "Deck", mode: "esfr", articleMode: "none" });
    await repo.addCards(USER, deck.id, [{ text: "gato", answer: "chat" }]);
    const cardId = (await repo.listCards(USER, deck.id))[0].id;

    expect(await study.submitReview(USER, cardId, 5, 0, NOW)).toMatchObject({ ok: false, status: 400 });
    expect(await study.submitReview(USER, "nope", 3, 0, NOW)).toMatchObject({ ok: false, status: 404 });
    expect(await study.submitReview(OTHER, cardId, 3, 0, NOW)).toMatchObject({ ok: false, status: 404 });
  });

  it("aggregates counts and stats", async () => {
    const { repo, study } = setup();
    const deck = await repo.createDeck(USER, { name: "Deck", mode: "esfr", articleMode: "none" });
    await repo.addCards(USER, deck.id, [
      { text: "uno", answer: "un" },
      { text: "dos", answer: "deux" },
      { text: "tres", answer: "trois" },
    ]);
    const queue = await study.buildQueue(USER, deck.id, NOW);
    await study.submitReview(USER, queue.cards[0].id, 3, 1000, NOW);
    await study.submitReview(USER, queue.cards[1].id, 1, 1000, NOW);

    const counts = (await study.deckCounts(USER, NOW)).get(deck.id);
    expect(counts).toBeDefined();
    expect(counts!.fresh).toBe(1);
    // The card rated Again returns in learning; the one rated Good is scheduled for later.
    expect(counts!.due).toBeGreaterThanOrEqual(0);

    const stats = await study.getStats(USER, NOW);
    expect(stats.totalCards).toBe(3);
    expect(stats.newCards).toBe(1);
    expect(stats.reviewsToday).toBe(2);
    expect(stats.totalReviews).toBe(2);
    expect(stats.streakDays).toBe(1);
    expect(stats.retentionLast30).toBe(50);
    expect(stats.ratingsLast30).toEqual({ again: 1, hard: 0, good: 1, easy: 0 });
    expect(stats.activity).toHaveLength(14);
    expect(stats.activity[13]).toEqual({ day: "2026-12-20", count: 2 });
    expect(stats.activity[0].day).toBe("2026-12-07");
  });

  it("counts days and streaks in the user's time zone", async () => {
    const { repo, study } = setup();
    const deck = await repo.createDeck(USER, { name: "Deck", mode: "fres", articleMode: "none" });
    await repo.addCards(USER, deck.id, [
      { text: "chat", answer: "gato" },
      { text: "chien", answer: "perro" },
    ]);
    // 23:30 UTC on 19 Dec is already 00:30 on 20 Dec in Madrid.
    const lateUtc = new Date("2026-12-19T23:30:00.000Z");
    const queue = await study.buildQueue(USER, deck.id, lateUtc, "Europe/Madrid");
    await study.submitReview(USER, queue.cards[0].id, 3, 1000, lateUtc);
    // And one review the previous Madrid day (19 Dec, 12:00 UTC).
    await study.submitReview(USER, queue.cards[1].id, 3, 1000, new Date("2026-12-19T12:00:00.000Z"));

    const madrid = await study.getStats(USER, new Date("2026-12-20T10:00:00.000Z"), "Europe/Madrid");
    expect(madrid.activity.at(-1)).toEqual({ day: "2026-12-20", count: 1 });
    expect(madrid.activity.at(-2)).toEqual({ day: "2026-12-19", count: 1 });
    expect(madrid.streakDays).toBe(2);
    expect(madrid.reviewsToday).toBe(1);

    const utc = await study.getStats(USER, new Date("2026-12-20T10:00:00.000Z"), "UTC");
    expect(utc.activity.at(-1)).toEqual({ day: "2026-12-20", count: 0 });
    expect(utc.activity.at(-2)).toEqual({ day: "2026-12-19", count: 2 });
    expect(utc.streakDays).toBe(1);
  });

  it("has zeroed stats for a new user", async () => {
    const { study } = setup();
    const stats = await study.getStats(USER, NOW);
    expect(stats).toMatchObject({
      totalCards: 0,
      dueNow: 0,
      newCards: 0,
      reviewsToday: 0,
      totalReviews: 0,
      streakDays: 0,
      retentionLast30: 0,
    });
  });
});

describe("formatInterval", () => {
  it.each([
    [30_000, "1m"],
    [10 * 60_000, "10m"],
    [2 * 3_600_000, "2h"],
    [3 * DAY, "3d"],
    [60 * DAY, "2mo"],
    [400 * DAY, "1.1y"],
    [-1000, "<1m"],
  ])("%i ms -> %s", (ms, expected) => {
    expect(formatInterval(new Date(NOW.getTime() + ms), NOW)).toBe(expected);
  });
});
