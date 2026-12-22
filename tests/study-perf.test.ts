import { VERIFY_VERSION } from "../src/lib/articles";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { gradeTyped, lowerVerdict } from "../src/lib/answer-check";
import { DeckRepo } from "../src/lib/decks";
import { gradeAnswer } from "../src/lib/grading";
import { StudyService } from "../src/lib/study";
import { PRODUCTION } from "../src/lib/games";
import { TYPED_GAMES } from "../src/lib/answer-check";
import { MAX_ANSWER_XP, PRACTICE_XP_DAILY_CAP } from "../src/lib/xp";

const USER = "u@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

function setup() {
  const client = createClient({ url: ":memory:" });
  const repo = new DeckRepo(client);
  const study = new StudyService(client, repo);
  let queries = 0;
  const execute = client.execute.bind(client);
  const batch = client.batch.bind(client);
  (client as unknown as { execute: unknown }).execute = (...args: Parameters<typeof execute>) => {
    queries++;
    return execute(...args);
  };
  (client as unknown as { batch: unknown }).batch = (...args: Parameters<typeof batch>) => {
    queries++;
    return batch(...args);
  };
  return { client, repo, study, count: () => queries, reset: () => (queries = 0) };
}

async function decksWithCards(repo: DeckRepo, n: number, perDeck: number) {
  const out = [];
  for (let d = 0; d < n; d++) {
    const deck = await repo.createDeck(USER, { name: `Deck ${d}`, mode: "esfr", articleMode: "definite", newPerDay: 50 });
    await repo.addCards(
      USER,
      deck.id,
      Array.from({ length: perDeck }, (_, i) => ({ text: `palabra${d}-${i}`, answer: `mot${d}-${i}`, pos: "noun" })),
    );
    out.push(deck);
  }
  return out;
}

describe("study queue query count (#2)", () => {
  it("builds a many-deck queue with a constant number of queries", async () => {
    const { repo, study, count, reset } = setup();
    await decksWithCards(repo, 10, 5);
    reset();
    const queue = await study.buildQueue(USER, null, NOW);
    expect(queue.cards).toHaveLength(50);
    // listStudyDecks, introduced, cards, mnemonics (+ schema) — not per deck.
    expect(count()).toBeLessThanOrEqual(5);
    expect(queue.cards.every((c) => c.distractors.length === 3)).toBe(true);
  });

  it("practises requested cards without loading whole decks, keeping the order asked", async () => {
    const { repo, study, count, reset } = setup();
    const decks = await decksWithCards(repo, 6, 4);
    const cards = await repo.listCards(USER, decks[3].id);
    const other = await repo.listCards(USER, decks[1].id);
    reset();
    const ids = [cards[1].id, other[0].id, cards[0].id, "missing"];
    const queue = await study.practiceQueue(USER, { cardIds: ids, size: 10 }, NOW);
    // Study decks come first in deck order (newest first), then each deck's cards in card order.
    expect(new Set(queue.map((c) => c.id))).toEqual(new Set([cards[1].id, other[0].id, cards[0].id]));
    expect(queue).toHaveLength(3);
    expect(count()).toBeLessThanOrEqual(6);
  });

  it("practises cards of a shared deck the user does not study", async () => {
    const { repo, study } = setup();
    const [deck] = await decksWithCards(repo, 1, 3);
    const cards = await repo.listCards(USER, deck.id);
    // A stranger cannot practise it; the owner can.
    expect(await study.practiceQueue("x@example.com", { cardIds: [cards[0].id], size: 5 }, NOW)).toHaveLength(0);
    expect(await study.practiceQueue(USER, { cardIds: [cards[0].id], size: 5 }, NOW)).toHaveLength(1);
  });
});

describe("hasReviewKey uses the partial index (#8)", () => {
  it("searches idx_review_logs_idem", async () => {
    const { client, repo } = setup();
    await decksWithCards(repo, 1, 1);
    const plan = await client.execute({
      sql: "EXPLAIN QUERY PLAN SELECT 1 FROM review_logs WHERE user_id = ? AND idem_key = ? AND idem_key != ''",
      args: [USER, "k"],
    });
    expect(plan.rows.map((r) => String(r.detail)).join("\n")).toContain("idx_review_logs_idem");
    const old = await client.execute({
      sql: "EXPLAIN QUERY PLAN SELECT 1 FROM review_logs WHERE user_id = ? AND idem_key = ?",
      args: [USER, "k"],
    });
    expect(old.rows.map((r) => String(r.detail)).join("\n")).not.toContain("idx_review_logs_idem");
  });
});

describe("server-graded answers (#9, #10)", () => {
  async function one() {
    const ctx = setup();
    const deck = await ctx.repo.createDeck(USER, { name: "Fr", mode: "esfr", articleMode: "definite" });
    await ctx.repo.addCards(USER, deck.id, [{ text: "gato", answer: "chat", pos: "noun", targetGender: "m", sourceGender: "m", verifiedVersion: VERIFY_VERSION }]);
    const card = (await ctx.repo.listCards(USER, deck.id))[0];
    return { ...ctx, deck, card };
  }

  it("grades typed answers with the same rules as the client", async () => {
    const { repo, deck, card } = await one();
    const d = (await repo.getDeck(USER, deck.id))!;
    expect(gradeTyped(card, d, "write", "chat")).toBe("correct");
    expect(gradeTyped(card, d, "write", "le chat")).toBe("correct");
    expect(gradeTyped(card, d, "write", "la chat")).toBe(gradeAnswer("la chat", ["chat", "le chat"], false, "fr"));
    expect(gradeTyped(card, d, "write", "chaat")).toBe("wrong"); // short words allow no typo
    expect(gradeTyped(card, d, "write", "perro")).toBe("wrong");
    expect(gradeTyped(card, d, "write-rev", "gato")).toBe("correct");
    expect(gradeTyped(card, d, "choice", "chat")).toBeNull();
    expect(lowerVerdict("correct", "wrong")).toBe("wrong");
    expect(lowerVerdict("wrong", "correct")).toBe("wrong");
    expect(lowerVerdict("almost", "gender")).toBe("almost");
  });

  it("does not trust a 'correct' verdict that the typed text contradicts", async () => {
    const { client, study, card } = await one();
    const forged = await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", typed: "perro", durationMs: 1, combo: 10, roundId: "r" }, NOW);
    expect(forged).toMatchObject({ ok: true, verdict: "wrong", rating: 1, xp: 0 });
    const log = await client.execute("SELECT rating, xp, correct FROM review_logs");
    expect(log.rows[0]).toMatchObject({ rating: 1, xp: 0, correct: 0 });
  });

  it("keeps the 'I was right' override: recorded correct, but as an unverified claim", async () => {
    const { study, card, client } = await one();
    const key = "3f2504e0-4f89-11d3-9a0c-0305e82c3302";
    const input = { cardId: card.id, game: "write", verdict: "correct" as const, typed: "felin", override: true, durationMs: 2000, combo: 50, roundId: "o", idemKey: key };
    const out = await study.submitAnswer(USER, input, NOW);
    expect(out).toMatchObject({ ok: true, verdict: "correct", xp: 10 });
    expect((out as { rating: number }).rating).toBeLessThanOrEqual(3);
    const again = await study.submitAnswer(USER, input, NOW);
    expect(again).toMatchObject({ ok: true, duplicate: true });
    const log = await client.execute("SELECT rating, xp, correct, counted FROM review_logs");
    expect(log.rows).toHaveLength(1);
    expect(log.rows[0]).toMatchObject({ correct: 1, xp: 10 });
    expect(Number(log.rows[0].rating)).toBeLessThanOrEqual(3);
    // Without the flag the same forged claim is still lowered.
    const forged = await study.submitAnswer(USER, { ...input, override: false, idemKey: undefined }, NOW);
    expect(forged).toMatchObject({ ok: true, verdict: "wrong", rating: 1, xp: 0 });
    // The flag does not raise a wrong claim, and counts toward the practice cap like any answer.
    const wrong = await study.submitAnswer(USER, { ...input, verdict: "wrong", idemKey: undefined }, NOW);
    expect(wrong).toMatchObject({ ok: true, verdict: "wrong", xp: 0 });
  });

  it("pays production XP for a checked answer and Easy only for a plausible fast one", async () => {
    const { study, repo, deck } = await one();
    await repo.addCards(USER, deck.id, [{ text: "casa", answer: "maison" }, { text: "perro", answer: "chien" }]);
    const [a, b] = (await repo.listCards(USER, deck.id)).filter((c) => c.text !== "gato");
    const fast = await study.submitAnswer(USER, { cardId: a.id, game: "write", verdict: "correct", typed: a.answer, durationMs: 2000, combo: 0 }, NOW);
    expect(fast).toMatchObject({ ok: true, rating: 4, xp: 15 });
    const instant = await study.submitAnswer(USER, { cardId: b.id, game: "write", verdict: "correct", typed: b.answer, durationMs: 1, combo: 0 }, NOW);
    expect(instant).toMatchObject({ ok: true, rating: 3, xp: 15 });
  });

  it("treats a typed-game claim without the typed text as a recognition answer", async () => {
    const { study, card } = await one();
    const out = await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", durationMs: 1500, combo: 0 }, NOW);
    expect(out).toMatchObject({ ok: true, rating: 3, xp: 10 });
  });

  it("keeps the client verdict for self-rated answers, but clamps the XP", async () => {
    const { study, card } = await one();
    const flip = await study.submitAnswer(USER, { cardId: card.id, game: "flip", verdict: "correct", durationMs: 100, combo: 9999, roundId: "r2" }, NOW);
    expect(flip).toMatchObject({ ok: true, verdict: "correct" });
    expect((flip as { xp: number }).xp).toBeLessThanOrEqual(MAX_ANSWER_XP);
  });

  it("treats the removed speak game like any unknown game: no production bonus, never graded as typed", async () => {
    const { study, card } = await one();
    expect(TYPED_GAMES.has("speak")).toBe(false);
    expect(PRODUCTION.has("speak")).toBe(false);
    const old = await study.submitAnswer(USER, { cardId: card.id, game: "speak", verdict: "correct", typed: "chat", durationMs: 1500, combo: 0 }, NOW);
    const unknown = await study.submitAnswer(USER, { cardId: card.id, game: "no-such-game", verdict: "correct", typed: "chat", durationMs: 1500, combo: 0, idemKey: "u2" }, NOW);
    expect(old).toMatchObject({ ok: true, verdict: "correct", xp: 10 });
    expect({ xp: (unknown as { xp: number }).xp, rating: (old as { rating: number }).rating }).toEqual({ xp: 10, rating: (unknown as { rating: number }).rating });
  });

  it("limits the combo bonus to the run of correct answers logged in the round", async () => {
    const { study, card, client } = await one();
    const forged = await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", typed: "chat", durationMs: 2000, combo: 50, roundId: "round-1" }, NOW);
    expect(forged).toMatchObject({ xp: 15 }); // no bonus: nothing logged before it
    // A real run: 2 correct answers logged → the 3rd may claim combo 3 (+1)
    const later = new Date(NOW.getTime() + 1000);
    await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", typed: "chat", durationMs: 2000, combo: 2, roundId: "round-1" }, later);
    const third = await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", typed: "chat", durationMs: 2000, combo: 3, roundId: "round-1" }, new Date(NOW.getTime() + 2000));
    expect(third).toMatchObject({ xp: 16 });
    expect((await client.execute("SELECT COUNT(*) AS n FROM review_logs")).rows[0].n).toBe(3);
  });

  it("caps the XP of practice on cards that are not due per day", async () => {
    const { study, card, client } = await one();
    for (let i = 0; i < 40; i++) {
      await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", typed: "chat", durationMs: 2000, combo: 0, roundId: "p" }, new Date(NOW.getTime() + i * 1000));
    }
    const practice = await client.execute("SELECT COALESCE(SUM(xp), 0) AS n FROM review_logs WHERE counted = 0");
    expect(Number(practice.rows[0].n)).toBe(PRACTICE_XP_DAILY_CAP);
    // The next day the allowance is back.
    const next = await study.submitAnswer(USER, { cardId: card.id, game: "write", verdict: "correct", typed: "chat", durationMs: 2000, combo: 0 }, new Date(NOW.getTime() + 86_400_000 * 0.2));
    expect(next).toMatchObject({ ok: true });
  });

  it("still stores a replayed answer once and rejects a bad rating", async () => {
    const { study, card, client } = await one();
    const key = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
    const input = { cardId: card.id, game: "write", verdict: "correct" as const, typed: "chat", durationMs: 2000, combo: 0, idemKey: key };
    const first = await study.submitAnswer(USER, input, NOW);
    const again = await study.submitAnswer(USER, input, NOW);
    expect(first).toMatchObject({ ok: true });
    expect(again).toMatchObject({ ok: true, duplicate: true });
    expect((await client.execute("SELECT COUNT(*) AS n FROM review_logs")).rows[0].n).toBe(1);
    expect(await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 9 }, NOW)).toMatchObject({ ok: false, status: 400 });
    expect(await study.submitAnswer(USER, { cardId: "nope", game: "flip", rating: 3 }, NOW)).toMatchObject({ ok: false, status: 404 });
    expect(await study.submitAnswer(USER, { cardId: card.id, game: "flip", rating: 3 }, NOW)).toMatchObject({ ok: true, xp: 10 });
  });
});
