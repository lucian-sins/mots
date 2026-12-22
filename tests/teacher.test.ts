import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { listAdminGroups, listUsers, recentLog, runAdminGroups, runUserAction, type Actor } from "../src/lib/admin";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { isGroupTeacher, userActionProblem } from "../src/lib/roles";
import { TeacherRepo, isValidDueDate } from "../src/lib/teacher";

const TEA = "tea@x.com"; // teacher, owns the class
const TEB = "teb@x.com"; // teacher, assigned by an admin
const STU = "stu@x.com";
const STV = "stv@x.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const ENV = { MOTS_SUPERUSER_EMAIL: "root@x.com" };
const root: Actor = { email: "root@x.com", role: "member", superuser: true };
const admin: Actor = { email: "ada@x.com", role: "admin", superuser: false };
const member: Actor = { email: "mia@x.com", role: "member", superuser: false };

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const [email, teacher] of [[TEA, 1], [TEB, 1], [STU, 0], [STV, 0], ["ada@x.com", 0], ["root@x.com", 0]] as const) {
    const role = email === "ada@x.com" ? "admin" : "member";
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at, teacher) VALUES (?, 'x', ?, ?, ?)",
      args: [email, role, NOW.toISOString(), teacher],
    });
  }
  const groups = new GroupRepo(client);
  const teacher = new TeacherRepo(client, groups);
  const decks = new DeckRepo(client);
  const created = await groups.createGroup(TEA, { name: "Clase" });
  if (!created.ok) throw new Error("group");
  const group = created.value;
  await groups.invite(TEA, group.id, STU);
  await groups.invite(TEA, group.id, STV);
  return { client, groups, teacher, decks, group };
}

describe("isGroupTeacher", () => {
  it("needs the flag and owner/moderator", () => {
    expect(isGroupTeacher(true, "owner")).toBe(true);
    expect(isGroupTeacher(true, "moderator")).toBe(true);
    expect(isGroupTeacher(true, "member")).toBe(false);
    expect(isGroupTeacher(false, "owner")).toBe(false);
    expect(isGroupTeacher(false, "moderator")).toBe(false);
  });
});

describe("userActionProblem set-teacher", () => {
  const plain = { email: "u@x.com", role: "member" as const, superuser: false };
  it("follows the protection rules of the other actions", () => {
    expect(userActionProblem(admin, plain, "set-teacher")).toBeNull();
    expect(userActionProblem(member, plain, "set-teacher")).toBe("forbidden");
    expect(userActionProblem(admin, { ...plain, superuser: true }, "set-teacher")).toBe("protected");
    expect(userActionProblem(root, { email: root.email, role: "member", superuser: true }, "set-teacher")).toBeNull();
    expect(userActionProblem(admin, { ...plain, role: "admin" }, "set-teacher")).toBe("protected");
    expect(userActionProblem(root, { ...plain, role: "admin" }, "set-teacher")).toBeNull();
    expect(userActionProblem(admin, { email: admin.email, role: "admin", superuser: false }, "set-teacher")).toBeNull();
  });
});

describe("admin: set-teacher and assign-group", () => {
  it("sets the flag, lists it and logs it", async () => {
    const { client } = await setup();
    const res = await runUserAction(client, admin, { op: "set-teacher", email: STU, teacher: true }, ENV);
    expect(res).toEqual({ ok: true, result: { email: STU, teacher: true } });
    expect((await listUsers(client, ENV)).find((u) => u.email === STU)?.teacher).toBe(true);
    expect((await recentLog(client))[0]).toMatchObject({ action: "user.set-teacher", target: STU });
    await runUserAction(client, admin, { op: "set-teacher", email: STU, teacher: false }, ENV);
    expect((await listUsers(client, ENV)).find((u) => u.email === STU)?.teacher).toBe(false);
  });

  it("refuses members, bad input and protected targets", async () => {
    const { client } = await setup();
    expect(await runUserAction(client, member, { op: "set-teacher", email: STU, teacher: true }, ENV)).toMatchObject({ ok: false, status: 403 });
    expect(await runUserAction(client, admin, { op: "set-teacher", email: STU, teacher: "yes" }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runUserAction(client, admin, { op: "set-teacher", email: "root@x.com", teacher: true }, ENV)).toMatchObject({ ok: false, status: 403 });
  });

  it("assigns a teacher as moderator, upgrades members, never touches the owner", async () => {
    const { client, groups, group } = await setup();
    // TEB is not in the group yet
    let res = await runAdminGroups(client, admin, { op: "assign-group", email: TEB, groupId: group.id });
    expect(res).toMatchObject({ ok: true, result: { role: "moderator" } });
    expect((await groups.getGroup(TEB, group.id))?.myRole).toBe("moderator");
    expect((await groups.getGroup(TEB, group.id))?.iAmTeacher).toBe(true);
    // owner unchanged
    res = await runAdminGroups(client, admin, { op: "assign-group", email: TEA, groupId: group.id });
    expect(res).toMatchObject({ ok: true, result: { role: "owner" } });
    expect((await groups.getGroup(TEA, group.id))?.myRole).toBe("owner");
    // unassign: moderator -> member; owner stays
    await runAdminGroups(client, admin, { op: "unassign-group", email: TEB, groupId: group.id });
    expect((await groups.getGroup(TEB, group.id))?.myRole).toBe("member");
    expect((await groups.getGroup(TEB, group.id))?.iAmTeacher).toBe(false);
    await runAdminGroups(client, admin, { op: "unassign-group", email: TEA, groupId: group.id });
    expect((await groups.getGroup(TEA, group.id))?.myRole).toBe("owner");
    expect((await recentLog(client)).map((l) => l.action)).toContain("group.assign-teacher");
  });

  it("upgrades an existing member and rejects non-teachers / unknown groups", async () => {
    const { client, groups, group } = await setup();
    await client.execute({ sql: "UPDATE users SET teacher = 1 WHERE email = ?", args: [STU] });
    expect(await runAdminGroups(client, admin, { op: "assign-group", email: STU, groupId: group.id })).toMatchObject({ ok: true });
    expect((await groups.getGroup(STU, group.id))?.myRole).toBe("moderator");
    expect(await runAdminGroups(client, admin, { op: "assign-group", email: STV, groupId: group.id })).toMatchObject({ ok: false, status: 400 });
    expect(await runAdminGroups(client, admin, { op: "assign-group", email: TEB, groupId: "nope" })).toMatchObject({ ok: false, status: 404 });
    expect(await runAdminGroups(client, member, { op: "assign-group", email: TEB, groupId: group.id })).toMatchObject({ ok: false, status: 403 });
  });

  it("reads all groups and the powers per teacher", async () => {
    const { client, group } = await setup();
    await runAdminGroups(client, admin, { op: "assign-group", email: TEB, groupId: group.id });
    const read = await listAdminGroups(client);
    expect(read.groups).toEqual([{ id: group.id, name: "Clase", emoji: "img:bubbles", ownerEmail: TEA, memberCount: 4 }]);
    expect(read.teachers.find((t) => t.email === TEB)?.groups).toEqual([{ id: group.id, name: "Clase", role: "moderator" }]);
    expect(read.teachers.find((t) => t.email === TEA)?.groups[0]?.role).toBe("owner");
  });
});

describe("announcements", () => {
  it("only teachers of the group write; members read", async () => {
    const { teacher, group, groups } = await setup();
    expect(await teacher.announce(STU, group.id, "hola")).toMatchObject({ ok: false, status: 403 });
    expect(await teacher.announce("zed@x.com", group.id, "hola")).toMatchObject({ ok: false, status: 404 });
    // a moderator who is not a teacher has no powers
    await groups.setRole(TEA, group.id, STU, "moderator");
    expect(await teacher.announce(STU, group.id, "hola")).toMatchObject({ ok: false, status: 403 });
    const ok = await teacher.announce(TEA, group.id, "  Examen el lunes  ");
    expect(ok.ok).toBe(true);
    const list = await teacher.listAnnouncements(STV, group.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ body: "Examen el lunes", authorId: TEA, pinned: false });
    expect(await teacher.listAnnouncements("zed@x.com", group.id)).toEqual([]);
    const activity = await groups.listActivity(STV, group.id);
    expect(activity.some((a) => a.kind === "announcement")).toBe(true);
  });

  it("enforces the length limits", async () => {
    const { teacher, group } = await setup();
    expect(await teacher.announce(TEA, group.id, "   ")).toMatchObject({ ok: false, status: 400 });
    expect(await teacher.announce(TEA, group.id, "x".repeat(1001))).toMatchObject({ ok: false, status: 400 });
    expect((await teacher.announce(TEA, group.id, "x".repeat(1000))).ok).toBe(true);
  });

  it("soft-deletes, and pins at most 3 (the oldest is unpinned)", async () => {
    const { teacher, group } = await setup();
    const ids: string[] = [];
    for (const body of ["a", "b", "c", "d"]) {
      const res = await teacher.announce(TEA, group.id, body, true);
      if (!res.ok) throw new Error();
      ids.push(res.value.id);
      await new Promise((r) => setTimeout(r, 3)); // distinct created_at
    }
    let list = await teacher.listAnnouncements(STU, group.id);
    expect(list.filter((a) => a.pinned).map((a) => a.body).sort()).toEqual(["b", "c", "d"]);
    expect(list.map((a) => a.body)).toEqual(["d", "c", "b", "a"]); // pinned first, newest first
    expect((await teacher.pinAnnouncement(TEA, group.id, ids[0]!, true)).ok).toBe(true);
    list = await teacher.listAnnouncements(STU, group.id);
    expect(list.filter((a) => a.pinned).map((a) => a.body).sort()).toEqual(["a", "c", "d"]);
    expect((await teacher.pinAnnouncement(TEA, group.id, ids[0]!, false)).ok).toBe(true);
    expect(await teacher.pinAnnouncement(STU, group.id, ids[1]!, true)).toMatchObject({ ok: false, status: 403 });

    expect(await teacher.deleteAnnouncement(STU, group.id, ids[3]!)).toMatchObject({ ok: false, status: 403 });
    expect((await teacher.deleteAnnouncement(TEA, group.id, ids[3]!)).ok).toBe(true);
    expect(await teacher.deleteAnnouncement(TEA, group.id, ids[3]!)).toMatchObject({ ok: false, status: 404 });
    expect((await teacher.listAnnouncements(STU, group.id)).map((a) => a.body)).not.toContain("d");
  });
});

describe("highlighted decks", () => {
  async function withDeck() {
    const ctx = await setup();
    const deck = await ctx.decks.createDeck(TEA, { name: "Unité 1", mode: "fres", articleMode: "definite" });
    await ctx.decks.addCards(TEA, deck.id, [
      { text: "chat", answer: "gato" },
      { text: "maison", answer: "casa" },
      { text: "livre", answer: "libro" },
    ]);
    const other = await ctx.decks.createDeck(TEA, { name: "Privado", mode: "fres", articleMode: "definite" });
    await ctx.groups.shareDeck(TEA, deck.id, ctx.group.id, "view");
    return { ...ctx, deck, other };
  }

  it("rejects non-teachers, unshared decks and bad dates", async () => {
    const { teacher, group, deck, other } = await withDeck();
    expect(await teacher.featureDeck(STU, group.id, deck.id, true)).toMatchObject({ ok: false, status: 403 });
    expect(await teacher.featureDeck(TEA, group.id, other.id, true)).toMatchObject({ ok: false, status: 404 });
    expect(await teacher.featureDeck(TEA, group.id, deck.id, true, "", "2026-02-30")).toMatchObject({ ok: false, status: 400 });
    expect(await teacher.featureDeck(TEA, group.id, deck.id, true, "", "next week")).toMatchObject({ ok: false, status: 400 });
    expect(await teacher.featureDeck(TEA, group.id, deck.id, true, "n".repeat(201))).toMatchObject({ ok: false, status: 400 });
    expect(isValidDueDate("2026-12-31")).toBe(true);
    expect(isValidDueDate("2026-13-01")).toBe(false);
  });

  it("features a deck, lists it first, and clears it", async () => {
    const { teacher, groups, decks, group, deck } = await withDeck();
    const second = await decks.createDeck(TEA, { name: "Zeta", mode: "fres", articleMode: "definite" });
    await groups.shareDeck(TEA, second.id, group.id, "view");
    expect((await teacher.featureDeck(TEA, group.id, second.id, true, "Para el viernes", "2026-12-25")).ok).toBe(true);
    const list = await groups.listGroupDecks(STU, group.id);
    expect(list[0]).toMatchObject({ deckId: second.id, featured: true, featuredNote: "Para el viernes", dueAt: "2026-12-25" });
    expect(list[1]).toMatchObject({ deckId: deck.id, featured: false, dueAt: "" });
    // re-sharing keeps the highlight
    await groups.shareDeck(TEA, second.id, group.id, "edit");
    expect((await groups.listGroupDecks(STU, group.id))[0]?.featured).toBe(true);
    await teacher.featureDeck(TEA, group.id, second.id, false);
    expect((await groups.listGroupDecks(STU, group.id)).every((d) => !d.featured && d.dueAt === "")).toBe(true);
  });

  it("builds the class progress for teachers only", async () => {
    const { client, teacher, groups, group, deck } = await withDeck();
    expect(await teacher.classProgress(STU, group.id)).toMatchObject({ ok: false, status: 403 });
    expect(await teacher.classProgress("zed@x.com", group.id)).toMatchObject({ ok: false, status: 404 });
    await teacher.featureDeck(TEA, group.id, deck.id, true);
    const cards = (await client.execute({ sql: "SELECT id FROM cards WHERE deck_id = ?", args: [deck.id] })).rows.map((r) => String(r.id));
    // STU started 2 cards and answered 3 times (2 right) in the last week, plus an old one and a private deck answer
    for (const id of cards.slice(0, 2)) {
      await client.execute({
        sql: "INSERT INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at) VALUES (?, ?, 'fwd', '{}', ?, ?)",
        args: [STU, id, NOW.toISOString(), NOW.toISOString()],
      });
    }
    const log = (user: string, deckId: string, at: string, correct: number) =>
      client.execute({
        sql: `INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, correct, idem_key)
              VALUES (?, ?, ?, ?, 3, ?, ?, '')`,
        args: [crypto.randomUUID(), cards[0]!, user, deckId, at, correct],
      });
    await log(STU, deck.id, "2026-12-19T10:00:00.000Z", 1);
    await log(STU, deck.id, "2026-12-18T10:00:00.000Z", 1);
    await log(STU, deck.id, "2026-12-17T10:00:00.000Z", 0);
    await log(STU, deck.id, "2026-11-01T10:00:00.000Z", 1);
    await log(STU, "private-deck", "2026-12-20T09:00:00.000Z", 1);

    const res = await teacher.classProgress(TEA, group.id, NOW);
    if (!res.ok) throw new Error(res.error);
    expect(res.value.featuredDecks).toEqual([{ deckId: deck.id, name: "Unité 1", cardCount: 3 }]);
    expect(res.value.members.map((m) => m.userId)).toEqual([TEA, STU, STV]);
    expect(res.value.members[0]).toMatchObject({ role: "owner", teacher: true });
    const stu = res.value.members.find((m) => m.userId === STU)!;
    expect(stu).toMatchObject({ teacher: false, reviews7: 3, lastActive: "2026-12-19T10:00:00.000Z" });
    expect(stu.accuracy7).toBeCloseTo(2 / 3);
    expect(stu.decks).toEqual([{ deckId: deck.id, started: 2, total: 3 }]);
    const stv = res.value.members.find((m) => m.userId === STV)!;
    expect(stv).toMatchObject({ reviews7: 0, accuracy7: null, lastActive: "" });
    expect(stv.decks).toEqual([{ deckId: deck.id, started: 0, total: 3 }]);
    void groups;
  });
});
