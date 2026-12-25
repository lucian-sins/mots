import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { deleteAccount } from "../src/lib/account";
import { runDeckBulk } from "../src/lib/bulk";
import { allowedCardActions } from "../src/lib/card-actions";
import { ClassAccessRepo } from "../src/lib/class-access";
import { classDecksOf, orderClassDecks, wordDecksOfTeacher } from "../src/lib/class-decks";
import { ClassRepo } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo, teachesClass } from "../src/lib/groups";
import { type Note, notifyShared, saveDevice, sendDailyReminders } from "../src/lib/notify";
import { hashPassword } from "../src/lib/password";
import { ProgressService } from "../src/lib/progress";
import { SqlAuthStore } from "../src/lib/store";
import { StudyService } from "../src/lib/study";
import type { sendPush } from "../src/lib/web-push";

const [TEA, CO, ANA, BEN, ROY] = ["tea@x.com", "co@x.com", "ana@x.com", "ben@x.com", "roy@x.com"];
const NOW = new Date("2026-12-20T18:30:00.000Z");
const PASSWORD = "correct-horse-battery";
const WORDS = [{ text: "perro", answer: "chien" }, { text: "gato", answer: "chat" }];

/** Tea's class A1 with Ana and Ben; Co also teaches it; Roy is a classmate who helps as a moderator. */
async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [TEA, CO, ANA, BEN, ROY]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, created_at, teacher, first_name, display_name, ui_locale) VALUES (?, 'x', ?, ?, ?, ?, 'es')",
      args: [email, "2026-01-01T00:00:00.000Z", email === TEA || email === CO ? 1 : 0, email.split("@")[0]!, email.split("@")[0]!],
    });
  }
  const groups = new GroupRepo(client);
  const classes = new ClassRepo(client, groups);
  const access = new ClassAccessRepo(client, groups);
  const decks = new DeckRepo(client);
  const study = new StudyService(client, decks);
  const made = await classes.createClass(TEA, { name: "A1", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 0 });
  if (!made.ok) throw new Error(made.error);
  const classId = made.value.id;
  await classes.addStudents(TEA, classId, [ANA, BEN]);
  for (const helper of [CO, ROY]) {
    await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'moderator', ?)", args: [classId, helper, NOW.toISOString()] });
  }
  const deckOf = async (owner: string, name = "Lección 1") => {
    const deck = await decks.createDeck(owner, { name, mode: "esfr", articleMode: "none" });
    await decks.addCards(owner, deck.id, WORDS);
    return deck.id;
  };
  const share = async (owner: string, deckId: string, groupId = classId, permission: "view" | "edit" = "view") => {
    const result = await groups.shareDeck(owner, deckId, groupId, permission);
    if (!result.ok) throw new Error(result.error);
    return result.value.given;
  };
  /** What somebody studies: the names, class decks first. */
  const studied = async (user: string) => (await decks.listStudyDecks(user)).filter((d) => d.access !== "owner").map((d) => d.name);
  const wordOf = async (deckId: string, answer: string) => (await decks.listCards(TEA, deckId)).find((c) => c.answer === answer)!.id;
  return { client, groups, classes, access, decks, study, classId, deckOf, share, studied, wordOf };
}

describe("a deck given to a class", () => {
  it("is in every student's practice at once, also of those who join later", async () => {
    const s = await setup();
    const deck = await s.deckOf(TEA);
    expect(await s.studied(ANA)).toEqual([]);
    expect(await s.share(TEA, deck)).toBe(true);
    for (const student of [ANA, BEN]) {
      expect(await s.studied(student)).toEqual(["Lección 1"]);
      expect((await s.study.buildQueue(student, null, NOW)).cards).toHaveLength(2);
      expect((await s.study.deckCounts(student, NOW)).get(deck)).toEqual({ due: 0, fresh: 2 });
      expect((await s.decks.listSharedDecks(student))[0]).toMatchObject({ id: deck, studying: true });
      expect((await s.decks.getDeck(student, deck))!.studying).toBe(true);
      expect((await s.groups.listGroupDecks(student, s.classId))[0]).toMatchObject({ studying: true, featured: true });
      expect((await new ProgressService(s.client).getProgress(student, NOW)).mastery).toMatchObject({ fresh: 2 });
    }
    const LATE = "late@x.com";
    await s.client.execute({ sql: "INSERT INTO users (email, password_hash, created_at) VALUES (?, 'x', ?)", args: [LATE, NOW.toISOString()] });
    await s.classes.addStudents(TEA, s.classId, [LATE]);
    expect(await s.studied(LATE)).toEqual(["Lección 1"]);
    // Nothing is written for it: it goes when the student leaves the class or the deck does.
    expect((await s.client.execute("SELECT * FROM user_decks")).rows).toEqual([]);
    await s.classes.removeStudent(TEA, s.classId, LATE);
    expect(await s.studied(LATE)).toEqual([]);
    await s.groups.unshareDeck(TEA, deck, s.classId);
    expect(await s.studied(ANA)).toEqual([]);
  });

  it("counts from whoever teaches the class, and from nobody else", async () => {
    const s = await setup();
    expect(await s.share(CO, await s.deckOf(CO, "De Co"))).toBe(true);
    expect(await s.studied(ANA)).toEqual(["De Co"]);
    // A classmate's deck, also a moderator's, is there to be looked at.
    expect(await s.share(ROY, await s.deckOf(ROY, "De Roy"))).toBe(false);
    expect(await s.share(BEN, await s.deckOf(BEN, "De Ben"))).toBe(false);
    expect(await s.studied(ANA)).toEqual(["De Co"]);
    expect((await s.decks.listSharedDecks(ANA)).map((d) => [d.name, d.studying]).sort()).toEqual([["De Ben", false], ["De Co", true], ["De Roy", false]]);
    // Those who teach or help do not get it to learn.
    expect(await s.studied(TEA)).toEqual([]);
    expect(await s.studied(ROY)).toEqual([]);
  });

  it("in an ordinary group each one decides, as always", async () => {
    const s = await setup();
    const group = await s.groups.createGroup(TEA, { name: "Amigos" });
    if (!group.ok) throw new Error(group.error);
    const id = (group.value as { id: string }).id;
    await s.client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [id, ANA, NOW.toISOString()] });
    const deck = await s.deckOf(TEA);
    expect(await s.share(TEA, deck, id)).toBe(false);
    expect((await s.groups.listGroupDecks(TEA, id))[0]).toMatchObject({ featured: false });
    expect(await s.studied(ANA)).toEqual([]);
    await s.decks.setStudying(ANA, deck, true);
    expect(await s.studied(ANA)).toEqual(["Lección 1"]);
    await s.decks.setStudying(ANA, deck, false);
    expect(await s.studied(ANA)).toEqual([]);
    expect((await s.client.execute("SELECT * FROM user_decks")).rows).toEqual([]);
  });

  it("can be dropped by one student and taken up again", async () => {
    const s = await setup();
    const deck = await s.deckOf(TEA);
    await s.share(TEA, deck);
    expect(await s.decks.setStudying(ANA, deck, false)).toBe(true);
    expect(await s.studied(ANA)).toEqual([]);
    expect(await s.studied(BEN)).toEqual(["Lección 1"]);
    expect((await s.study.buildQueue(ANA, null, NOW)).cards).toEqual([]);
    expect((await s.groups.listGroupDecks(ANA, s.classId))[0]).toMatchObject({ studying: false });
    // Sharing it again (another permission, a date) does not bring it back.
    await s.access.assignDeck(TEA, deck, [s.classId], "2027-01-15", "", "edit");
    expect(await s.studied(ANA)).toEqual([]);
    await s.decks.setStudying(ANA, deck, true);
    expect(await s.studied(ANA)).toEqual(["Lección 1"]);
  });

  it("goes first in the practice, before the student's other decks", async () => {
    const s = await setup();
    await s.decks.addCards(ANA, (await s.decks.createDeck(ANA, { name: "Mío", mode: "esfr", articleMode: "none" })).id, [{ text: "casa", answer: "maison" }]);
    await s.share(TEA, await s.deckOf(TEA));
    expect((await s.decks.listStudyDecks(ANA)).map((d) => d.name)).toEqual(["Lección 1", "Mío"]);
  });

  it("stays for those who had begun it when the class is archived", async () => {
    const s = await setup();
    const deck = await s.deckOf(TEA);
    await s.share(TEA, deck);
    await s.study.submitReview(ANA, await s.wordOf(deck, "chien"), 3, 1000, NOW);
    expect((await s.classes.archiveClass(TEA, s.classId)).ok).toBe(true);
    expect(await s.studied(ANA)).toEqual(["Lección 1"]);
    expect(await s.studied(BEN)).toEqual([]);
    expect((await classDecksOf(ANA, s.client)).size).toBe(0);
    expect((await s.classes.unarchiveClass(TEA, s.classId)).ok).toBe(true);
    expect(await s.studied(BEN)).toEqual(["Lección 1"]);
    // Sharing with a class that is over gives it to nobody.
    await s.classes.archiveClass(TEA, s.classId);
    expect(await s.share(TEA, await s.deckOf(TEA, "Tarde"))).toBe(false);
    expect((await s.groups.listGroups(TEA)).map(teachesClass)).toEqual([false]);
  });

  it("passes to the class when the teacher deletes their account", async () => {
    const s = await setup();
    const deck = await s.deckOf(CO, "De Co");
    await s.share(CO, deck);
    await s.client.execute({ sql: "UPDATE users SET password_hash = ? WHERE email = ?", args: [await hashPassword(PASSWORD), CO] });
    expect(await deleteAccount(s.client, new SqlAuthStore(s.client), { email: CO, current: PASSWORD, superuser: false })).toMatchObject({ ok: true });
    expect((await s.client.execute({ sql: "SELECT user_id FROM decks WHERE id = ?", args: [deck] })).rows[0]!.user_id).toBe(TEA);
    expect(await s.studied(ANA)).toEqual(["De Co"]);
  });
});

describe("one way to share, whichever button", () => {
  it("leaves the same behind", async () => {
    const s = await setup();
    const [one, two, three] = [await s.deckOf(TEA, "Uno"), await s.deckOf(TEA, "Dos"), await s.deckOf(TEA, "Tres")];
    expect(await s.share(TEA, one, s.classId, "edit")).toBe(true);
    expect(await s.access.assignDeck(TEA, two, [s.classId], "", "", "edit")).toMatchObject({ ok: true });
    expect(await runDeckBulk(s.decks, s.groups, TEA, { op: "share", ids: [three], groupId: s.classId, permission: "edit" })).toMatchObject({ ok: true, given: [three] });
    const shares = (await s.groups.listGroupDecks(ANA, s.classId)).map(({ featured, permission, studying, featuredNote, dueAt }) => ({ featured, permission, studying, featuredNote, dueAt }));
    expect(shares).toEqual(Array.from({ length: 3 }, () => ({ featured: true, permission: "edit", studying: true, featuredNote: "", dueAt: "" })));
    // A second time it is no news, and nothing the teacher wrote is lost.
    await s.access.assignDeck(TEA, one, [s.classId], "2027-01-15", "Para el viernes");
    expect(await s.share(TEA, one, s.classId, "view")).toBe(false);
    expect(await runDeckBulk(s.decks, s.groups, TEA, { op: "share", ids: [one], groupId: s.classId, permission: "view" })).toEqual({ ok: true, result: { done: [one], skipped: [] } });
    await s.access.assignDeck(TEA, one, [s.classId]);
    expect((await s.groups.listDeckShares(TEA, one))[0]).toMatchObject({ permission: "view", note: "Para el viernes", dueAt: "2027-01-15" });
  });

  it("tells the students once, also about several decks", async () => {
    const s = await setup();
    await s.client.execute({ sql: "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ('s', ?, ?, ?)", args: [ANA, "2026-12-01T00:00:00.000Z", "2027-01-01T00:00:00.000Z"] });
    const { createECDH, randomBytes } = await import("node:crypto");
    const ecdh = createECDH("prime256v1");
    ecdh.generateKeys();
    const device = { endpoint: "https://fcm.googleapis.com/fcm/send/ana", p256dh: ecdh.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") };
    expect(await saveDevice(ANA, "s", device, "Europe/Madrid", s.client, NOW)).toMatchObject({ ok: true });
    const sent: Note[] = [];
    const deps = { client: s.client, now: NOW, send: (async (_: unknown, note: Note) => (sent.push(note), "sent")) as unknown as typeof sendPush };
    const [one, two] = [await s.deckOf(TEA, "Uno"), await s.deckOf(TEA, "Dos")];
    expect(await notifyShared(TEA, s.classId, [one], deps)).toBe(1);
    expect(await notifyShared(TEA, s.classId, [one, two], deps)).toBe(1);
    expect(await notifyShared(TEA, s.classId, [], deps)).toBe(0);
    expect(sent.map(({ title, url }) => [title, url])).toEqual([["Nuevo mazo: Uno", `/app/decks/${one}`], ["2 mazos nuevos", "/app"]]);
    // And the evening's reminder knows there is something to practise.
    sent.length = 0;
    await s.share(TEA, one);
    expect(await sendDailyReminders(deps)).toBe(1);
    expect(sent[0]).toMatchObject({ title: "Es hora de repasar" });
  });
});

describe("students who add words", () => {
  async function shared(permission: "view" | "edit" = "edit") {
    const s = await setup();
    const deck = await s.deckOf(TEA);
    await s.share(TEA, deck, s.classId, permission);
    return { ...s, deck };
  }

  it("put in new ones, and change or delete only those", async () => {
    const s = await shared();
    expect((await s.decks.getDeck(ANA, s.deck))!.access).toBe("add");
    expect((await s.decks.addCards(ANA, s.deck, [{ text: "tenedor", answer: "fourchette" }])).added).toBe(1);
    const [hers, tea] = [await s.wordOf(s.deck, "fourchette"), await s.wordOf(s.deck, "chien")];
    expect(await s.decks.updateCard(ANA, hers, { note: "de mesa" })).toMatchObject({ note: "de mesa" });
    expect(await s.decks.updateCard(ANA, tea, { note: "no" })).toBeNull();
    expect(await s.decks.updateCard(BEN, hers, { note: "no" })).toBeNull();
    expect(await s.decks.deleteCard(ANA, tea)).toBeNull();
    expect(await s.decks.deleteCard(BEN, hers)).toBeNull();
    expect(await s.decks.deleteCards(ANA, [hers, tea])).toEqual({ done: [hers], skipped: [{ id: tea, reason: "forbidden" }] });
    // Out of the class's deck only what is hers; into it whatever she has.
    const own = (await s.decks.createDeck(ANA, { name: "Mío", mode: "esfr", articleMode: "none" })).id;
    expect(await s.decks.moveCards(ANA, [tea], own)).toMatchObject({ done: [], skipped: [{ reason: "forbidden" }] });
    await s.decks.addCards(ANA, own, [{ text: "cuchara", answer: "cuillère" }]);
    const spoon = (await s.decks.listCards(ANA, own))[0]!.id;
    expect(await s.decks.moveCards(ANA, [spoon], s.deck)).toMatchObject({ done: [spoon] });
    // The teacher may do everything.
    expect(await s.decks.updateCard(TEA, spoon, { note: "sí" })).toMatchObject({ note: "sí" });
    expect(await s.decks.deleteCard(TEA, spoon)).not.toBeNull();
  });

  it("only where the teacher lets them", async () => {
    const s = await shared("view");
    expect((await s.decks.getDeck(ANA, s.deck))!.access).toBe("view");
    expect((await s.decks.addCards(ANA, s.deck, [{ text: "tenedor", answer: "fourchette" }])).added).toBe(0);
  });

  it("an ordinary group shared for editing keeps its rights, and so does whoever helps in the class", async () => {
    const s = await shared();
    expect((await s.decks.getDeck(CO, s.deck))!.access).toBe("edit");
    expect((await s.decks.getDeck(ROY, s.deck))!.access).toBe("edit");
    const group = await s.groups.createGroup(TEA, { name: "Amigos" });
    if (!group.ok) throw new Error(group.error);
    const id = (group.value as { id: string }).id;
    await s.client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [id, ANA, NOW.toISOString()] });
    await s.share(TEA, s.deck, id, "edit");
    // The widest right she has through any of them.
    expect((await s.decks.getDeck(ANA, s.deck))!.access).toBe("edit");
    expect((await s.decks.getDeck(BEN, s.deck))!.access).toBe("add");
  });

  it("see what they may do with a selection", () => {
    expect(allowedCardActions(true, true)).toEqual(["move", "copy", "export", "delete", "reset"]);
    expect(allowedCardActions(false, true)).toEqual(["copy", "export", "delete"]);
    expect(allowedCardActions(false, false)).toEqual(["copy", "export"]);
  });
});

describe("on top of the home page", () => {
  it("lists the decks of the active classes with the first date asked for", async () => {
    const s = await setup();
    const other = await s.classes.createClass(TEA, { name: "B1", level: "B1", schedule: "", term: "", description: "", weeklyGoal: 0 });
    if (!other.ok) throw new Error(other.error);
    await s.classes.addStudents(TEA, other.value.id, [ANA]);
    const deck = await s.deckOf(TEA);
    await s.access.assignDeck(TEA, deck, [s.classId], "2027-01-20");
    await s.access.assignDeck(TEA, deck, [other.value.id], "2027-01-10");
    await s.share(ROY, await s.deckOf(ROY, "De Roy"));
    const found = await classDecksOf(ANA, s.client);
    expect([...found.keys()]).toEqual([deck]);
    expect(found.get(deck)).toMatchObject({ dueAt: "2027-01-10" });
    expect(found.get(deck)!.classes.sort()).toEqual(["A1", "B1"]);
    // Dropped, it is still known as a class deck (it is offered below, with the shared ones).
    await s.decks.setStudying(ANA, deck, false);
    expect((await classDecksOf(ANA, s.client)).has(deck)).toBe(true);
    expect((await classDecksOf(TEA, s.client)).size).toBe(0);
  });

  it("puts first what the teacher reminds of, then new words by date, then the rest", () => {
    const deck = (id: string, over: object = {}) => ({ id, fresh: 3, dueAt: "", sharedAt: "2026-12-01", reminder: "", ...over });
    const order = orderClassDecks(
      [
        deck("known", { fresh: 0, dueAt: "2026-12-21" }),
        deck("old", { sharedAt: "2026-10-01" }),
        deck("latest", { sharedAt: "2026-12-19" }),
        deck("over", { dueAt: "2026-12-01", sharedAt: "2026-11-01" }),
        deck("later", { dueAt: "2027-01-15" }),
        deck("soon", { dueAt: "2026-12-20" }),
        deck("reminded", { reminder: "Marta" }),
      ],
      "2026-12-20",
    );
    expect(order.map((d) => d.id)).toEqual(["reminded", "soon", "later", "latest", "over", "old", "known"]);
  });

  it("a teacher adds words to their own decks in their classes, the latest first", async () => {
    const s = await setup();
    const [one, two] = [await s.deckOf(TEA, "Uno"), await s.deckOf(TEA, "Dos")];
    await s.deckOf(TEA, "Sin compartir");
    await s.share(TEA, one);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await s.share(TEA, two);
    await s.share(CO, await s.deckOf(CO, "De Co"));
    expect((await wordDecksOfTeacher(TEA, s.client)).map((d) => d.name)).toEqual(["Dos", "Uno"]);
    expect((await wordDecksOfTeacher(TEA, s.client))[0]).toEqual({ id: two, name: "Dos", mode: "esfr", classes: ["A1"] });
    expect(await wordDecksOfTeacher(ROY, s.client)).toEqual([]);
    await s.classes.archiveClass(TEA, s.classId);
    expect(await wordDecksOfTeacher(TEA, s.client)).toEqual([]);
  });
});
