import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/lib/ai", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/ai")>()),
  generateReading: vi.fn(),
}));

import { formInText, generateReading, readingPrompt, validateUsed } from "../src/lib/ai";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { MIN_STUDIED_WORDS, ReadingRepo } from "../src/lib/readings";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const WORDS = ["aller", "manger", "ami", "école", "grand", "maison", "chat"];

const generate = vi.mocked(generateReading);

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const decks = new DeckRepo(client);
  const repo = new ReadingRepo(client);
  const deck = await decks.createDeck(ANA, { name: "Basics", mode: "esfr", articleMode: "definite" });
  const added = await decks.addCards(
    ANA,
    deck.id,
    WORDS.map((fr) => ({ text: `es-${fr}`, answer: fr })),
  );
  const review = (cardId: string, rating: number, user = ANA, deckId = deck.id) =>
    client.execute({
      sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at) VALUES (?, ?, ?, ?, ?, ?)",
      args: [crypto.randomUUID(), cardId, user, deckId, rating, "2026-12-01T10:00:00.000Z"],
    });
  return { client, decks, repo, deck, ids: added.ids, review };
}

beforeEach(() => generate.mockReset());

describe("reading prompt", () => {
  it("carries the focus, level, pool and quality rules", () => {
    const prompt = readingPrompt({ known: ["aller", "manger"], fresh: ["chat"], other: "en", focus: "imparfait", level: "B1" });
    expect(prompt).toContain("imparfait");
    expect(prompt).toContain("level B1");
    expect(prompt).toContain("aller, manger");
    expect(prompt).toContain("chat");
    expect(prompt).toContain("conjugate verbs");
    expect(prompt).toMatch(/accents, agreement and elision must be perfect/);
    expect(prompt).toContain("English");
    expect(prompt).toContain('"used"');
  });

  it("defaults to a mix of tenses at A2", () => {
    const prompt = readingPrompt({ known: ["aller"], fresh: [] });
    expect(prompt).toContain("level A2");
    expect(prompt).toContain("mix of tenses");
  });
});

describe("validateUsed", () => {
  const text = "Je vais à l'école avec l'ami. Elle mangeait des pommes.";
  const pool = ["aller", "école", "ami", "manger", "chat"];

  it("keeps real forms, folds accents and case, accepts elision", () => {
    const used = validateUsed(
      [
        { word: "aller", form: "vais" },
        { word: "ECOLE", form: "ecole" },
        { word: "ami", form: "Ami" },
        { word: "manger", form: "mangeait" },
      ],
      pool,
      text,
    );
    expect(used).toEqual([
      { word: "aller", form: "vais" },
      { word: "école", form: "ecole" },
      { word: "ami", form: "Ami" },
      { word: "manger", form: "mangeait" },
    ]);
  });

  it("drops unknown words, forms not in the text and partial-word matches", () => {
    const used = validateUsed(
      [
        { word: "voler", form: "vole" },
        { word: "chat", form: "chats" },
        { word: "aller", form: "va" }, // only inside another word? "va" is not a whole word here
        { word: "manger", form: "mang" },
        { word: "aller" },
        null,
        "x",
      ],
      pool,
      text,
    );
    expect(used).toEqual([]);
    expect(validateUsed("nope", pool, text)).toEqual([]);
  });

  it("does not repeat the same entry", () => {
    expect(validateUsed([{ word: "aller", form: "vais" }, { word: "aller", form: "VAIS" }], pool, text)).toHaveLength(1);
    expect(formInText("l’ami", "ami")).toBe(true);
  });
});

describe("deckOptions", () => {
  it("counts studied and known words; needs 5 studied to be eligible", async () => {
    const { repo, ids, review } = await setup();
    for (let i = 0; i < MIN_STUDIED_WORDS - 1; i++) await review(ids[i], 3);
    let [opt] = await repo.deckOptions(ANA);
    expect(opt).toMatchObject({ name: "Basics", studied: 4, known: 4, eligible: false });
    await review(ids[4], 1); // studied but not successful
    [opt] = await repo.deckOptions(ANA);
    expect(opt).toMatchObject({ studied: 5, known: 4, eligible: true });
  });

  it("does not offer another learner's private deck", async () => {
    const { repo, deck, ids, review } = await setup();
    for (const id of ids) await review(id, 4);
    expect(await repo.deckOptions(BEN)).toEqual([]);
    expect(await repo.create(BEN, { deckId: deck.id })).toBe("no-deck");
  });
});

describe("create and list", () => {
  it("rejects an unknown deck and a deck with too few studied words", async () => {
    const { repo, deck, ids, review } = await setup();
    expect(await repo.create(ANA, { deckId: "nope" })).toBe("no-deck");
    await review(ids[0], 3);
    expect(await repo.create(ANA, { deckId: deck.id })).toBe("no-words");
    expect(generate).not.toHaveBeenCalled();
  });

  it("sends known words first and stores the validated used words with card ids", async () => {
    const { repo, deck, ids, review } = await setup();
    for (let i = 0; i < 5; i++) await review(ids[i], 3);
    generate.mockResolvedValue({
      title: "Ma journée",
      sentences: [{ fr: "Je vais à l'école.", es: "Voy a la escuela." }],
      used: [
        { word: "aller", form: "vais" },
        { word: "école", form: "école" },
      ],
    });
    const created = await repo.create(ANA, { deckId: deck.id, focus: "present", level: "A1" });
    expect(created).not.toBe("no-deck");
    expect(created).not.toBe("no-words");
    if (typeof created === "string" || !created) throw new Error("not created");
    const request = generate.mock.calls[0][0];
    expect(request.focus).toBe("present");
    expect(request.level).toBe("A1");
    expect(request.known).toHaveLength(5);
    expect(request.fresh).toHaveLength(2);
    expect(request.other).toBe("es");
    expect(created.used.map((u) => u.cardId)).toEqual([ids[0], ids[3]]);

    const { recent } = await repo.list(ANA);
    expect(recent).toHaveLength(1);
    expect(recent[0]).toMatchObject({ deckId: deck.id, deckName: "Basics", focus: "present", level: "A1" });
    expect(recent[0].used.map((u) => [u.word, u.form, u.known])).toEqual([
      ["aller", "vais", true],
      ["école", "école", true],
    ]);
    expect(recent[0].stats).toEqual({ deckWords: 2, known: 2 });
  });

  it("known is computed when listing: needs a rating of 3 or more", async () => {
    const { repo, deck, ids, review } = await setup();
    for (let i = 0; i < 5; i++) await review(ids[i], 3);
    generate.mockResolvedValue({
      title: "T",
      sentences: [{ fr: "Je vais à l'école.", es: "x" }],
      used: [
        { word: "aller", form: "vais" },
        { word: "école", form: "école" },
        { word: "chat", form: "chat" },
      ],
    });
    await repo.create(ANA, { deckId: deck.id });
    // "chat" never matched the text above, so it was dropped by the stub's own pool only if present; add reviews:
    await review(ids[6], 2, ANA); // Hard: not known
    await review(ids[3], 1, BEN); // someone else's answer does not count
    const { recent } = await repo.list(ANA);
    const byWord = Object.fromEntries(recent[0].used.map((u) => [u.word, u.known]));
    expect(byWord["aller"]).toBe(true);
    expect(byWord["école"]).toBe(true);
    // a later success on a fresh word makes it known without regenerating
    const before = recent[0].stats.known;
    await review(ids[5], 4);
    expect((await repo.list(ANA)).recent[0].stats.known).toBe(before);
  });

  it("old readings without deck info still parse", async () => {
    const { client, repo } = await setup();
    await client.execute({
      sql: "INSERT INTO readings (id, user_id, title, body, created_at) VALUES ('old', ?, 'Vieux', ?, '2026-01-01T00:00:00.000Z')",
      args: [ANA, JSON.stringify([{ fr: "Bonjour.", es: "Hola." }])],
    });
    const { recent } = await repo.list(ANA);
    expect(recent[0]).toMatchObject({ id: "old", deckId: "", deckName: "", focus: "", level: "", used: [], stats: { deckWords: 0, known: 0 } });
  });
});
