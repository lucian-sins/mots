import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { processAuth } from "../src/lib/auth-flows";
import { ClassAccessRepo, JOIN_RATE_PER_HOUR } from "../src/lib/class-access";
import { ClassRepo, listMyClassesAsStudent, type ClassInput } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo, MAX_GROUP_SIZE } from "../src/lib/groups";
import { JOIN_ALPHABET, formatJoinCode, generateJoinCode, parseJoinCode } from "../src/lib/join-code";
import { SqlAuthStore } from "../src/lib/store";
import { TeacherRepo } from "../src/lib/teacher";

const TEA = "tea@x.com";
const TEB = "teb@x.com";
const STU = "stu@x.com";
const STV = "stv@x.com";
const BLK = "blk@x.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");
const IP = "203.0.113.7";

const input: ClassInput = {
  name: "Francés A1",
  level: "A1",
  schedule: "Lun 9:00",
  term: "2026–27",
  description: "Curso inicial",
  weeklyGoal: 20,
};

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const users: [string, number, string, string | null][] = [
    [TEA, 1, "Tea Teacher", null],
    [TEB, 1, "Teb", null],
    [STU, 0, "Stu", null],
    [STV, 0, "Stv", null],
    [BLK, 0, "Blake", NOW.toISOString()],
  ];
  for (const [email, teacher, name, blocked] of users) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at, teacher, display_name, blocked_at) VALUES (?, 'x', 'member', ?, ?, ?, ?)",
      args: [email, NOW.toISOString(), teacher, name, blocked],
    });
  }
  const groups = new GroupRepo(client);
  const classes = new ClassRepo(client, groups);
  const access = new ClassAccessRepo(client, groups);
  const teacher = new TeacherRepo(client, groups);
  const decks = new DeckRepo(client);
  const a = await classes.createClass(TEA, input);
  const b = await classes.createClass(TEA, { ...input, name: "Francés A2" });
  if (!a.ok || !b.ok) throw new Error("class");
  return { client, groups, classes, access, teacher, decks, classId: a.value.id, otherId: b.value.id };
}

const memberRow = async (client: ReturnType<typeof createClient>, classId: string, user: string) =>
  (await client.execute({ sql: "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", args: [classId, user] })).rows[0];

async function linkFor(env: Awaited<ReturnType<typeof setup>>, options = {}) {
  const made = await env.access.createLink(TEA, env.classId, options, NOW);
  if (!made.ok) throw new Error(made.error);
  return made.value.link;
}

describe("join codes", () => {
  it("generates 8 characters from the unambiguous alphabet and shows XXXX-XXXX", () => {
    expect(JOIN_ALPHABET).not.toMatch(/[01OIL]/);
    for (let i = 0; i < 200; i++) {
      const code = generateJoinCode();
      expect(code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{8}$/);
      expect(formatJoinCode(code)).toMatch(/^.{4}-.{4}$/);
    }
  });

  it("parses with or without dash, any case, and rejects the rest", () => {
    expect(parseJoinCode("abcd-efgh")).toBe("ABCDEFGH");
    expect(parseJoinCode(" ABCD EFGH ")).toBe("ABCDEFGH");
    expect(parseJoinCode("ABCDEFGH")).toBe("ABCDEFGH");
    for (const bad of ["", "ABCDEFG", "ABCDEFGHJ", "ABCD-EFG0", "ABCD-EFGO", "ABCD-EFG1", "ABCD-EFGI", "ABCD-EFGL", 12345678, null, undefined]) {
      expect(parseJoinCode(bad)).toBeNull();
    }
  });
});

describe("teacher: link management", () => {
  it("creates, reads, updates, regenerates (old code dead at once) and disables", async () => {
    const env = await setup();
    const { access, classId } = env;
    expect(await access.getLink(TEA, classId, NOW)).toMatchObject({ ok: true, value: { link: null } });
    const link = await linkFor(env, { expiry: "7d", maxUses: 5, restricted: false });
    expect(link).toMatchObject({ enabled: true, maxUses: 5, uses: 0, restricted: false, status: "active", expiryDays: 7 });
    expect(link.url).toMatch(new RegExp(`/join/${link.code}$`));
    expect(link.display).toBe(formatJoinCode(link.code));
    expect(Date.parse(link.expiresAt) - NOW.getTime()).toBe(7 * 86_400_000);
    expect(await access.createLink(TEA, classId, {}, NOW)).toMatchObject({ ok: false, status: 400 });

    const updated = await access.updateLink(TEA, classId, { expiry: "never", maxUses: 0, restricted: true }, NOW);
    expect(updated).toMatchObject({ ok: true, value: { link: { expiresAt: "", maxUses: 0, restricted: true } } });

    const first = await access.joinWithCode(STU, link.code, IP, NOW);
    expect(first.ok).toBe(false); // restricted and STU is not listed
    await access.updateLink(TEA, classId, { restricted: false }, NOW);
    expect(await access.joinWithCode(STU, link.code, IP, NOW)).toMatchObject({ ok: true });

    const fresh = await access.regenerateLink(TEA, classId, NOW);
    if (!fresh.ok) throw new Error(fresh.error);
    expect(fresh.value.link.code).not.toBe(link.code);
    expect(fresh.value.link.uses).toBe(0);
    expect(await access.joinWithCode(STV, link.code, IP, NOW)).toMatchObject({ ok: false, status: 404 });
    expect(await access.joinWithCode(STV, fresh.value.link.code, IP, NOW)).toMatchObject({ ok: true });

    const off = await access.disableLink(TEA, classId, NOW);
    expect(off).toMatchObject({ ok: true, value: { link: { enabled: false, status: "disabled" } } });
  });

  it("rejects bad options", async () => {
    const { access, classId } = await setup();
    for (const bad of [{ expiry: "1y" }, { maxUses: -1 }, { maxUses: 1.5 }, { maxUses: 100000 }, { enabled: "yes" }, { restricted: 1 }]) {
      expect(await access.createLink(TEA, classId, bad as never, NOW)).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("a regenerated link gets a fresh expiry window", async () => {
    const env = await setup();
    const link = await linkFor(env, { expiry: "7d" });
    const later = new Date(NOW.getTime() + 30 * 86_400_000);
    expect((await env.access.getLink(TEA, env.classId, later)).ok && link.status).toBe("active");
    const fresh = await env.access.regenerateLink(TEA, env.classId, later);
    expect(fresh).toMatchObject({ ok: true, value: { link: { status: "active" } } });
  });
});

describe("teacher-only", () => {
  it("answers 403 to a student and 404 to a teacher who is not in the class, on every operation", async () => {
    const env = await setup();
    const { access, classId, otherId } = env;
    await linkFor(env);
    const calls = (who: string) => [
      access.getLink(who, classId),
      access.createLink(who, classId),
      access.updateLink(who, classId, { enabled: false }),
      access.regenerateLink(who, classId),
      access.disableLink(who, classId),
      access.accessList(who, classId),
      access.accessAdd(who, classId, ["n@x.com"]),
      access.accessRemove(who, classId, STU),
      access.assignDeck(who, "d", [classId]),
      access.moveStudent(who, STU, classId, otherId),
    ];
    for (const r of await Promise.all(calls(STU))) expect(r).toMatchObject({ ok: false, status: 403 });
    for (const r of await Promise.all(calls(TEB))) expect(r).toMatchObject({ ok: false, status: 404 });
    // The class has no hidden side effects from the refused calls.
    expect(await access.getLink(TEA, classId, NOW)).toMatchObject({ ok: true, value: { link: { enabled: true } } });
  });

  it("a teacher who is only a plain member of the class gets 403", async () => {
    const { access, client, classId } = await setup();
    await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [classId, TEB, NOW.toISOString()] });
    expect(await access.createLink(TEB, classId)).toMatchObject({ ok: false, status: 403 });
    expect(await access.accessList(TEB, classId)).toMatchObject({ ok: false, status: 403 });
  });
});

describe("looking at a link never joins", () => {
  it("lookupJoin shows the class without changing anything", async () => {
    const env = await setup();
    const link = await linkFor(env);
    const seen = await env.access.lookupJoin(link.display.toLowerCase(), STU, IP, NOW);
    expect(seen).toMatchObject({ ok: true, value: { lookup: { state: "ok", preview: { name: "Francés A1", level: "A1", schedule: "Lun 9:00", teacherName: "Tea Teacher" } } } });
    expect(JSON.stringify(seen)).not.toContain(TEA);
    await env.access.lookupJoin(link.code, null, IP, NOW);
    expect(await memberRow(env.client, env.classId, STU)).toBeUndefined();
    expect((await env.access.getLink(TEA, env.classId, NOW)) as never).toMatchObject({ value: { link: { uses: 0 } } });
  });
});

describe("joining with a code", () => {
  it("joins, counts the use, logs the activity and treats a second tap as already a member", async () => {
    const env = await setup();
    const link = await linkFor(env);
    const joined = await env.access.joinWithCode(STU, formatJoinCode(link.code).toLowerCase(), IP, NOW);
    expect(joined).toMatchObject({ ok: true, value: { classId: env.classId, already: false } });
    expect((await memberRow(env.client, env.classId, STU))?.role).toBe("member");
    expect(await env.access.joinWithCode(STU, link.code, IP, NOW)).toMatchObject({ ok: true, value: { already: true } });
    const got = await env.access.getLink(TEA, env.classId, NOW);
    expect(got).toMatchObject({ ok: true, value: { link: { uses: 1, lastUsedAt: NOW.toISOString() } } });
    const activity = await env.groups.listActivity(TEA, env.classId);
    expect(activity.map((a) => a.kind)).toContain("member_joined_link");
  });

  it("refuses unknown, expired, disabled, used-up, archived, full and blocked clearly", async () => {
    const env = await setup();
    const { access, classId, client } = env;
    expect(await access.joinWithCode(STU, "ZZZZ-ZZZZ", IP, NOW)).toMatchObject({ ok: false, status: 404, error: "This join link is invalid or has expired." });
    expect(await access.joinWithCode(STU, "nonsense", IP, NOW)).toMatchObject({ ok: false, status: 404, error: "This join link is invalid or has expired." });

    const link = await linkFor(env, { expiry: "7d", maxUses: 1 });
    const later = new Date(NOW.getTime() + 8 * 86_400_000);
    expect(await access.joinWithCode(STU, link.code, IP, later)).toMatchObject({ ok: false, error: "This join link has expired." });

    expect(await access.joinWithCode(BLK, link.code, IP, NOW)).toMatchObject({ ok: false, status: 403 });

    expect(await access.joinWithCode(STU, link.code, IP, NOW)).toMatchObject({ ok: true });
    expect(await access.joinWithCode(STV, link.code, IP, NOW)).toMatchObject({ ok: false, error: "This join link has reached its limit." });
    expect(await memberRow(client, classId, STV)).toBeUndefined();

    await access.updateLink(TEA, classId, { maxUses: 0, enabled: false }, NOW);
    expect(await access.joinWithCode(STV, link.code, IP, NOW)).toMatchObject({ ok: false, error: "This join link is turned off." });
    await access.updateLink(TEA, classId, { enabled: true }, NOW);

    await env.classes.archiveClass(TEA, classId);
    expect(await access.joinWithCode(STV, link.code, IP, NOW)).toMatchObject({ ok: false, error: "This class is no longer active." });
    // a member of an archived class still just goes to it
    expect(await access.joinWithCode(STU, link.code, IP, NOW)).toMatchObject({ ok: true, value: { already: true } });
    await env.classes.unarchiveClass(TEA, classId);

    for (let i = 0; i < MAX_GROUP_SIZE - 2; i++) {
      await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [classId, `filler${i}@x.com`, NOW.toISOString()] });
    }
    expect(await access.joinWithCode(STV, link.code, IP, NOW)).toMatchObject({ ok: false, error: `This class is full (${MAX_GROUP_SIZE} people).` });
    expect(await memberRow(client, classId, STV)).toBeUndefined();
    // a refused join does not burn a use
    expect(await access.getLink(TEA, classId, NOW)).toMatchObject({ value: { link: { uses: 1 } } });
  });

  it("restricted: only people on the class access list", async () => {
    const env = await setup();
    const link = await linkFor(env, { restricted: true });
    expect(await env.access.joinWithCode(STU, link.code, IP, NOW)).toMatchObject({ ok: false, status: 403 });
    // listing a person who has an account adds them at once (no link needed); a pending entry is what "listed" means
    await env.client.execute({ sql: "INSERT INTO group_invites (group_id, email, invited_by, created_at) VALUES (?, ?, ?, ?)", args: [env.classId, STU, TEA, NOW.toISOString()] });
    expect(await env.access.joinWithCode(STU, link.code, IP, NOW)).toMatchObject({ ok: true, value: { already: false } });
    expect((await env.client.execute({ sql: "SELECT 1 FROM group_invites WHERE email = ?", args: [STU] })).rows).toHaveLength(0);
  });

  it("rate limits: per user, and unknown codes per IP", async () => {
    const env = await setup();
    const link = await linkFor(env);
    for (let i = 0; i < JOIN_RATE_PER_HOUR; i++) await env.access.joinWithCode(STU, "ZZZZZZZZ", "", NOW);
    expect(await env.access.joinWithCode(STU, link.code, "", NOW)).toMatchObject({ ok: false, status: 429 });
    // the next hour starts clean
    expect(await env.access.joinWithCode(STU, link.code, "", new Date(NOW.getTime() + 3_700_000))).toMatchObject({ ok: true });

    const ip = "198.51.100.9";
    for (let i = 0; i < JOIN_RATE_PER_HOUR; i++) await env.access.lookupJoin("ABCDEFGH", null, ip, NOW);
    expect(await env.access.lookupJoin(link.code, null, ip, NOW)).toMatchObject({ ok: false, status: 429 });
    // valid lookups do not count: a classroom on one Wi-Fi is fine
    for (let i = 0; i < JOIN_RATE_PER_HOUR * 3; i++) expect((await env.access.lookupJoin(link.code, null, "192.0.2.1", NOW)).ok).toBe(true);
  });
});

describe("sign-in flow with a class pass", () => {
  const PASSWORD = "a-strong-enough-password";

  async function register(env: Awaited<ReturnType<typeof setup>>, email: string, cookieCode: string | undefined, signupsOpen = false) {
    const store = new SqlAuthStore(env.client);
    return processAuth(
      store,
      { stage: "register", email, password: PASSWORD, confirm: PASSWORD },
      { signupsOpen, registerPass: env.access.registerPass(cookieCode, NOW) },
    );
  }

  it("without a pass, a stranger still cannot register (nothing changed)", async () => {
    const env = await setup();
    const result = await register(env, "new@x.com", undefined);
    expect(result).toMatchObject({ kind: "view", view: { error: "This email is not on the access list yet." } });
  });

  it("sign-ups closed: a valid join code is a pass to register, then one tap joins", async () => {
    const env = await setup();
    const link = await linkFor(env);
    const email = "new@x.com";
    const emailStage = await processAuth(new SqlAuthStore(env.client), { stage: "email", email, password: "" }, { signupsOpen: false, registerPass: env.access.registerPass(link.code, NOW) });
    expect(emailStage).toMatchObject({ kind: "view", view: { step: "register" } });
    const result = await register(env, email, link.code);
    expect(result.kind).toBe("authenticated");
    expect(await env.access.joinWithCode(email, link.code, IP, NOW)).toMatchObject({ ok: true, value: { classId: env.classId } });
    // they can sign in later (the pass put them on the access list)
    const again = await processAuth(new SqlAuthStore(env.client), { stage: "login", email, password: PASSWORD }, { signupsOpen: false });
    expect(again.kind).toBe("authenticated");
  });

  it("the pass needs a code that still works", async () => {
    const env = await setup();
    const link = await linkFor(env, { expiry: "7d" });
    await env.access.disableLink(TEA, env.classId, NOW);
    expect((await register(env, "a@x.com", link.code)).kind).toBe("view");
    await env.access.updateLink(TEA, env.classId, { enabled: true, restricted: true }, NOW);
    expect((await register(env, "b@x.com", link.code)).kind).toBe("view"); // restricted and not listed
    await env.access.updateLink(TEA, env.classId, { restricted: false }, NOW);
    const expired = await processAuth(
      new SqlAuthStore(env.client),
      { stage: "register", email: "c@x.com", password: PASSWORD, confirm: PASSWORD },
      { signupsOpen: false, registerPass: env.access.registerPass(link.code, new Date(NOW.getTime() + 9 * 86_400_000)) },
    );
    expect(expired.kind).toBe("view");
    expect((await register(env, "d@x.com", "ZZZZZZZZ")).kind).toBe("view");
    expect((await env.client.execute("SELECT 1 FROM users WHERE email IN ('a@x.com','b@x.com','c@x.com','d@x.com')")).rows).toHaveLength(0);
  });

  it("the pass never opens an existing account that is off the access list", async () => {
    const env = await setup();
    const link = await linkFor(env);
    const result = await processAuth(new SqlAuthStore(env.client), { stage: "login", email: STU, password: "x" }, { registerPass: env.access.registerPass(link.code, NOW) });
    expect(result).toMatchObject({ kind: "view", view: { error: "This email is not on the access list yet." } });
  });

  it("a pending enrolment may register with sign-ups closed and is joined on first sign-in", async () => {
    const env = await setup();
    const added = await env.access.accessAdd(TEA, env.classId, ["pend@x.com"]);
    expect(added).toMatchObject({ ok: true, value: { pending: ["pend@x.com"] } });
    const result = await register(env, "pend@x.com", undefined);
    expect(result.kind).toBe("authenticated");
    expect(await env.groups.acceptPendingInvites("pend@x.com")).toBe(1);
    expect((await memberRow(env.client, env.classId, "pend@x.com"))?.role).toBe("member");
    // not for an archived class
    const other = await env.access.accessAdd(TEA, env.otherId, ["late@x.com"]);
    expect(other.ok).toBe(true);
    await env.classes.archiveClass(TEA, env.otherId);
    expect((await register(env, "late@x.com", undefined)).kind).toBe("view");
  });
});

describe("access list", () => {
  it("adds registered people at once and unknown emails as pending, with a status per email", async () => {
    const env = await setup();
    const added = await env.access.accessAdd(TEA, env.classId, [STU, " NEW@x.com ", "nope", BLK, STU, "Stu@X.com"]);
    if (!added.ok) throw new Error(added.error);
    expect(added.value).toMatchObject({ added: [STU], pending: ["new@x.com"], invalid: ["nope"], blocked: [BLK] });
    const again = await env.access.accessAdd(TEA, env.classId, [STU]);
    expect(again).toMatchObject({ ok: true, value: { already: [STU] } });
    // a blocked account that is already a member shows as blocked
    await env.client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [env.classId, BLK, NOW.toISOString()] });
    const list = await env.access.accessList(TEA, env.classId);
    if (!list.ok) throw new Error(list.error);
    const status = Object.fromEntries(list.value.entries.map((e) => [e.email, e.status]));
    expect(status).toEqual({ [STU]: "joined", "new@x.com": "pending", [BLK]: "blocked" });
    expect(list.value.entries.some((e) => e.email === TEA)).toBe(false);
    // the pending person is on the access list so they can register
    expect((await env.client.execute("SELECT added_by FROM allowed_emails WHERE email = 'new@x.com'")).rows[0]?.added_by).toBe(TEA);
  });

  it("limits and validation", async () => {
    const env = await setup();
    expect(await env.access.accessAdd(TEA, env.classId, [])).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.accessAdd(TEA, env.classId, Array.from({ length: 51 }, (_, i) => `p${i}@x.com`))).toMatchObject({ ok: false, status: 400 });
    await env.classes.archiveClass(TEA, env.classId);
    expect(await env.access.accessAdd(TEA, env.classId, ["x@x.com"])).toMatchObject({ ok: false, status: 400 });
  });

  it("removing a pending entry releases its access-list entry, but never one an admin made", async () => {
    const env = await setup();
    await env.client.execute({ sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES ('admin@x.com', ?, 'admin')", args: [NOW.toISOString()] });
    await env.access.accessAdd(TEA, env.classId, ["gone@x.com", "admin@x.com"]);
    expect(await env.access.accessRemove(TEA, env.classId, "GONE@x.com")).toMatchObject({ ok: true });
    expect(await env.access.accessRemove(TEA, env.classId, "admin@x.com")).toMatchObject({ ok: true });
    const left = (await env.client.execute("SELECT email FROM allowed_emails")).rows.map((r) => String(r.email));
    expect(left).toEqual(["admin@x.com"]);
    expect((await env.client.execute("SELECT 1 FROM group_invites")).rows).toHaveLength(0);
    expect(await env.access.accessRemove(TEA, env.classId, "gone@x.com")).toMatchObject({ ok: false, status: 404 });
  });

  it("keeps the entry while another class still has them pending", async () => {
    const env = await setup();
    await env.access.accessAdd(TEA, env.classId, ["two@x.com"]);
    await env.access.accessAdd(TEA, env.otherId, ["two@x.com"]);
    await env.access.accessRemove(TEA, env.classId, "two@x.com");
    expect((await env.client.execute("SELECT 1 FROM allowed_emails WHERE email = 'two@x.com'")).rows).toHaveLength(1);
    await env.access.accessRemove(TEA, env.otherId, "two@x.com");
    expect((await env.client.execute("SELECT 1 FROM allowed_emails WHERE email = 'two@x.com'")).rows).toHaveLength(0);
  });

  it("removing a joined student is the normal removal", async () => {
    const env = await setup();
    await env.access.accessAdd(TEA, env.classId, [STU]);
    expect(await env.access.accessRemove(TEA, env.classId, STU)).toMatchObject({ ok: true });
    expect(await memberRow(env.client, env.classId, STU)).toBeUndefined();
  });
});

describe("student leaves", () => {
  it("leaves a class (activity logged); teachers and non-members cannot", async () => {
    const env = await setup();
    await env.classes.addStudents(TEA, env.classId, [STU]);
    expect(await env.access.leaveClass(TEA, env.classId)).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.leaveClass(STV, env.classId)).toMatchObject({ ok: false, status: 404 });
    expect(await env.access.leaveClass(STU, 42)).toMatchObject({ ok: false });
    expect(await env.access.leaveClass(STU, env.classId)).toMatchObject({ ok: true });
    expect(await memberRow(env.client, env.classId, STU)).toBeUndefined();
    expect((await env.groups.listActivity(TEA, env.classId)).map((a) => a.kind)).toContain("member_left");
    // an ordinary group is not a class
    const g = await env.groups.createGroup(STV, { name: "Amigos" });
    if (!g.ok) throw new Error("g");
    expect(await env.access.leaveClass(STV, g.value.id)).toMatchObject({ ok: false, status: 404 });
  });
});

describe("move a student", () => {
  it("moves between the teacher's classes and keeps the private markers", async () => {
    const env = await setup();
    await env.classes.addStudents(TEA, env.classId, [STU]);
    await env.classes.setStudentMarkers(TEA, STU, { level: "B1", tags: ["x"], note: "n" });
    expect(await env.access.moveStudent(TEA, STU, env.classId, env.otherId)).toMatchObject({ ok: true });
    expect(await memberRow(env.client, env.classId, STU)).toBeUndefined();
    expect((await memberRow(env.client, env.otherId, STU))?.role).toBe("member");
    const markers = await env.classes.getStudentMarkers(TEA, [STU]);
    expect(markers).toMatchObject({ ok: true, value: { [STU]: { level: "B1", tags: ["x"], note: "n" } } });
    expect((await env.groups.listActivity(TEA, env.otherId)).map((a) => a.kind)).toContain("member_moved_in");
  });

  it("refuses same class, non-member, already there, archived target, full target and a class that is not theirs", async () => {
    const env = await setup();
    await env.classes.addStudents(TEA, env.classId, [STU, STV]);
    await env.classes.addStudents(TEA, env.otherId, [STV]);
    expect(await env.access.moveStudent(TEA, STU, env.classId, env.classId)).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.moveStudent(TEA, "nobody@x.com", env.classId, env.otherId)).toMatchObject({ ok: false, status: 404 });
    expect(await env.access.moveStudent(TEA, STV, env.classId, env.otherId)).toMatchObject({ ok: false, status: 400 });
    const foreign = await new ClassRepo(env.client, env.groups).createClass(TEB, input);
    if (!foreign.ok) throw new Error("c");
    expect(await env.access.moveStudent(TEA, STU, env.classId, foreign.value.id)).toMatchObject({ ok: false, status: 404 });
    expect(await env.access.moveStudent(TEB, STU, env.classId, foreign.value.id)).toMatchObject({ ok: false, status: 404 });
    for (let i = 0; i < MAX_GROUP_SIZE - 2; i++) {
      await env.client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [env.otherId, `f${i}@x.com`, NOW.toISOString()] });
    }
    expect(await env.access.moveStudent(TEA, STU, env.classId, env.otherId)).toMatchObject({ ok: false, status: 400 });
    expect((await memberRow(env.client, env.classId, STU))?.role).toBe("member");
    await env.classes.archiveClass(TEA, env.otherId);
    expect(await env.access.moveStudent(TEA, STU, env.classId, env.otherId)).toMatchObject({ ok: false, status: 400 });
  });
});

describe("assign one deck to several classes", () => {
  async function deckFor(env: Awaited<ReturnType<typeof setup>>) {
    return env.decks.createDeck(TEA, { name: "Verbos", mode: "esfr", articleMode: "off" });
  }

  it("shares and highlights it in each class with the same due date and note", async () => {
    const env = await setup();
    const deck = await deckFor(env);
    const done = await env.access.assignDeck(TEA, deck.id, [env.classId, env.otherId, env.classId], "2027-01-15", " repasad ");
    expect(done).toMatchObject({ ok: true, value: { classIds: [env.classId, env.otherId] } });
    for (const id of [env.classId, env.otherId]) {
      const shared = (await env.groups.listGroupDecks(TEA, id))[0]!;
      expect(shared).toMatchObject({ deckId: deck.id, featured: true, dueAt: "2027-01-15", featuredNote: "repasad", permission: "view" });
    }
  });

  it("keeps an existing 'edit' share and refuses everything when one class is not theirs", async () => {
    const env = await setup();
    const deck = await deckFor(env);
    await env.groups.shareDeck(TEA, deck.id, env.classId, "edit");
    await env.access.assignDeck(TEA, deck.id, [env.classId]);
    expect((await env.groups.listGroupDecks(TEA, env.classId))[0]).toMatchObject({ permission: "edit", featured: true });

    const foreign = await new ClassRepo(env.client, env.groups).createClass(TEB, input);
    if (!foreign.ok) throw new Error("c");
    expect(await env.access.assignDeck(TEA, deck.id, [env.otherId, foreign.value.id])).toMatchObject({ ok: false, status: 404 });
    expect(await env.groups.listGroupDecks(TEA, env.otherId)).toHaveLength(0);
  });

  it("validates input and ownership", async () => {
    const env = await setup();
    const deck = await deckFor(env);
    expect(await env.access.assignDeck(TEA, deck.id, [])).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.assignDeck(TEA, deck.id, Array.from({ length: 21 }, (_, i) => `c${i}`))).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.assignDeck(TEA, deck.id, [env.classId], "2027-02-30")).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.assignDeck(TEA, deck.id, [env.classId], "", "n".repeat(201))).toMatchObject({ ok: false, status: 400 });
    expect(await env.access.assignDeck(TEA, "missing", [env.classId])).toMatchObject({ ok: false, status: 403 });
    expect(await env.groups.listGroupDecks(TEA, env.classId)).toHaveLength(0);
  });
});

describe("classes versus groups for the student", () => {
  it("listGroups can be limited by kind; the default is unchanged", async () => {
    const env = await setup();
    await env.classes.addStudents(TEA, env.classId, [STU]);
    const g = await env.groups.createGroup(STU, { name: "Amigos" });
    if (!g.ok) throw new Error("g");
    expect((await env.groups.listGroups(STU)).map((x) => x.kind).sort()).toEqual(["class", "group"]);
    expect((await env.groups.listGroups(STU, { kind: "group" })).map((x) => x.id)).toEqual([g.value.id]);
    expect((await env.groups.listGroups(STU, { kind: "class" })).map((x) => x.id)).toEqual([env.classId]);
  });

  it("listMyClassesAsStudent: teacher name, next due deck, weekly progress; no archived or taught classes", async () => {
    const env = await setup();
    await env.classes.addStudents(TEA, env.classId, [STU]);
    await env.classes.addStudents(TEA, env.otherId, [STU]);
    const soon = await env.decks.createDeck(TEA, { name: "Pronto", mode: "esfr", articleMode: "off" });
    const later = await env.decks.createDeck(TEA, { name: "Después", mode: "esfr", articleMode: "off" });
    await env.access.assignDeck(TEA, later.id, [env.classId], "2027-03-01");
    await env.access.assignDeck(TEA, soon.id, [env.classId], "2026-12-24");
    await env.client.execute({
      sql: `INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, counted) VALUES ('r1','c',?,?,3,?,1), ('r2','c',?,?,3,?,1), ('r3','c',?,?,3,?,0)`,
      args: [STU, soon.id, "2026-12-19T09:00:00.000Z", STU, soon.id, "2026-11-01T09:00:00.000Z", STU, soon.id, "2026-12-19T10:00:00.000Z"],
    });
    await env.classes.archiveClass(TEA, env.otherId);
    const mine = await listMyClassesAsStudent(STU, env.client, NOW);
    expect(mine).toHaveLength(1);
    expect(mine[0]).toEqual({
      id: env.classId,
      name: "Francés A1",
      lang: "fr",
      emoji: "img:books",
      color: "",
      level: "A1",
      schedule: "Lun 9:00",
      term: "2026–27",
      teacherName: "Tea Teacher",
      memberCount: 1,
      nextDue: { deckId: soon.id, deckName: "Pronto", dueAt: "2026-12-24" },
      weekXp: 1,
      weeklyGoal: 20,
    });
    expect(await listMyClassesAsStudent(TEA, env.client, NOW)).toEqual([]);
  });
});
