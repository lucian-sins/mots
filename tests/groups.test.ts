import { createClient } from "@libsql/client";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { defaultAvatar, serializeAvatar } from "../src/lib/avatar";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { ProfileRepo } from "../src/lib/profiles";
import { StudyService } from "../src/lib/study";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const CAT = "cat@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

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
  const profiles = new ProfileRepo(client);
  return { client, decks, groups, study, profiles };
}

async function classWithDeck(permission: "view" | "edit" = "view") {
  const ctx = await setup();
  const created = await ctx.groups.createGroup(ANA, { name: "Francés B1", emoji: "🇫🇷" });
  if (!created.ok) throw new Error("group");
  const group = created.value;
  const invited = await ctx.groups.invite(ANA, group.id, BEN);
  expect(invited).toEqual({ ok: true, value: { joined: true } });
  const deck = await ctx.decks.createDeck(ANA, { name: "Unité 3", mode: "fres", articleMode: "definite" });
  await ctx.decks.addCards(ANA, deck.id, [
    { text: "chat", answer: "gato", sourceGender: "m" },
    { text: "maison", answer: "casa", sourceGender: "f" },
  ]);
  expect((await ctx.groups.shareDeck(ANA, deck.id, group.id, permission)).ok).toBe(true);
  return { ...ctx, group, deck };
}

describe("groups", () => {
  it("creates a group with the creator as owner", async () => {
    const { groups } = await setup();
    const result = await groups.createGroup(ANA, { name: "  Clase de francés  " });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({ name: "Clase de francés", myRole: "owner", memberCount: 1 });
    expect(await groups.listGroups(ANA)).toHaveLength(1);
    expect(await groups.listGroups(BEN)).toHaveLength(0);
    expect(await groups.getGroup(BEN, result.value.id)).toBeNull();
    expect((await groups.createGroup(ANA, { name: "   " })).ok).toBe(false);
  });

  it("invites new people through the access list and lets them join on sign-in", async () => {
    const { groups, client } = await setup();
    const created = await groups.createGroup(ANA, { name: "Clase" });
    if (!created.ok) throw new Error();
    const result = await groups.invite(ANA, created.value.id, " Cat@Example.com ");
    expect(result).toEqual({ ok: true, value: { joined: false } });
    const allowed = await client.execute({ sql: "SELECT added_by FROM allowed_emails WHERE email = ?", args: [CAT] });
    expect(allowed.rows[0]?.added_by).toBe(ANA);
    expect(await groups.listInvites(ANA, created.value.id)).toHaveLength(1);

    expect(await groups.acceptPendingInvites(CAT)).toBe(1);
    expect((await groups.getGroup(CAT, created.value.id))?.myRole).toBe("member");
    expect(await groups.listInvites(ANA, created.value.id)).toHaveLength(0);
    expect(await groups.acceptPendingInvites(CAT)).toBe(0);
  });

  it("only owners and moderators invite; members can leave, owners cannot", async () => {
    const { groups } = await setup();
    const created = await groups.createGroup(ANA, { name: "Clase" });
    if (!created.ok) throw new Error();
    const id = created.value.id;
    await groups.invite(ANA, id, BEN);
    expect((await groups.invite(BEN, id, CAT)).ok).toBe(false);
    expect((await groups.setRole(ANA, id, BEN, "moderator")).ok).toBe(true);
    expect((await groups.invite(BEN, id, CAT)).ok).toBe(true);
    expect((await groups.invite(ANA, id, BEN)).ok).toBe(false); // already in
    expect((await groups.invite(ANA, id, "not-an-email")).ok).toBe(false);
    expect((await groups.leave(ANA, id)).ok).toBe(false);
    expect((await groups.removeMember(BEN, id, ANA)).ok).toBe(false);
    expect((await groups.leave(BEN, id)).ok).toBe(true);
    expect(await groups.getGroup(BEN, id)).toBeNull();
  });

  it("hands ownership over", async () => {
    const { groups } = await setup();
    const created = await groups.createGroup(ANA, { name: "Clase" });
    if (!created.ok) throw new Error();
    await groups.invite(ANA, created.value.id, BEN);
    expect((await groups.setRole(ANA, created.value.id, BEN, "owner")).ok).toBe(true);
    expect((await groups.getGroup(BEN, created.value.id))?.myRole).toBe("owner");
    expect((await groups.getGroup(ANA, created.value.id))?.myRole).toBe("moderator");
  });
});

describe("shared decks", () => {
  it("lets members see and study a shared deck with their own progress", async () => {
    const { decks, study, deck, group, groups } = await classWithDeck("view");
    const benDeck = await decks.getDeck(BEN, deck.id);
    expect(benDeck?.access).toBe("view");
    expect(benDeck?.studying).toBe(false);
    expect(await decks.listDecks(BEN)).toHaveLength(0);
    const shared = await decks.listSharedDecks(BEN);
    expect(shared).toHaveLength(1);
    expect(shared[0].groups).toEqual([{ id: group.id, name: "Francés B1" }]);
    expect((await groups.listGroupDecks(BEN, group.id))[0]).toMatchObject({ name: "Unité 3", cardCount: 2 });

    // Not studying yet → nothing in Ben's queue
    expect((await study.buildQueue(BEN, null, NOW)).cards).toHaveLength(0);
    expect(await decks.setStudying(BEN, deck.id, true)).toBe(true);
    const benQueue = await study.buildQueue(BEN, null, NOW);
    expect(benQueue.cards).toHaveLength(2);

    // Ben's review does not touch Ana's progress
    await study.submitReview(BEN, benQueue.cards[0].id, 3, 1000, NOW);
    const anaCounts = (await study.deckCounts(ANA, NOW)).get(deck.id);
    const benCounts = (await study.deckCounts(BEN, NOW)).get(deck.id);
    expect(anaCounts).toEqual({ due: 0, fresh: 2 });
    expect(benCounts?.fresh).toBe(1);
    expect((await study.getStats(BEN, NOW)).totalCards).toBe(2);

    // View-only members cannot change the content
    expect((await decks.addCards(BEN, deck.id, [{ text: "chien", answer: "perro" }])).added).toBe(0);
    expect(await decks.updateCard(BEN, benQueue.cards[0].id, { answer: "x" })).toBeNull();
    expect(await decks.deleteCard(BEN, benQueue.cards[0].id)).toBeNull();
    expect(await decks.deleteDeck(BEN, deck.id)).toBe(false);

    // ...but can change their own daily limit
    expect(await decks.updateDeck(BEN, deck.id, { newPerDay: 5, name: "hack" })).toBe(true);
    expect((await decks.getDeck(BEN, deck.id))?.newPerDay).toBe(5);
    expect((await decks.getDeck(ANA, deck.id))?.newPerDay).toBe(20);
    expect((await decks.getDeck(ANA, deck.id))?.name).toBe("Unité 3");
  });

  it("lets editors add and correct words for everyone", async () => {
    const { decks, deck } = await classWithDeck("edit");
    expect((await decks.getDeck(BEN, deck.id))?.access).toBe("edit");
    const added = await decks.addCards(BEN, deck.id, [{ text: "chien", answer: "perro" }]);
    expect(added.added).toBe(1);
    const cards = await decks.listCards(ANA, deck.id);
    expect(cards.find((c) => c.text === "chien")?.userId).toBe(BEN);
    const chat = cards.find((c) => c.text === "chat")!;
    expect((await decks.updateCard(BEN, chat.id, { answer: "gato (animal)" }))?.answer).toBe("gato (animal)");
    expect(await decks.deleteCard(BEN, chat.id)).not.toBeNull();
    expect(await decks.listCards(ANA, deck.id)).toHaveLength(2);
  });

  it("removes access when the deck is unshared or the member leaves", async () => {
    const { decks, groups, deck, group } = await classWithDeck();
    await decks.setStudying(BEN, deck.id, true);
    expect(await decks.listStudyDecks(BEN)).toHaveLength(1);
    await groups.unshareDeck(ANA, deck.id, group.id);
    expect(await decks.getDeck(BEN, deck.id)).toBeNull();
    expect(await decks.listStudyDecks(BEN)).toHaveLength(0);
    expect(await decks.listCards(BEN, deck.id)).toEqual([]);

    await groups.shareDeck(ANA, deck.id, group.id, "view");
    expect(await decks.getDeck(BEN, deck.id)).not.toBeNull();
    await groups.leave(BEN, group.id);
    expect(await decks.getDeck(BEN, deck.id)).toBeNull();
  });

  it("only the owner can share, and a removed member's decks leave the group", async () => {
    const { decks, groups, group, deck } = await classWithDeck();
    const benDeck = await decks.createDeck(BEN, { name: "Mis palabras", mode: "fres", articleMode: "none" });
    expect((await groups.shareDeck(BEN, deck.id, group.id, "edit")).ok).toBe(false);
    expect((await groups.shareDeck(BEN, benDeck.id, group.id, "view")).ok).toBe(true);
    expect(await decks.getDeck(ANA, benDeck.id)).not.toBeNull();
    await groups.removeMember(ANA, group.id, BEN);
    expect(await decks.getDeck(ANA, benDeck.id)).toBeNull();
  });

  it("copies a shared deck into a personal one without progress", async () => {
    const { decks, study, deck } = await classWithDeck();
    await decks.setStudying(BEN, deck.id, true);
    const queue = await study.buildQueue(BEN, deck.id, NOW);
    await study.submitReview(BEN, queue.cards[0].id, 3, 1000, NOW);
    const copy = await decks.duplicateDeck(BEN, deck.id);
    expect(copy?.access).toBe("owner");
    const cards = await decks.listCards(BEN, copy!.id);
    expect(cards).toHaveLength(2);
    expect(cards.every((c) => c.fsrs === "")).toBe(true);
  });

  it("shows mnemonics from people who share the deck", async () => {
    const { decks, client, deck } = await classWithDeck();
    const [card] = await decks.listCards(ANA, deck.id);
    expect(await decks.setMnemonic(BEN, card.id, "Chat suena a 'cha-cha'")).toBe(true);
    expect(await decks.setMnemonic(ANA, card.id, "Mi gato")).toBe(true);
    await client.execute({ sql: "UPDATE users SET display_name = 'Ben' WHERE email = ?", args: [BEN] });
    const forAna = (await decks.listMnemonics(ANA, deck.id)).get(card.id)!;
    expect(forAna.map((m) => m.mnemonic)).toEqual(["Mi gato", "Chat suena a 'cha-cha'"]);
    expect(forAna[1].displayName).toBe("Ben");
    expect(await decks.setMnemonic(CAT, card.id, "intruder")).toBe(false);
    expect(await decks.setMnemonic(BEN, card.id, "  ")).toBe(true);
    expect((await decks.listMnemonics(ANA, deck.id)).get(card.id)).toHaveLength(1);
  });

  it("migrates progress stored on cards into card_progress", async () => {
    const file = `file:${tmpdir()}/mots-migrate-${crypto.randomUUID()}.db`;
    const first = createClient({ url: file });
    const decks = new DeckRepo(first);
    const deck = await decks.createDeck(ANA, { name: "Old", mode: "esfr", articleMode: "none" });
    const { ids } = await decks.addCards(ANA, deck.id, [{ text: "gato", answer: "chat" }]);
    // Simulate a card reviewed by the previous version (progress on the card row).
    await first.execute({
      sql: "UPDATE cards SET fsrs = '{}', due = '2026-12-25T00:00:00.000Z' WHERE id = ?",
      args: [ids[0]],
    });
    first.close();
    // The next cold start (new client) runs the idempotent data migration.
    const second = createClient({ url: file });
    const card = await new DeckRepo(second).getCard(ANA, ids[0]);
    expect(card?.due).toBe("2026-12-25T00:00:00.000Z");
    second.close();
  });
});

describe("profiles", () => {
  it("stores name, level and a drawn avatar (never a photo)", async () => {
    const { profiles } = await setup();
    expect(await profiles.update(ANA, { displayName: "  Ana  ", level: "B1" })).toBeNull();
    const avatar = serializeAvatar({ ...defaultAvatar("m"), hair: "afro", skin: 6 });
    expect(await profiles.update(ANA, { avatar })).toBeNull();
    expect(await profiles.get(ANA)).toMatchObject({ displayName: "Ana", level: "B1", avatar });
    expect(await profiles.update(ANA, { level: "Z9" })).toContain("level");
    // A photo, script or junk is never stored: it becomes a valid default avatar.
    for (const bad of ["data:image/webp;base64,UklGRhIAAABXRUJQ", "javascript:alert(1)", "", "{"]) {
      expect(await profiles.update(ANA, { avatar: bad })).toBeNull();
      const stored = (await profiles.get(ANA)).avatar;
      expect(stored).toBe(serializeAvatar(defaultAvatar("f")));
    }
  });
});
