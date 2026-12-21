import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { ClassRepo, escapeLike, normalizeTags, type ClassInput } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { TeacherRepo } from "../src/lib/teacher";

const TEA = "tea@x.com";
const TEB = "teb@x.com";
const STU = "stu@x.com";
const STV = "stv@x.com";
const STW = "stw@x.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

const input: ClassInput = {
  name: "Francés A1 — mañana",
  level: "A1",
  schedule: "Lun/Mié 9:00",
  term: "2026–27",
  description: "Curso inicial",
  weeklyGoal: 20,
};

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const users: [string, number, string, string | null][] = [
    [TEA, 1, "Tea", null],
    [TEB, 1, "Teb", null],
    [STU, 0, "Stu Ana", null],
    [STV, 0, "Stv Bob", null],
    [STW, 0, "Stw 100%_x", null],
    ["blk@x.com", 0, "Blocked Blake", NOW.toISOString()],
  ];
  for (const [email, teacher, name, blocked] of users) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at, teacher, display_name, blocked_at) VALUES (?, 'x', 'member', ?, ?, ?, ?)",
      args: [email, NOW.toISOString(), teacher, name, blocked],
    });
  }
  const groups = new GroupRepo(client);
  const classes = new ClassRepo(client, groups);
  const teacher = new TeacherRepo(client, groups);
  const decks = new DeckRepo(client);
  const created = await classes.createClass(TEA, input);
  if (!created.ok) throw new Error(created.error);
  return { client, groups, classes, teacher, decks, classId: created.value.id };
}

describe("teacher-only", () => {
  it("answers 403 to a non-teacher on every operation", async () => {
    const { classes, classId } = await setup();
    const forbidden = { ok: false, status: 403 };
    expect(await classes.createClass(STU, input)).toMatchObject(forbidden);
    expect(await classes.updateClass(STU, classId, { name: "x" })).toMatchObject(forbidden);
    expect(await classes.archiveClass(STU, classId)).toMatchObject(forbidden);
    expect(await classes.unarchiveClass(STU, classId)).toMatchObject(forbidden);
    expect(await classes.listMyClasses(STU)).toMatchObject(forbidden);
    expect(await classes.searchUsers(STU, "stu")).toMatchObject(forbidden);
    expect(await classes.addStudents(STU, classId, [STV])).toMatchObject(forbidden);
    expect(await classes.removeStudent(STU, classId, STV)).toMatchObject(forbidden);
    expect(await classes.setStudentMarkers(STU, STV, { note: "x" })).toMatchObject(forbidden);
    expect(await classes.getStudentMarkers(STU, [STV])).toMatchObject(forbidden);
    expect(await classes.teacherRoster(STU)).toMatchObject(forbidden);
    expect(await classes.allTags(STU)).toMatchObject(forbidden);
  });

  it("a teacher outside the class gets 404, a plain member who is a teacher gets 403", async () => {
    const { classes, classId, client } = await setup();
    expect(await classes.updateClass(TEB, classId, { name: "x" })).toMatchObject({ status: 404 });
    await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [classId, TEB, NOW.toISOString()] });
    expect(await classes.updateClass(TEB, classId, { name: "x" })).toMatchObject({ status: 403 });
    expect(await classes.addStudents(TEB, classId, [STU])).toMatchObject({ status: 403 });
  });
});

describe("create / update / archive", () => {
  it("creates a class owned by the teacher, visible to students as a class", async () => {
    const { classes, groups, classId } = await setup();
    const mine = await classes.listMyClasses(TEA);
    if (!mine.ok) throw new Error(mine.error);
    expect(mine.value).toEqual([
      expect.objectContaining({ id: classId, name: input.name, level: "A1", schedule: input.schedule, term: input.term, weeklyGoal: 20, archived: false, studentCount: 0, myRole: "owner" }),
    ]);
    await classes.addStudents(TEA, classId, [STU]);
    const seen = (await groups.listGroups(STU))[0]!;
    expect(seen).toMatchObject({ kind: "class", level: "A1", schedule: input.schedule, weeklyGoal: 20, myRole: "member" });
  });

  it("leaves ordinary groups as kind 'group'", async () => {
    const { groups } = await setup();
    const g = await groups.createGroup(STU, { name: "Amigos" });
    if (!g.ok) throw new Error("g");
    expect(g.value).toMatchObject({ kind: "group", level: "", weeklyGoal: 0, archivedAt: "" });
  });

  it("validates fields", async () => {
    const { classes, classId } = await setup();
    const bad: Partial<ClassInput>[] = [
      { name: "  " },
      { name: "n".repeat(61) },
      { level: "D1" },
      { schedule: "s".repeat(61) },
      { term: "t".repeat(41) },
      { description: "d".repeat(301) },
      { weeklyGoal: -1 },
      { weeklyGoal: 2001 },
      { weeklyGoal: 1.5 },
      { weeklyGoal: "5" as unknown as number },
    ];
    for (const patch of bad) {
      expect(await classes.createClass(TEA, { ...input, ...patch }), JSON.stringify(patch)).toMatchObject({ ok: false, status: 400 });
      expect(await classes.updateClass(TEA, classId, patch), JSON.stringify(patch)).toMatchObject({ ok: false, status: 400 });
    }
    expect(await classes.createClass(TEA, { ...input, level: "", weeklyGoal: 2000, schedule: "", term: "", description: "" })).toMatchObject({ ok: true });
    expect(await classes.createClass(TEA, { ...input, weeklyGoal: 0 })).toMatchObject({ ok: true });
  });

  it("updates only the given fields, and archives / unarchives", async () => {
    const { classes, classId } = await setup();
    expect(await classes.updateClass(TEA, classId, { term: "2027", weeklyGoal: 5 })).toMatchObject({ ok: true });
    await classes.archiveClass(TEA, classId);
    const hidden = await classes.listMyClasses(TEA);
    expect(hidden.ok && hidden.value).toEqual([]);
    const all = await classes.listMyClasses(TEA, { includeArchived: true });
    expect(all.ok && all.value[0]).toMatchObject({ term: "2027", weeklyGoal: 5, level: "A1", archived: true });
    await classes.unarchiveClass(TEA, classId);
    const back = await classes.listMyClasses(TEA);
    expect(back.ok && back.value).toHaveLength(1);
  });

  it("does not list ordinary groups or other teachers' classes", async () => {
    const { classes, groups } = await setup();
    await groups.createGroup(TEA, { name: "Plain" });
    await classes.createClass(TEB, input);
    const mine = await classes.listMyClasses(TEA);
    expect(mine.ok && mine.value.map((c) => c.name)).toEqual([input.name]);
  });
});

describe("searchUsers", () => {
  it("needs 2 characters, matches email or name, hides blocked, caps at 20", async () => {
    const { classes, client } = await setup();
    expect(await classes.searchUsers(TEA, "s")).toMatchObject({ ok: false, status: 400 });
    expect(await classes.searchUsers(TEA, " s ")).toMatchObject({ ok: false, status: 400 });
    const byName = await classes.searchUsers(TEA, "ana");
    expect(byName.ok && byName.value).toEqual([{ email: STU, displayName: "Stu Ana", avatar: "", level: "", fullName: "" }]);
    const byEmail = await classes.searchUsers(TEA, "stv@");
    expect(byEmail.ok && byEmail.value.map((u) => u.email)).toEqual([STV]);
    const blocked = await classes.searchUsers(TEA, "blk@");
    expect(blocked.ok && blocked.value).toEqual([]);
    for (let i = 0; i < 25; i++) {
      await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)", args: [`bulk${i}@z.com`, NOW.toISOString()] });
    }
    const many = await classes.searchUsers(TEA, "bulk");
    expect(many.ok && many.value).toHaveLength(20);
  });

  it("treats % and _ literally", async () => {
    const { classes } = await setup();
    expect(escapeLike("a%b_c\\")).toBe("a\\%b\\_c\\\\");
    const pct = await classes.searchUsers(TEA, "100%");
    expect(pct.ok && pct.value.map((u) => u.email)).toEqual([STW]);
    const wild = await classes.searchUsers(TEA, "%%");
    expect(wild.ok && wild.value).toEqual([]);
    const under = await classes.searchUsers(TEA, "__");
    expect(under.ok && under.value).toEqual([]);
  });
});

describe("addStudents / removeStudent", () => {
  it("reports unknown, blocked and already-members, and logs member_added", async () => {
    const { classes, classId, client, groups } = await setup();
    const first = await classes.addStudents(TEA, classId, [STU.toUpperCase(), STU, "nobody@x.com", "blk@x.com", "not an email"]);
    expect(first).toMatchObject({ ok: true, value: { added: [STU], unknown: ["not an email", "nobody@x.com"], blocked: ["blk@x.com"], already: [] } });
    const second = await classes.addStudents(TEA, classId, [STU, STV, TEA]);
    expect(second).toMatchObject({ ok: true, value: { added: [STV], already: [STU, TEA] } });
    const members = await groups.listMembers(TEA, classId);
    expect(members.find((m) => m.userId === STU)?.role).toBe("member");
    const acts = await client.execute({ sql: "SELECT user_id, ref_id FROM group_activity WHERE group_id = ? AND kind = 'member_added'", args: [classId] });
    expect(acts.rows.map((r) => r.ref_id).sort()).toEqual([STU, STV]);
  });

  it("limits a call to 50 and rejects empty lists", async () => {
    const { classes, classId } = await setup();
    expect(await classes.addStudents(TEA, classId, Array.from({ length: 51 }, (_, i) => `u${i}@x.com`))).toMatchObject({ status: 400 });
    expect(await classes.addStudents(TEA, classId, [])).toMatchObject({ status: 400 });
  });

  it("rejects adds to an archived class but allows them again after unarchiving", async () => {
    const { classes, classId, groups } = await setup();
    await classes.archiveClass(TEA, classId);
    expect(await classes.addStudents(TEA, classId, [STU])).toMatchObject({ ok: false, status: 400 });
    expect((await groups.listMembers(TEA, classId)).map((m) => m.userId)).toEqual([TEA]);
    await classes.unarchiveClass(TEA, classId);
    expect(await classes.addStudents(TEA, classId, [STU])).toMatchObject({ ok: true });
  });

  it("removes students; never the owner; a co-teacher only by the owner", async () => {
    const { classes, classId, groups, client } = await setup();
    await classes.addStudents(TEA, classId, [STU, TEB]);
    await groups.setRole(TEA, classId, TEB, "moderator");
    await classes.addStudents(TEA, classId, [STV]);
    // moderator teacher: can remove a student, not the owner, not the owner-level peer rules
    expect(await classes.removeStudent(TEB, classId, STU)).toMatchObject({ ok: true });
    expect(await classes.removeStudent(TEB, classId, TEA)).toMatchObject({ ok: false, status: 403 });
    expect(await classes.removeStudent(TEA, classId, TEA)).toMatchObject({ ok: false, status: 403 });
    expect(await classes.removeStudent(TEA, classId, "ghost@x.com")).toMatchObject({ ok: false, status: 404 });
    // a second moderator teacher cannot be removed by another moderator, only by the owner
    await client.execute({ sql: "UPDATE users SET teacher = 1 WHERE email = ?", args: [STV] });
    await groups.setRole(TEA, classId, STV, "moderator");
    expect(await classes.removeStudent(TEB, classId, STV)).toMatchObject({ ok: false, status: 403 });
    expect(await classes.removeStudent(TEA, classId, STV)).toMatchObject({ ok: true });
    expect((await groups.listMembers(TEA, classId)).map((m) => m.userId).sort()).toEqual([TEA, TEB]);
  });
});

describe("markers", () => {
  it("normalises tags", () => {
    expect(normalizeTags(["  Oral ", "oral", "", "ORAL", "Escrito"])).toEqual({ ok: true, tags: ["Oral", "Escrito"] });
    expect(normalizeTags(["x".repeat(25)])).toMatchObject({ ok: false });
    expect(normalizeTags(Array.from({ length: 11 }, (_, i) => `t${i}`))).toMatchObject({ ok: false });
    expect(normalizeTags(Array.from({ length: 10 }, (_, i) => `t${i}`))).toMatchObject({ ok: true });
    expect(normalizeTags("a")).toMatchObject({ ok: false });
  });

  it("stores markers privately, merges patches and validates", async () => {
    const { classes, classId, client } = await setup();
    await classes.addStudents(TEA, classId, [STU]);
    const set = await classes.setStudentMarkers(TEA, STU, { level: "B1", tags: [" Oral ", "oral", "Beca"], note: "Muy atenta" });
    expect(set).toMatchObject({ ok: true, value: { level: "B1", tags: ["Oral", "Beca"], note: "Muy atenta" } });
    expect(await classes.setStudentMarkers(TEA, STU, { note: "Otra" })).toMatchObject({ value: { level: "B1", tags: ["Oral", "Beca"], note: "Otra" } });
    expect(await classes.setStudentMarkers(TEA, STU, { level: "Z9" })).toMatchObject({ status: 400 });
    expect(await classes.setStudentMarkers(TEA, STU, { note: "n".repeat(1001) })).toMatchObject({ status: 400 });
    expect(await classes.setStudentMarkers(TEA, STU, { tags: ["x".repeat(25)] })).toMatchObject({ status: 400 });
    const got = await classes.getStudentMarkers(TEA, [STU, STV]);
    expect(got).toMatchObject({ ok: true, value: { [STU]: { level: "B1" }, [STV]: { level: "", tags: [], note: "" } } });
    const stored = await client.execute({ sql: "SELECT tags FROM teacher_students WHERE student_id = ?", args: [STU] });
    expect(JSON.parse(String(stored.rows[0]?.tags))).toEqual(["Oral", "Beca"]);
  });

  it("is private to each teacher and needs a shared class", async () => {
    const { classes, classId } = await setup();
    await classes.addStudents(TEA, classId, [STU]);
    await classes.setStudentMarkers(TEA, STU, { level: "A2", tags: ["secreto"], note: "privado" });
    // no shared class: STV is in nobody's class; STU is not in TEB's
    expect(await classes.setStudentMarkers(TEA, STV, { note: "x" })).toMatchObject({ ok: false, status: 404 });
    expect(await classes.setStudentMarkers(TEB, STU, { note: "x" })).toMatchObject({ ok: false, status: 404 });
    // TEB teaches STU too: still cannot read TEA's markers
    const created = await classes.createClass(TEB, input);
    if (!created.ok) throw new Error("c");
    await classes.addStudents(TEB, created.value.id, [STU]);
    const seenByB = await classes.getStudentMarkers(TEB, [STU]);
    expect(seenByB).toMatchObject({ ok: true, value: { [STU]: { level: "", tags: [], note: "" } } });
    expect((await classes.allTags(TEB)).ok && (await classes.allTags(TEB))).toMatchObject({ value: [] });
    await classes.setStudentMarkers(TEB, STU, { tags: ["otro"] });
    const roster = await classes.teacherRoster(TEB);
    expect(roster.ok && roster.value[0]?.markers).toEqual({ level: "", tags: ["otro"], note: "" });
    // the student and the markers' table never meet through the group read
    const row = JSON.stringify(await classes.getStudentMarkers(TEA, [STU]));
    expect(row).toContain("privado");
  });

  it("lists every tag a teacher used, once", async () => {
    const { classes, classId } = await setup();
    await classes.addStudents(TEA, classId, [STU, STV]);
    await classes.setStudentMarkers(TEA, STU, { tags: ["Oral", "beca"] });
    await classes.setStudentMarkers(TEA, STV, { tags: ["ORAL", "Zeta"] });
    const tags = await classes.allTags(TEA);
    expect(tags.ok && tags.value).toEqual(["beca", "Oral", "Zeta"]);
  });
});

describe("roster and class progress", () => {
  async function withActivity() {
    const ctx = await setup();
    const { classes, classId, decks, groups, client } = ctx;
    const second = await classes.createClass(TEA, { ...input, name: "Francés A1 — tarde", weeklyGoal: 0 });
    if (!second.ok) throw new Error("second");
    const tarde = second.value.id;
    await classes.addStudents(TEA, classId, [STU, STV]);
    await classes.addStudents(TEA, tarde, [STV, STW]);
    const deck = await decks.createDeck(TEA, { name: "Unité 1", mode: "fres", articleMode: "definite" });
    await decks.addCards(TEA, deck.id, [{ text: "chat", answer: "gato" }]);
    const mine = await decks.createDeck(TEA, { name: "Privado", mode: "fres", articleMode: "definite" });
    await groups.shareDeck(TEA, deck.id, classId, "view");
    const cardId = String((await client.execute({ sql: "SELECT id FROM cards WHERE deck_id = ?", args: [deck.id] })).rows[0]?.id);
    const log = (user: string, deckId: string, at: string, correct: number) =>
      client.execute({
        sql: `INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, correct, idem_key) VALUES (?, ?, ?, ?, 3, ?, ?, '')`,
        args: [crypto.randomUUID(), cardId, user, deckId, at, correct],
      });
    for (let i = 0; i < 3; i++) await log(STU, deck.id, "2026-12-19T10:00:00.000Z", i === 0 ? 0 : 1);
    await log(STU, mine.id, "2026-12-19T10:00:00.000Z", 1); // not shared: not counted
    await log(STU, deck.id, "2026-11-01T10:00:00.000Z", 1); // old
    await classes.setStudentMarkers(TEA, STU, { level: "B1", tags: ["Oral"] });
    await classes.setStudentMarkers(TEA, STV, { level: "A2", tags: ["oral", "beca"] });
    return { ...ctx, tarde };
  }

  it("builds one row per student with stats only from shared decks", async () => {
    const { classes, classId, tarde } = await withActivity();
    const res = await classes.teacherRoster(TEA, {}, NOW);
    if (!res.ok) throw new Error(res.error);
    expect(res.value.map((r) => r.email)).toEqual([STU, STV, STW]);
    const stu = res.value[0]!;
    expect(stu).toMatchObject({ displayName: "Stu Ana", reviews7: 3, lastActive: "2026-12-19T10:00:00.000Z", belowGoal: true, classes: [{ id: classId }] });
    expect(stu.accuracy7).toBeCloseTo(2 / 3);
    const stv = res.value[1]!;
    // Same-millisecond creation makes the order of the two classes arbitrary.
    expect(stv.classes.map((c) => c.id).sort()).toEqual([classId, tarde].sort());
    expect(stv).toMatchObject({ reviews7: 0, accuracy7: null, belowGoal: true });
    expect(res.value[2]).toMatchObject({ reviews7: 0, belowGoal: false }); // only in the class without a goal
  });

  it("filters by class, level, tag (combined)", async () => {
    const { classes, classId, tarde } = await withActivity();
    const emails = async (o: Parameters<ClassRepo["teacherRoster"]>[1]) => {
      const r = await classes.teacherRoster(TEA, o, NOW);
      return r.ok ? r.value.map((x) => x.email) : r.error;
    };
    expect(await emails({ classId })).toEqual([STU, STV]);
    expect(await emails({ classId: tarde })).toEqual([STV, STW]);
    expect(await emails({ level: "A2" })).toEqual([STV]);
    expect(await emails({ tag: "ORAL" })).toEqual([STU, STV]);
    expect(await emails({ tag: "beca" })).toEqual([STV]);
    expect(await emails({ tag: "oral", level: "B1" })).toEqual([STU]);
    expect(await emails({ classId: tarde, level: "B1" })).toEqual([]);
  });

  it("hides archived classes unless asked", async () => {
    const { classes, classId, tarde } = await withActivity();
    await classes.archiveClass(TEA, tarde);
    const def = await classes.teacherRoster(TEA, {}, NOW);
    expect(def.ok && def.value.map((r) => r.email)).toEqual([STU, STV]);
    const all = await classes.teacherRoster(TEA, { includeArchived: true }, NOW);
    expect(all.ok && all.value.map((r) => r.email)).toEqual([STU, STV, STW]);
    expect(classId).toBeTruthy();
  });

  it("does not show another teacher's students", async () => {
    const { classes } = await withActivity();
    const res = await classes.teacherRoster(TEB, {}, NOW);
    expect(res.ok && res.value).toEqual([]);
  });

  it("adds markers and belowGoal to classProgress", async () => {
    const { teacher, classId, tarde } = await withActivity();
    const res = await teacher.classProgress(TEA, classId, NOW);
    if (!res.ok) throw new Error(res.error);
    expect(res.value.weeklyGoal).toBe(20);
    const stu = res.value.members.find((m) => m.userId === STU)!;
    expect(stu).toMatchObject({ reviews7: 3, belowGoal: true, markers: { level: "B1", tags: ["Oral"], note: "" } });
    const owner = res.value.members.find((m) => m.userId === TEA)!;
    expect(owner).toMatchObject({ belowGoal: false, markers: { level: "", tags: [], note: "" } });
    const other = await teacher.classProgress(TEA, tarde, NOW);
    expect(other.ok && other.value.members.every((m) => !m.belowGoal)).toBe(true);
    // another teacher with powers in the class sees none of TEA's markers
    expect(await teacher.classProgress(TEB, classId, NOW)).toMatchObject({ ok: false });
  });
});
