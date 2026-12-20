import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { MAX_BULK_IDS, runDeckBulk, runMemberBulk } from "../src/lib/bulk";
import { ChatRepo } from "../src/lib/chat";
import { deckActionBlock, pinMode, sortDecks } from "../src/lib/deck-list";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { removalBlock } from "../src/lib/member-rules";

const ANA = "ana@example.com"; // group owner, owns the decks
const BEN = "ben@example.com"; // moderator
const CAT = "cat@example.com"; // moderator
const DAN = "dan@example.com"; // member
const EVA = "eva@example.com"; // member
const OUT = "out@example.com"; // not in the group
const NOW = new Date("2026-12-20T10:00:00.000Z");

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN, CAT, DAN, EVA, OUT]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [email, NOW.toISOString()],
    });
  }
  const decks = new DeckRepo(client);
  const groups = new GroupRepo(client);
  const chat = new ChatRepo(client);
  const created = await groups.createGroup(ANA, { name: "Clase" });
  if (!created.ok) throw new Error("group");
  const group = created.value;
  for (const email of [BEN, CAT, DAN, EVA]) await groups.invite(ANA, group.id, email);
  await groups.setRole(ANA, group.id, BEN, "moderator");
  await groups.setRole(ANA, group.id, CAT, "moderator");
  return { client, decks, groups, chat, group };
}

describe("Home deck selection: owner / shared mix", () => {
  async function decksSetup() {
    const ctx = await setup();
    const shared = await ctx.decks.createDeck(ANA, { name: "De Ana", mode: "fres", articleMode: "definite" });
    await ctx.decks.addCards(ANA, shared.id, [{ text: "chat", answer: "gato" }]);
    await ctx.groups.shareDeck(ANA, shared.id, ctx.group.id, "view");
    const mine = await ctx.decks.createDeck(DAN, { name: "De Dan", mode: "fres", articleMode: "definite" });
    const run = (user: string, data: Record<string, unknown>) => runDeckBulk(ctx.decks, ctx.groups, user, data);
    return { ...ctx, shared, mine, run };
  }

  it("a learner's mixed selection applies to their own deck and skips the shared one", async () => {
    const { run, decks, shared, mine } = await decksSetup();
    for (const op of ["archive", "pin", "delete"]) {
      const outcome = await run(DAN, { op, ids: [mine.id, shared.id] });
      expect(outcome.ok && outcome.result.skipped).toEqual([{ id: shared.id, reason: "forbidden" }]);
      expect(outcome.ok && outcome.result.done).toEqual([mine.id]);
    }
    expect(await decks.getDeck(ANA, shared.id)).not.toBeNull();
    expect(await decks.getDeck(DAN, mine.id)).toBeNull();
  });

  it("duplicating works for both kinds and the copies belong to the caller", async () => {
    const { run, decks, shared, mine } = await decksSetup();
    const outcome = await run(DAN, { op: "duplicate", ids: [mine.id, shared.id] });
    expect(outcome.ok && outcome.result.done).toEqual([mine.id, shared.id]);
    const created = outcome.ok ? outcome.result.created ?? [] : [];
    expect(created).toHaveLength(2);
    for (const { id } of created) expect(await decks.getDeck(DAN, id)).toMatchObject({ access: "owner" });
  });

  it("archived decks come back with unarchive and stay out of the study list meanwhile", async () => {
    const { run, decks, mine } = await decksSetup();
    await run(DAN, { op: "archive", ids: [mine.id] });
    expect((await decks.listDecks(DAN)).map((d) => d.id)).toEqual([]);
    expect((await decks.listDecks(DAN, { includeArchived: true })).map((d) => d.archivedAt !== null)).toEqual([true]);
    await run(DAN, { op: "unarchive", ids: [mine.id] });
    expect((await decks.listDecks(DAN)).map((d) => d.id)).toEqual([mine.id]);
  });

  it("learners affected counts other people's progress on the owner's decks only", async () => {
    const { decks, shared, mine } = await decksSetup();
    const [card] = (await decks.listCards(ANA, shared.id)).map((c) => c.id);
    for (const user of [ANA, DAN, EVA]) await decks.saveProgress(user, card, '{"s":1}', NOW.toISOString());
    // Ana deletes her deck: Dan and Eva lose progress (Ana herself is not "another learner")
    expect(await decks.learnersAffected(ANA, { deckIds: [shared.id, mine.id] })).toEqual({ decks: 1, cards: 1, learners: 2 });
    // Dan only owns his empty deck: nothing of Ana's counts for him
    expect(await decks.learnersAffected(DAN, { deckIds: [shared.id, mine.id] })).toEqual({ decks: 1, cards: 0, learners: 0 });
  });

  it("pure rules: shared decks only allow Duplicar; rows keep the server's order", () => {
    expect(deckActionBlock("duplicate", { owned: 0, shared: 2 })).toBeNull();
    for (const action of ["pin", "archive", "share", "delete"] as const) {
      expect(deckActionBlock(action, { owned: 1, shared: 1 })).toBe("ownerOnly");
      expect(deckActionBlock(action, { owned: 2, shared: 0 })).toBeNull();
    }
    expect(pinMode([{ pinnedAt: "x" }, { pinnedAt: null }])).toBe("pin");
    expect(pinMode([{ pinnedAt: "x" }])).toBe("unpin");
    const sorted = sortDecks([
      { id: "old", createdAt: "2026-01-01", pinnedAt: null },
      { id: "new", createdAt: "2026-03-01", pinnedAt: null },
      { id: "pin-a", createdAt: "2026-02-01", pinnedAt: "2026-04-01" },
      { id: "pin-b", createdAt: "2026-01-15", pinnedAt: "2026-05-01" },
    ]);
    expect(sorted.map((d) => d.id)).toEqual(["pin-b", "pin-a", "new", "old"]);
  });
});

describe("removing members and cancelling invitations in bulk", () => {
  it("rules: never yourself or the owner; members never; only the owner removes moderators", () => {
    expect(removalBlock("owner", "member", true)).toBe("self");
    expect(removalBlock("moderator", "owner", false)).toBe("owner");
    expect(removalBlock("owner", "owner", false)).toBe("owner");
    expect(removalBlock("member", "member", false)).toBe("forbidden");
    expect(removalBlock("moderator", "moderator", false)).toBe("forbidden");
    expect(removalBlock("moderator", "member", false)).toBeNull();
    expect(removalBlock("owner", "moderator", false)).toBeNull();
  });

  it("the owner removes members and moderators, but not themself or a stranger", async () => {
    const { groups, group } = await setup();
    const result = await groups.removeMembers(ANA, group.id, [DAN, BEN, ANA, OUT]);
    expect(result).toEqual({
      ok: true,
      value: {
        done: [DAN, BEN],
        skipped: [
          { id: ANA, reason: "self" },
          { id: OUT, reason: "not-found" },
        ],
      },
    });
    expect((await groups.listMembers(ANA, group.id)).map((m) => m.userId).sort()).toEqual([ANA, CAT, EVA]);
  });

  it("a moderator removes members only: not moderators, the owner or themself", async () => {
    const { groups, group } = await setup();
    const result = await groups.removeMembers(BEN, group.id, [CAT, ANA, BEN, EVA]);
    expect(result).toEqual({
      ok: true,
      value: {
        done: [EVA],
        skipped: [
          { id: CAT, reason: "forbidden" },
          { id: ANA, reason: "owner" },
          { id: BEN, reason: "self" },
        ],
      },
    });
  });

  it("members and outsiders cannot remove anybody", async () => {
    const { groups, group } = await setup();
    expect(await groups.removeMembers(DAN, group.id, [EVA])).toMatchObject({ ok: false, status: 403 });
    expect(await groups.removeMembers(OUT, group.id, [EVA])).toMatchObject({ ok: false, status: 404 });
    expect((await groups.listMembers(ANA, group.id)).map((m) => m.userId)).toContain(EVA);
  });

  it("a removed member's decks stop being shared with the group", async () => {
    const { groups, decks, group } = await setup();
    const deck = await decks.createDeck(DAN, { name: "De Dan", mode: "fres", articleMode: "definite" });
    await groups.shareDeck(DAN, deck.id, group.id, "view");
    await groups.removeMembers(ANA, group.id, [DAN]);
    expect(await groups.listGroupDecks(ANA, group.id)).toEqual([]);
    expect(await decks.getDeck(DAN, deck.id)).not.toBeNull();
  });

  it("cancels pending invitations by email; unknown ones are skipped; members cannot", async () => {
    const { groups, group } = await setup();
    await groups.invite(ANA, group.id, "new1@example.com");
    await groups.invite(ANA, group.id, "new2@example.com");
    expect(await groups.cancelInvites(DAN, group.id, ["new1@example.com"])).toMatchObject({ ok: false, status: 403 });
    const result = await groups.cancelInvites(BEN, group.id, ["new1@example.com", "NEW2@example.com", "nobody@example.com"]);
    expect(result).toEqual({
      ok: true,
      value: {
        done: ["new1@example.com", "NEW2@example.com"],
        skipped: [{ id: "nobody@example.com", reason: "not-found" }],
      },
    });
    expect(await groups.listInvites(ANA, group.id)).toEqual([]);
  });

  it("runMemberBulk validates the request (op, ids, 200 at most)", async () => {
    const { groups, group } = await setup();
    const run = (data: Record<string, unknown>) => runMemberBulk(groups, ANA, group.id, data);
    expect(await run({ op: "promote", ids: [DAN] })).toEqual({ ok: false, status: 400, error: "Unknown action." });
    expect(await run({ op: "remove", ids: [] })).toMatchObject({ ok: false, status: 400 });
    expect(await run({ op: "remove", ids: Array.from({ length: MAX_BULK_IDS + 1 }, (_, i) => `u${i}`) })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(await run({ op: "remove", ids: [EVA, EVA] })).toEqual({ ok: true, result: { done: [EVA], skipped: [] } });
    expect(await runMemberBulk(groups, ANA, "missing", { op: "remove", ids: [EVA] })).toMatchObject({ ok: false, status: 404 });
  });
});

describe("deleting chat messages in bulk", () => {
  async function chatSetup() {
    const ctx = await setup();
    const say = async (user: string, body: string) => {
      const posted = await ctx.chat.post(user, ctx.group.id, body);
      if (!posted.ok) throw new Error(posted.error);
      return posted.value.id;
    };
    const dan1 = await say(DAN, "salut");
    const dan2 = await say(DAN, "ça va ?");
    const eva1 = await say(EVA, "bonjour");
    const ben1 = await say(BEN, "bienvenue");
    const alive = async () => {
      const list = await ctx.chat.list(ANA, ctx.group.id);
      return list.ok ? list.value.map((m) => m.id) : [];
    };
    return { ...ctx, dan1, dan2, eva1, ben1, alive };
  }

  it("a member deletes only their own messages; the rest are reported as forbidden", async () => {
    const { chat, group, dan1, dan2, eva1, alive } = await chatSetup();
    const result = await chat.removeMany(DAN, group.id, [dan1, eva1, dan2, "ghost"]);
    expect(result).toEqual({
      ok: true,
      value: {
        done: [dan1, dan2],
        skipped: [
          { id: eva1, reason: "forbidden" },
          { id: "ghost", reason: "not-found" },
        ],
      },
    });
    const left = await alive();
    expect(left).toContain(eva1);
    expect(left).not.toContain(dan1);
    expect(left).not.toContain(dan2);
  });

  it("the owner and moderators delete anybody's messages", async () => {
    const { chat, group, dan1, eva1, ben1, alive } = await chatSetup();
    expect(await chat.removeMany(CAT, group.id, [dan1, eva1])).toMatchObject({ ok: true, value: { done: [dan1, eva1], skipped: [] } });
    expect(await chat.removeMany(ANA, group.id, [ben1])).toMatchObject({ ok: true, value: { done: [ben1] } });
    expect((await alive()).filter((id) => [dan1, eva1, ben1].includes(id))).toEqual([]);
  });

  it("already deleted messages are skipped, and outsiders get a 404", async () => {
    const { chat, group, dan1 } = await chatSetup();
    await chat.removeMany(DAN, group.id, [dan1]);
    expect(await chat.removeMany(DAN, group.id, [dan1])).toMatchObject({ ok: true, value: { done: [], skipped: [{ id: dan1, reason: "not-found" }] } });
    expect(await chat.removeMany(OUT, group.id, [dan1])).toMatchObject({ ok: false, status: 404 });
  });

  it("never deletes messages of another group", async () => {
    const { chat, groups, dan1, alive } = await chatSetup();
    const other = await groups.createGroup(ANA, { name: "Otra" });
    if (!other.ok) throw new Error("group");
    const result = await chat.removeMany(ANA, other.value.id, [dan1]);
    expect(result).toMatchObject({ ok: true, value: { done: [], skipped: [{ id: dan1, reason: "not-found" }] } });
    expect(await alive()).toContain(dan1);
  });
});
