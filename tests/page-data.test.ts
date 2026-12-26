import { createClient } from "@libsql/client";
import { describe, expect, it, vi } from "vitest";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { ProgressService } from "../src/lib/progress";
import { StudyService } from "../src/lib/study";
import { TeacherRepo } from "../src/lib/teacher";
import { ChallengeRepo } from "../src/lib/challenges";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const TZ = "Europe/Madrid";

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [email, NOW.toISOString()],
    });
  }
  const decks = new DeckRepo(client);
  const groups = new GroupRepo(client);
  const study = new StudyService(client, decks);
  const progress = new ProgressService(client);
  return { client, decks, groups, study, progress };
}

describe("home summary (#4)", () => {
  it("gives the same today / goal / streak as the full progress, with fewer queries", async () => {
    const { client, decks, study, progress } = await setup();
    const deck = await decks.createDeck(ANA, { name: "D", mode: "esfr", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [{ text: "gato", answer: "chat" }, { text: "casa", answer: "maison" }]);
    const queue = await study.buildQueue(ANA, deck.id, NOW, TZ);
    for (const [i, card] of queue.cards.entries()) {
      await study.submitReview(ANA, card.id, 3, 900, new Date(NOW.getTime() - i * 86_400_000), { xp: 10 });
    }
    let queries = 0;
    const execute = client.execute.bind(client);
    (client as unknown as { execute: unknown }).execute = (...args: Parameters<typeof execute>) => {
      queries++;
      return execute(...args);
    };
    const summary = await progress.getTodaySummary(ANA, NOW, TZ);
    const summaryQueries = queries;
    queries = 0;
    const full = await progress.getProgress(ANA, NOW, TZ);
    expect(summary).toEqual({ doneToday: full.doneToday, goal: full.goal, streak: full.streak, freezesLeft: full.freezesLeft });
    expect(summary.streak).toBeGreaterThan(0);
    expect(summaryQueries).toBe(2);
    expect(queries).toBeGreaterThanOrEqual(10);
  });
});

describe("stats page (#7)", () => {
  it("shares the 400-day activity between both views without changing any number", async () => {
    const { decks, study, progress } = await setup();
    const deck = await decks.createDeck(ANA, { name: "D", mode: "esfr", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [{ text: "gato", answer: "chat" }, { text: "casa", answer: "maison" }]);
    const queue = await study.buildQueue(ANA, deck.id, NOW, TZ);
    for (const [i, card] of queue.cards.entries()) await study.submitReview(ANA, card.id, 3, 900, new Date(NOW.getTime() - i * 86_400_000));
    const activity = progress.activityDays(ANA, NOW, TZ);
    const [stats, full] = await Promise.all([study.getStats(ANA, NOW, TZ, activity), progress.getProgress(ANA, NOW, TZ, activity)]);
    expect(stats).toEqual(await study.getStats(ANA, NOW, TZ));
    expect(full).toEqual(await progress.getProgress(ANA, NOW, TZ));
  });
});

describe("group page (#3)", () => {
  it("helpers given the loaded group return the same and skip the membership lookup", async () => {
    const { groups, decks, client } = await setup();
    const created = await groups.createGroup(ANA, { name: "Clase" });
    if (!created.ok) throw new Error("group");
    expect((await groups.invite(ANA, created.value.id, BEN)).ok).toBe(true);
    const deck = await decks.createDeck(ANA, { name: "U", mode: "fres", articleMode: "definite" });
    await groups.shareDeck(ANA, deck.id, created.value.id, "view");
    const group = (await groups.getGroup(ANA, created.value.id))!;
    const challenges = new ChallengeRepo(client);

    const spy = vi.spyOn(GroupRepo.prototype, "getGroup");
    const withKnown = [
      await groups.listMembers(ANA, group.id, group),
      await groups.listInvites(ANA, group.id, group),
      await groups.listGroupDecks(ANA, group.id, group),
      await groups.listActivity(ANA, group.id, 25, group),
      await new TeacherRepo(client, groups).listAnnouncements(ANA, group.id, group),
      await challenges.list(ANA, group.id, 5, group),
    ];
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    expect(withKnown[0]).toEqual(await groups.listMembers(ANA, group.id));
    expect(withKnown[2]).toEqual(await groups.listGroupDecks(ANA, group.id));
    expect(withKnown[3]).toEqual(await groups.listActivity(ANA, group.id, 25));
    // A group the user does not belong to still yields nothing when nothing is passed.
    expect(await groups.listMembers("x@example.com", group.id)).toEqual([]);
  });

  it("reads the words of many decks in one query", async () => {
    const { decks, client } = await setup();
    const a = await decks.createDeck(ANA, { name: "A", mode: "fres", articleMode: "definite" });
    const b = await decks.createDeck(ANA, { name: "B", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, a.id, [{ text: "chat", answer: "gato" }]);
    await decks.addCards(ANA, b.id, [{ text: "chien", answer: "perro" }, { text: "maison", answer: "casa" }]);
    let queries = 0;
    const execute = client.execute.bind(client);
    (client as unknown as { execute: unknown }).execute = (...args: Parameters<typeof execute>) => {
      queries++;
      return execute(...args);
    };
    const words = await decks.cardWordsForDecks([a.id, b.id, "none"]);
    expect(queries).toBe(1);
    expect(words.get(a.id)).toEqual([{ text: "chat", answer: "gato" }]);
    expect(words.get(b.id)).toHaveLength(2);
    expect(words.get("none")).toEqual([]);
  });
});

describe("continue rows on home (#4)", () => {
  it("looks up decks only until enough rows are found and skips sessions of deleted decks", async () => {
    vi.resetModules();
    const getDeck = vi.fn(async (_u: string, id: string) => (id === "gone" ? null : { id, name: id, emoji: "", color: "" }));
    vi.doMock("../src/lib/decks", () => ({ getDeckRepo: () => ({ getDeck }) }));
    vi.doMock("../src/lib/study-sessions", () => ({
      getStudySessions: () => ({
        listUnfinished: async () => [{ id: "s1", lang: "fr", deckIds: ["gone"] }, { id: "e1", lang: "en", deckIds: ["d1"] }, { id: "s2", lang: "fr", deckIds: ["d2"] }, { id: "s3", lang: "fr", deckIds: ["d3"] }],
      }),
    }));
    const { loadContinueRows } = await import("../src/lib/study-options");
    const one = await loadContinueRows("a@example.com", "fr", 1);
    expect(one.map((r) => r.session.id)).toEqual(["s2"]);
    expect(getDeck).toHaveBeenCalledTimes(2);
    const all = await loadContinueRows("a@example.com", "fr");
    expect(all.map((r) => r.session.id)).toEqual(["s2", "s3"]);
    // Only the rounds of the language on screen.
    expect((await loadContinueRows("a@example.com", "en")).map((r) => r.session.id)).toEqual(["e1"]);
    vi.doUnmock("../src/lib/decks");
    vi.doUnmock("../src/lib/study-sessions");
  });
});

describe("study picker options (#2)", () => {
  it("loads the cards of all study decks together, not deck by deck", async () => {
    vi.resetModules();
    const decks = [
      { id: "a", name: "A", emoji: "", color: "", mode: "fres", articleMode: "definite" },
      { id: "b", name: "B", emoji: "", color: "", mode: "fres", articleMode: "definite" },
    ];
    const card = (id: string, deckId: string) => ({ id, deckId, text: "t", answer: "a", pos: "noun", sourceGender: "m", targetGender: "m", exampleFr: "", femForm: "", fsrs: "", due: "" });
    const listCards = vi.fn();
    const listCardsForDecks = vi.fn(async () => new Map([["a", [card("1", "a"), card("2", "a")]], ["b", [card("3", "b")]]]));
    vi.doMock("../src/lib/decks", () => ({ getDeckRepo: () => ({ listStudyDecks: async () => decks, listCards, listCardsForDecks }) }));
    vi.doMock("../src/lib/study", () => ({ getStudy: () => ({ deckCounts: async () => new Map([["a", { due: 1, fresh: 2 }]]) }) }));
    vi.doMock("../src/lib/study-sessions", () => ({ getStudySessions: () => ({}) }));
    const { loadStudyOptions } = await import("../src/lib/study-options");
    const options = await loadStudyOptions("a@example.com");
    expect(listCards).not.toHaveBeenCalled();
    expect(listCardsForDecks).toHaveBeenCalledTimes(1);
    expect(options.map((o) => [o.id, o.due, o.fresh])).toEqual([["a", 1, 2], ["b", 0, 0]]);
    vi.doUnmock("../src/lib/decks");
    vi.doUnmock("../src/lib/study");
    vi.doUnmock("../src/lib/study-sessions");
  });
});
