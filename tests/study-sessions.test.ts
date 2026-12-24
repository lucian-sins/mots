import { VERIFY_VERSION } from "../src/lib/articles";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { DeckRepo } from "../src/lib/decks";
import { StudyService } from "../src/lib/study";
import { EXPIRE_DAYS, MAX_UNFINISHED, StudySessionStore, cleanSessionInput, type StudySessionInput } from "../src/lib/study-sessions";
import { commonGrammar } from "../src/lib/common-words";
import { eligibleCounts, modeUnavailable, sumEligible } from "../src/lib/study-modes";

const USER = "u@example.com";
const OTHER = "o@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const DAY = 86_400_000;
const stats = { correct: 2, answered: 2, combo: 2, bestCombo: 2, newLearned: 1, genderErrors: 0, xp: 30 };

let n = 0;
const input = (patch: Partial<StudySessionInput> = {}): StudySessionInput => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  deckIds: [],
  mode: "write",
  size: 5,
  cardIds: ["a", "b", "c", "d", "e"],
  position: 2,
  stats,
  startedAt: NOW.toISOString(),
  ...patch,
});

function store() {
  return new StudySessionStore(createClient({ url: ":memory:" }));
}

describe("study session store", () => {
  it("saves after each answer and resumes with the position and stats", async () => {
    const s = store();
    const first = input({ position: 1 });
    expect(await s.save(USER, first, NOW)).toBe(true);
    expect(await s.save(USER, { ...first, position: 2 }, new Date(NOW.getTime() + 1000))).toBe(true);
    const got = await s.get(USER, first.id, NOW);
    expect(got?.position).toBe(2);
    expect(got?.cardIds).toEqual(["a", "b", "c", "d", "e"]);
    expect(got?.stats.xp).toBe(30);
    expect(await s.listUnfinished(USER, NOW)).toHaveLength(1);
  });

  it("finishing or discarding removes it from the unfinished list; a finished one cannot be saved again", async () => {
    const s = store();
    const a = input();
    const b = input();
    await s.save(USER, a, NOW);
    await s.save(USER, b, NOW);
    await s.finish(USER, a.id, NOW);
    await s.discard(USER, b.id);
    expect(await s.listUnfinished(USER, NOW)).toHaveLength(0);
    expect(await s.save(USER, a, NOW)).toBe(false);
    // undo of a discard is a new save
    expect(await s.save(USER, b, NOW)).toBe(true);
  });

  it("keeps at most 5 unfinished sessions, dropping the oldest", async () => {
    const s = store();
    const all = Array.from({ length: MAX_UNFINISHED + 2 }, () => input());
    for (const [i, item] of all.entries()) await s.save(USER, item, new Date(NOW.getTime() + i * 1000));
    const list = await s.listUnfinished(USER, new Date(NOW.getTime() + 10_000));
    expect(list).toHaveLength(MAX_UNFINISHED);
    expect(list.map((x) => x.id)).not.toContain(all[0].id);
    expect(list[0].id).toBe(all[all.length - 1].id);
  });

  it("expires after 14 days", async () => {
    const s = store();
    const a = input();
    await s.save(USER, a, NOW);
    expect(await s.get(USER, a.id, new Date(NOW.getTime() + (EXPIRE_DAYS - 1) * DAY))).not.toBeNull();
    const later = new Date(NOW.getTime() + (EXPIRE_DAYS + 1) * DAY);
    expect(await s.get(USER, a.id, later)).toBeNull();
    expect(await s.listUnfinished(USER, later)).toHaveLength(0);
  });

  it("only reaches the user's own sessions", async () => {
    const s = store();
    const a = input();
    await s.save(USER, a, NOW);
    expect(await s.get(OTHER, a.id, NOW)).toBeNull();
    expect(await s.listUnfinished(OTHER, NOW)).toHaveLength(0);
    // another user cannot overwrite, finish or discard it
    expect(await s.save(OTHER, { ...a, position: 5 }, NOW)).toBe(false);
    await s.finish(OTHER, a.id, NOW);
    await s.discard(OTHER, a.id);
    const still = await s.get(USER, a.id, NOW);
    expect(still?.position).toBe(2);
  });

  it("opens a stored session of the removed voice game as the smart mix, and refuses to save a new one", async () => {
    const client = createClient({ url: ":memory:" });
    const s = new StudySessionStore(client);
    const a = input();
    await s.save(USER, a, NOW);
    await client.execute({ sql: "UPDATE study_sessions SET mode = 'speak' WHERE id = ?", args: [a.id] });
    expect((await s.get(USER, a.id, NOW))?.mode).toBe("mix");
    expect((await s.listUnfinished(USER, NOW))[0].mode).toBe("mix");
    expect(cleanSessionInput({ ...a, mode: "speak" }, NOW)).toBeNull();
  });

  it("validates what the client sends", () => {
    const ok = input();
    expect(cleanSessionInput(ok, NOW)?.position).toBe(2);
    expect(cleanSessionInput({ ...ok, id: "x" }, NOW)).toBeNull();
    expect(cleanSessionInput({ ...ok, mode: "nope" }, NOW)).toBeNull();
    expect(cleanSessionInput({ ...ok, cardIds: [] }, NOW)).toBeNull();
    expect(cleanSessionInput({ ...ok, position: 99 }, NOW)?.position).toBe(5);
    expect(cleanSessionInput({ ...ok, size: 7 }, NOW)?.size).toBe(10);
    expect(cleanSessionInput({ ...ok, stats: { xp: -5, correct: "x" } }, NOW)?.stats).toMatchObject({ xp: 0, correct: 0 });
  });
});

describe("resume skips deleted cards", () => {
  it("only the cards that still exist come back", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const study = new StudyService(client, repo);
    const deck = await repo.createDeck(USER, { name: "D", mode: "esfr", articleMode: "definite", newPerDay: 20 });
    const added = await repo.addCards(USER, deck.id, [
      { text: "gato", answer: "chat" },
      { text: "casa", answer: "maison" },
      { text: "perro", answer: "chien" },
    ]);
    await repo.deleteCard(USER, added.ids[1]);
    const cards = await study.practiceQueue(USER, { cardIds: added.ids, size: 50 });
    expect(cards.map((c) => c.id).sort()).toEqual([added.ids[0], added.ids[2]].sort());
  });
});

describe("mode tile eligibility", () => {
  it("disables modes the selected decks have no card for, with the reason", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const plain = await repo.createDeck(USER, { name: "Plain", mode: "esfr", articleMode: "definite", newPerDay: 20 });
    await repo.addCards(USER, plain.id, [{ text: "bien", answer: "bien", pos: "adv" }]);
    const rich = await repo.createDeck(USER, { name: "Rich", mode: "esfr", articleMode: "definite", newPerDay: 20 });
    await repo.addCards(USER, rich.id, [
      { text: "gato", answer: "chat", targetGender: "m", pos: "noun", verifiedVersion: VERIFY_VERSION, exampleFr: "Le chat dort.", femForm: "chatte" },
      { text: "hablar", answer: "parler", pos: "verb" },
    ]);
    const a = eligibleCounts(await repo.listCards(USER, plain.id), plain, commonGrammar);
    const b = eligibleCounts(await repo.listCards(USER, rich.id), rich, commonGrammar);
    expect(modeUnavailable("gender", a)).toBe("gender");
    expect(modeUnavailable("conjugation", a)).toBe("conjugation");
    for (const mode of ["article", "morph", "plural"] as const) expect([modeUnavailable(mode, a), modeUnavailable(mode, b)]).toEqual([mode, null]);
    expect(modeUnavailable("write", a)).toBeNull();
    expect(modeUnavailable("gender", b)).toBeNull();
    expect(modeUnavailable("cloze", b)).toBeNull();
    expect(modeUnavailable("conjugation", b)).toBeNull();
    // all decks: one eligible card anywhere is enough
    expect(modeUnavailable("gender", sumEligible([a, b]))).toBeNull();
    expect(modeUnavailable("gender", sumEligible([a]))).toBe("gender");
  });
});

describe("study session saves (#19)", () => {
  it("writes the upsert and the housekeeping in one round trip", async () => {
    const client = createClient({ url: ":memory:" });
    const s = new StudySessionStore(client);
    await s.save(USER, input(), NOW); // warm: schema
    let calls = 0;
    const execute = client.execute.bind(client);
    const batch = client.batch.bind(client);
    client.execute = ((...a: Parameters<typeof execute>) => (calls++, execute(...a))) as typeof client.execute;
    client.batch = ((...a: Parameters<typeof batch>) => (calls++, batch(...a))) as typeof client.batch;
    expect(await s.save(USER, input({ position: 3 }), NOW)).toBe(true);
    expect(calls).toBe(1);
  });

  it("keeps the newer position when an older save arrives late", async () => {
    const s = store();
    const first = input({ position: 1 });
    await s.save(USER, { ...first, position: 3, stats: { ...stats, answered: 3 } }, new Date(NOW.getTime() + 3000));
    expect(await s.save(USER, { ...first, position: 2, stats: { ...stats, answered: 2 } }, new Date(NOW.getTime() + 2000))).toBe(true);
    const got = await s.get(USER, first.id, NOW);
    expect(got?.position).toBe(3);
    expect(got?.stats.answered).toBe(3);
    // A normal later save still moves it forward.
    await s.save(USER, { ...first, position: 4, stats: { ...stats, answered: 4 } }, new Date(NOW.getTime() + 4000));
    expect((await s.get(USER, first.id, NOW))?.position).toBe(4);
  });
});
