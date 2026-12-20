import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { MAX_BULK_IDS, parseBulkIds, runCardBulk, runDeckBulk, type BulkResult } from "../src/lib/bulk";
import { ensureSchema } from "../src/lib/db";
import { translateMessage } from "../src/i18n";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";

const ANA = "ana@example.com"; // owns the deck
const BEN = "ben@example.com"; // viewer (group A)
const CAT = "cat@example.com"; // editor (group B)
const DAN = "dan@example.com"; // not in any group
const NOW = new Date("2026-12-20T10:00:00.000Z");

/**
 * Ana owns "Unité 3" (chat/maison/chien), shared view with group A (Ben) and
 * edit with group B (Cat). Everybody has progress on `chat`.
 */
async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN, CAT, DAN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [email, NOW.toISOString()],
    });
  }
  const decks = new DeckRepo(client);
  const groups = new GroupRepo(client);
  const makeGroup = async (name: string, member: string) => {
    const created = await groups.createGroup(ANA, { name });
    if (!created.ok) throw new Error("group");
    await groups.invite(ANA, created.value.id, member);
    return created.value;
  };
  const groupA = await makeGroup("A", BEN);
  const groupB = await makeGroup("B", CAT);

  const deck = await decks.createDeck(ANA, { name: "Unité 3", mode: "fres", articleMode: "definite" });
  const added = await decks.addCards(ANA, deck.id, [
    { text: "chat", answer: "gato" },
    { text: "maison", answer: "casa" },
    { text: "chien", answer: "perro" },
  ]);
  const [chat, maison, chien] = added.ids;
  await groups.shareDeck(ANA, deck.id, groupA.id, "view");
  await groups.shareDeck(ANA, deck.id, groupB.id, "edit");
  for (const user of [ANA, BEN, CAT]) {
    await decks.saveProgress(user, chat, '{"s":1}', NOW.toISOString());
  }
  await decks.setMnemonic(ANA, chat, "gato = chat");
  await decks.setMnemonic(BEN, chat, "mi truco");
  return { client, decks, groups, groupA, groupB, deck, chat, maison, chien };
}

async function count(client: ReturnType<typeof createClient>, table: string, cardId?: string) {
  const sql = cardId ? `SELECT COUNT(*) AS n FROM ${table} WHERE card_id = ?` : `SELECT COUNT(*) AS n FROM ${table}`;
  return Number((await client.execute({ sql, args: cardId ? [cardId] : [] })).rows[0].n);
}

const reasons = (result: BulkResult) => Object.fromEntries(result.skipped.map((s) => [s.id, s.reason]));

describe("deleteCards", () => {
  it("removes cards, progress and extras exactly like the single delete", async () => {
    const ctx = await setup();
    const { decks, client, chat, maison } = ctx;
    await decks.saveProgress(ANA, maison, '{"s":2}', NOW.toISOString());
    await decks.setMnemonic(CAT, maison, "casa");

    // single delete on one card, bulk delete on the other: same footprint
    await decks.deleteCard(ANA, maison);
    const result = await decks.deleteCards(ANA, [chat]);

    expect(result).toEqual({ done: [chat], skipped: [] });
    for (const id of [chat, maison]) {
      expect(await decks.getCard(ANA, id)).toBeNull();
      expect(await count(client, "card_progress", id)).toBe(0);
      expect(await count(client, "user_card_extras", id)).toBe(0);
    }
    expect(await count(client, "cards")).toBe(1);
  });

  it("applies per-id permissions: owner and editor delete, viewer and strangers do not", async () => {
    const ctx = await setup();
    const { decks, client, chat, maison, chien } = ctx;

    const viewer = await decks.deleteCards(BEN, [chat, maison]);
    expect(viewer.done).toEqual([]);
    expect(reasons(viewer)).toEqual({ [chat]: "forbidden", [maison]: "forbidden" });

    const stranger = await decks.deleteCards(DAN, [chat, "missing-id"]);
    expect(stranger.done).toEqual([]);
    expect(reasons(stranger)).toEqual({ [chat]: "not-found", "missing-id": "not-found" });
    expect(await count(client, "cards")).toBe(3);

    const editor = await decks.deleteCards(CAT, [maison, "missing-id", maison]);
    expect(editor.done).toEqual([maison]); // duplicate ids are applied once
    expect(reasons(editor)).toEqual({ "missing-id": "not-found" });

    const owner = await decks.deleteCards(ANA, [chat, chien]);
    expect(owner.done.sort()).toEqual([chat, chien].sort());
    expect(await count(client, "cards")).toBe(0);
    expect(await count(client, "card_progress")).toBe(0);
    expect(await count(client, "user_card_extras")).toBe(0);
  });
});

describe("moveCards", () => {
  it("moves cards with everyone's progress and reports duplicates as skipped", async () => {
    const { decks, groups, groupB, deck, chat, maison, chien } = await setup();
    const target = await decks.createDeck(ANA, { name: "Revisión", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, target.id, [{ text: "chat", answer: "gato" }]); // duplicate of `chat`
    await groups.shareDeck(ANA, target.id, groupB.id, "view");

    const result = await decks.moveCards(ANA, [chat, maison, chien], target.id);
    expect(result.done.sort()).toEqual([maison, chien].sort());
    expect(result.skipped).toEqual([{ id: chat, reason: "duplicate" }]);

    expect((await decks.getCard(ANA, chat))?.deckId).toBe(deck.id); // stayed
    expect((await decks.getCard(ANA, maison))?.deckId).toBe(target.id);
    expect((await decks.listCards(ANA, target.id)).map((c) => c.text).sort()).toEqual(["chat", "chien", "maison"]);
  });

  it("keeps progress when a card moves", async () => {
    const { decks, deck, chat } = await setup();
    const target = await decks.createDeck(ANA, { name: "Otro", mode: "fres", articleMode: "definite" });
    expect((await decks.moveCards(ANA, [chat], target.id)).done).toEqual([chat]);
    expect((await decks.getCard(ANA, chat))?.fsrs).toBe('{"s":1}');
    expect((await decks.listCards(ANA, deck.id)).map((c) => c.id)).not.toContain(chat);
  });

  it("needs edit access to the source cards and to the target deck", async () => {
    const { decks, chat, maison, deck } = await setup();
    const benDeck = await decks.createDeck(BEN, { name: "De Ben", mode: "fres", articleMode: "definite" });

    // a viewer cannot take cards out of the shared deck
    const viewer = await decks.moveCards(BEN, [chat], benDeck.id);
    expect(viewer).toEqual({ done: [], skipped: [{ id: chat, reason: "forbidden" }] });

    // an editor can
    const editor = await decks.moveCards(CAT, [maison], (await decks.createDeck(CAT, { name: "De Cat", mode: "fres", articleMode: "definite" })).id);
    expect(editor.done).toEqual([maison]);

    // a view-only target refuses every id; an unknown target says not-found
    const intoShared = await decks.moveCards(BEN, [chat], deck.id);
    expect(reasons(intoShared)).toEqual({ [chat]: "forbidden" });
    const anaCard = await decks.moveCards(ANA, [chat], "no-such-deck");
    expect(reasons(anaCard)).toEqual({ [chat]: "not-found" });
    // somebody else's private deck is not a valid target either
    expect(reasons(await decks.moveCards(ANA, [chat], benDeck.id))).toEqual({ [chat]: "not-found" });
  });

  it("skips cards that are already there, unknown ids and decks with another direction", async () => {
    const { decks, chat, deck } = await setup();
    const other = await decks.createDeck(ANA, { name: "Al revés", mode: "esfr", articleMode: "definite" });
    const result = await decks.moveCards(ANA, [chat, "missing"], deck.id);
    expect(reasons(result)).toEqual({ [chat]: "same-deck", missing: "not-found" });
    expect(reasons(await decks.moveCards(ANA, [chat], other.id))).toEqual({ [chat]: "mode-mismatch" });
    expect((await decks.getCard(ANA, chat))?.deckId).toBe(deck.id);
  });
});

describe("copyCards", () => {
  it("copies content without progress, skips duplicates and reports the new ids", async () => {
    const { decks, chat, maison } = await setup();
    const target = await decks.createDeck(ANA, { name: "Copia", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, target.id, [{ text: "maison", answer: "casa" }]);

    const result = await decks.copyCards(ANA, [chat, maison], target.id);
    expect(result.done).toEqual([chat]);
    expect(result.skipped).toEqual([{ id: maison, reason: "duplicate" }]);
    expect(result.created).toHaveLength(1);
    expect(result.created?.[0].from).toBe(chat);

    const copy = await decks.getCard(ANA, result.created![0].id);
    expect(copy).toMatchObject({ deckId: target.id, text: "chat", answer: "gato", fsrs: "" });
    expect((await decks.getCard(ANA, chat))?.fsrs).toBe('{"s":1}'); // the original keeps its progress
    expect(await decks.listCards(ANA, target.id)).toHaveLength(2);
  });

  it("lets a viewer copy from a shared deck into their own deck, but not into a view-only deck", async () => {
    const { decks, chat, maison, deck } = await setup();
    const mine = await decks.createDeck(BEN, { name: "Mis palabras", mode: "fres", articleMode: "definite" });

    const copied = await decks.copyCards(BEN, [chat, maison], mine.id);
    expect(copied.done.sort()).toEqual([chat, maison].sort());
    expect((await decks.listCards(BEN, mine.id)).map((c) => c.text).sort()).toEqual(["chat", "maison"]);
    expect(await decks.listCards(ANA, deck.id)).toHaveLength(3);

    const intoViewOnly = await decks.copyCards(BEN, [chat], deck.id);
    expect(intoViewOnly).toEqual({ done: [], skipped: [{ id: chat, reason: "forbidden" }] });
    // copying a card you cannot see is not found
    expect(reasons(await decks.copyCards(DAN, [chat], mine.id))).toEqual({ [chat]: "not-found" });
  });

  it("copying into the same deck reports every card as a duplicate", async () => {
    const { decks, chat, deck } = await setup();
    const result = await decks.copyCards(ANA, [chat], deck.id);
    expect(result).toEqual({ done: [], skipped: [{ id: chat, reason: "duplicate" }] });
  });
});

describe("resetMyProgress", () => {
  it("clears only the caller's own progress on cards they can see", async () => {
    const { decks, client, chat, maison } = await setup();
    const result = await decks.resetMyProgress(BEN, [chat, maison, "missing"]);
    expect(result.done.sort()).toEqual([chat, maison].sort());
    expect(result.skipped).toEqual([{ id: "missing", reason: "not-found" }]);
    expect((await decks.getCard(BEN, chat))?.fsrs).toBe("");
    expect((await decks.getCard(ANA, chat))?.fsrs).toBe('{"s":1}');
    expect((await decks.getCard(CAT, chat))?.fsrs).toBe('{"s":1}');
    expect(await count(client, "card_progress", chat)).toBe(2);
    // mnemonics are not progress
    expect(await count(client, "user_card_extras", chat)).toBe(2);
    expect(reasons(await decks.resetMyProgress(DAN, [chat]))).toEqual({ [chat]: "not-found" });
  });
});

describe("learnersAffected", () => {
  it("counts other users with progress, not the caller", async () => {
    const { decks, deck, chat, maison } = await setup();
    await decks.saveProgress(BEN, maison, '{"s":1}', NOW.toISOString());

    // Ana owns the deck: Ben and Cat have progress, she herself does not count
    expect(await decks.learnersAffected(ANA, { deckIds: [deck.id] })).toEqual({ decks: 1, cards: 3, learners: 2 });
    // for Cat (editor) the "others" are Ana and Ben
    expect(await decks.learnersAffected(CAT, { cardIds: [chat, maison] })).toEqual({ decks: 1, cards: 2, learners: 2 });
    expect(await decks.learnersAffected(CAT, { cardIds: [maison] })).toEqual({ decks: 1, cards: 1, learners: 1 });
  });

  it("only counts what the caller could delete", async () => {
    const { decks, deck, chat } = await setup();
    const empty = { decks: 0, cards: 0, learners: 0 };
    expect(await decks.learnersAffected(BEN, { deckIds: [deck.id] })).toEqual(empty); // not the owner
    expect(await decks.learnersAffected(CAT, { deckIds: [deck.id] })).toEqual(empty); // editor, not owner
    expect(await decks.learnersAffected(BEN, { cardIds: [chat] })).toEqual(empty); // viewer
    expect(await decks.learnersAffected(DAN, { cardIds: [chat], deckIds: undefined })).toEqual(empty);
    expect(await decks.learnersAffected(ANA, { deckIds: [] })).toEqual(empty);
    expect(await decks.learnersAffected(ANA, { deckIds: ["missing"] })).toEqual(empty);
  });

  it("a private deck has no learners", async () => {
    const { decks } = await setup();
    const solo = await decks.createDeck(ANA, { name: "Solo", mode: "fres", articleMode: "definite" });
    const [id] = (await decks.addCards(ANA, solo.id, [{ text: "pain", answer: "pan" }])).ids;
    await decks.saveProgress(ANA, id, "{}", NOW.toISOString());
    expect(await decks.learnersAffected(ANA, { deckIds: [solo.id] })).toEqual({ decks: 1, cards: 1, learners: 0 });
  });
});

describe("runCardBulk (POST /api/cards/bulk)", () => {
  it("validates the request", async () => {
    const { decks, chat, deck } = await setup();
    const fail = async (data: Record<string, unknown>) => {
      const outcome = await runCardBulk(decks, ANA, data);
      return outcome.ok ? "ok" : `${outcome.status} ${outcome.error}`;
    };
    expect(await fail({ op: "explode", ids: [chat] })).toBe("400 Unknown action.");
    expect(await fail({ ids: [chat] })).toBe("400 Unknown action.");
    expect(await fail({ op: "delete" })).toBe("400 Nothing selected.");
    expect(await fail({ op: "delete", ids: [] })).toBe("400 Nothing selected.");
    expect(await fail({ op: "delete", ids: "abc" })).toBe("400 Nothing selected.");
    expect(await fail({ op: "delete", ids: [1, null, ""] })).toBe("400 Nothing selected.");
    expect(await fail({ op: "move", ids: [chat] })).toBe("400 Choose a target deck.");
    expect(await fail({ op: "move", ids: [chat], targetDeckId: "nope" })).toBe("404 Deck not found.");
    expect(await fail({ op: "copy", ids: [chat], targetDeckId: deck.id })).toBe("ok");
    const viewer = await runCardBulk(decks, BEN, { op: "copy", ids: [chat], targetDeckId: deck.id });
    expect(viewer).toEqual({ ok: false, status: 403, error: "You can only view this deck." });
  });

  it("accepts 200 ids and rejects 201", async () => {
    const { decks } = await setup();
    const ids = Array.from({ length: MAX_BULK_IDS }, (_, i) => `card-${i}`);
    const ok = await runCardBulk(decks, ANA, { op: "delete", ids });
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.result.skipped).toHaveLength(MAX_BULK_IDS);

    const tooMany = await runCardBulk(decks, ANA, { op: "delete", ids: [...ids, "one-more"] });
    expect(tooMany).toEqual({ ok: false, status: 400, error: "Select at most 200 items at once." });
    // duplicates count towards the limit of the request, not after de-duplication
    expect(parseBulkIds(Array.from({ length: 201 }, () => "same")).ok).toBe(false);
    expect(parseBulkIds(["a", "a", "b"])).toEqual({ ok: true, ids: ["a", "b"] });
  });

  it("returns done and skipped for a mixed selection", async () => {
    const { decks, chat, maison } = await setup();
    const outcome = await runCardBulk(decks, CAT, { op: "delete", ids: [chat, "ghost", maison] });
    expect(outcome).toEqual({
      ok: true,
      result: { done: [chat, maison], skipped: [{ id: "ghost", reason: "not-found" }] },
    });
  });

  it("does not delete anything when the viewer asks", async () => {
    const { decks, client, chat, maison } = await setup();
    const outcome = await runCardBulk(decks, BEN, { op: "delete", ids: [chat, maison] });
    expect(outcome.ok && outcome.result.done).toEqual([]);
    expect(await count(client, "cards")).toBe(3);
  });
});

describe("runDeckBulk (POST /api/decks/bulk)", () => {
  async function decksSetup() {
    const ctx = await setup();
    const second = await ctx.decks.createDeck(ANA, { name: "Segundo", mode: "esfr", articleMode: "definite" });
    const benOwn = await ctx.decks.createDeck(BEN, { name: "De Ben", mode: "esfr", articleMode: "definite" });
    const run = (user: string, data: Record<string, unknown>) =>
      runDeckBulk(ctx.decks, ctx.groups, user, data);
    return { ...ctx, second, benOwn, run };
  }

  it("archives, unarchives, pins and unpins the owner's decks", async () => {
    const { decks, deck, second, run } = await decksSetup();
    const archived = await run(ANA, { op: "archive", ids: [deck.id, second.id] });
    expect(archived).toEqual({ ok: true, result: { done: [deck.id, second.id], skipped: [] } });
    expect(await decks.listDecks(ANA)).toHaveLength(0);

    await run(ANA, { op: "unarchive", ids: [second.id] });
    await run(ANA, { op: "pin", ids: [second.id] });
    const [only] = await decks.listDecks(ANA);
    expect(only).toMatchObject({ id: second.id });
    expect(only.pinnedAt).toBeTruthy();
    await run(ANA, { op: "unpin", ids: [second.id] });
    expect((await decks.listDecks(ANA))[0].pinnedAt).toBeNull();
  });

  it("owner-only ops skip decks the caller only sees, and decks they cannot see", async () => {
    const { decks, deck, benOwn, run } = await decksSetup();
    for (const op of ["archive", "unarchive", "pin", "unpin", "delete"]) {
      const outcome = await run(BEN, { op, ids: [deck.id, benOwn.id, "ghost"] });
      expect(outcome.ok && outcome.result.skipped).toEqual([
        { id: deck.id, reason: "forbidden" },
        { id: "ghost", reason: "not-found" },
      ]);
    }
    // the group editor has no more rights over the deck than the viewer
    const editor = await run(CAT, { op: "delete", ids: [deck.id] });
    expect(editor).toEqual({ ok: true, result: { done: [], skipped: [{ id: deck.id, reason: "forbidden" }] } });
    expect(await decks.getDeck(ANA, deck.id)).toMatchObject({ archivedAt: null, pinnedAt: null });
    // Ben's own deck was fine to archive / delete: the last iteration deleted it
    expect(await decks.getDeck(BEN, benOwn.id)).toBeNull();
  });

  it("deletes decks with their cards, progress and shares", async () => {
    const { decks, client, groups, deck, second, chat, run } = await decksSetup();
    const outcome = await run(ANA, { op: "delete", ids: [deck.id, second.id] });
    expect(outcome).toEqual({ ok: true, result: { done: [deck.id, second.id], skipped: [] } });
    expect(await count(client, "cards")).toBe(0);
    expect(await count(client, "card_progress")).toBe(0);
    expect(await count(client, "user_card_extras")).toBe(0);
    expect(await decks.getDeck(ANA, deck.id)).toBeNull();
    expect(await decks.getCard(BEN, chat)).toBeNull();
    expect(await groups.listDeckShares(ANA, deck.id)).toEqual([]);
  });

  it("stops studying shared decks, never one's own", async () => {
    const { decks, deck, second, run } = await decksSetup();
    await decks.setStudying(BEN, deck.id, true);
    const outcome = await run(BEN, { op: "stop-studying", ids: [deck.id] });
    expect(outcome).toEqual({ ok: true, result: { done: [deck.id], skipped: [] } });
    expect((await decks.getDeck(BEN, deck.id))?.studying).toBe(false);

    const own = await run(ANA, { op: "stop-studying", ids: [second.id, "ghost"] });
    expect(own.ok && own.result.skipped).toEqual([
      { id: second.id, reason: "own-deck" },
      { id: "ghost", reason: "not-found" },
    ]);
  });

  it("duplicates any visible deck, including a shared one a viewer cannot edit", async () => {
    const { decks, deck, run } = await decksSetup();
    const outcome = await run(BEN, { op: "duplicate", ids: [deck.id, "ghost"] });
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.done).toEqual([deck.id]);
    expect(outcome.result.skipped).toEqual([{ id: "ghost", reason: "not-found" }]);
    expect(outcome.result.created).toHaveLength(1);
    const copy = await decks.getDeck(BEN, outcome.result.created![0].id);
    expect(copy).toMatchObject({ access: "owner", name: "Unité 3" });
    expect(await decks.listCards(BEN, copy!.id)).toHaveLength(3);
  });

  it("shares with a group through the existing share function", async () => {
    const { groups, groupA, second, deck, benOwn, run } = await decksSetup();
    const outcome = await run(ANA, {
      op: "share",
      ids: [second.id, deck.id],
      groupId: groupA.id,
      permission: "edit",
    });
    expect(outcome).toEqual({ ok: true, result: { done: [second.id, deck.id], skipped: [] } });
    const shares = await groups.listDeckShares(ANA, second.id);
    expect(shares).toMatchObject([{ groupId: groupA.id, permission: "edit" }]);
    // the permission of an existing share is updated, as with the single route
    expect((await groups.listDeckShares(ANA, deck.id)).find((s) => s.groupId === groupA.id)?.permission).toBe("edit");

    // not the owner: skipped; not in the group: the whole request is refused
    const viewer = await run(BEN, { op: "share", ids: [deck.id, benOwn.id], groupId: groupA.id });
    expect(viewer.ok && viewer.result.skipped).toEqual([{ id: deck.id, reason: "forbidden" }]);
    expect(viewer.ok && viewer.result.done).toEqual([benOwn.id]);
    const outsider = await run(DAN, { op: "share", ids: [second.id], groupId: groupA.id });
    expect(outsider).toEqual({ ok: false, status: 404, error: "Group not found." });
  });

  it("validates the request", async () => {
    const { deck, groupA, run } = await decksSetup();
    const fail = async (data: Record<string, unknown>) => {
      const outcome = await run(ANA, data);
      return outcome.ok ? "ok" : `${outcome.status} ${outcome.error}`;
    };
    expect(await fail({ op: "nuke", ids: [deck.id] })).toBe("400 Unknown action.");
    expect(await fail({ op: "archive", ids: [] })).toBe("400 Nothing selected.");
    expect(await fail({ op: "share", ids: [deck.id] })).toBe("400 Choose a group.");
    expect(await fail({ op: "share", ids: [deck.id], groupId: groupA.id, permission: "admin" })).toBe(
      "400 Unknown action.",
    );
    expect(await fail({ op: "archive", ids: Array.from({ length: 201 }, (_, i) => `d${i}`) })).toBe(
      "400 Select at most 200 items at once.",
    );
    expect(await fail({ op: "archive", ids: Array.from({ length: 200 }, (_, i) => `d${i}`) })).toBe("ok");
  });
});

describe("API error messages", () => {
  it("are translated for Spanish users", () => {
    for (const message of [
      "Choose a single emoji.",
      "Nothing selected.",
      "Select at most 200 items at once.",
      "Choose a target deck.",
      "Choose a group.",
    ]) {
      expect(translateMessage(message, "es")).not.toBe(message);
    }
    expect(translateMessage("Select at most 200 items at once.", "es")).toContain("200");
  });
});
