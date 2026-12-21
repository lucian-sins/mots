import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { listUsers } from "../src/lib/admin";
import { ClassRepo } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { GroupRepo } from "../src/lib/groups";
import { NAME_ERRORS, ProfileRepo, fullNameOf, needsRealName, realNameProblem } from "../src/lib/profiles";
import { TeacherRepo } from "../src/lib/teacher";

const TEA = "tea@x.com";
const STU = "stu@x.com";
const STV = "stv@x.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

describe("realNameProblem", () => {
  it("accepts accents, spaces, hyphens and apostrophes and normalises", () => {
    expect(realNameProblem("  María   José ")).toEqual({ ok: true, name: "María José" });
    expect(realNameProblem("O'Brien")).toEqual({ ok: true, name: "O'Brien" });
    expect(realNameProblem("Jean-Luc")).toEqual({ ok: true, name: "Jean-Luc" });
    expect(realNameProblem("Cafe\u0301")).toEqual({ ok: true, name: "Café" });
    expect(realNameProblem("x".repeat(40))).toMatchObject({ ok: true });
  });

  it("rejects empty, too long, digits, symbols and control characters", () => {
    expect(realNameProblem("")).toEqual({ ok: false, error: NAME_ERRORS.length });
    expect(realNameProblem("   ")).toEqual({ ok: false, error: NAME_ERRORS.length });
    expect(realNameProblem("x".repeat(41))).toEqual({ ok: false, error: NAME_ERRORS.length });
    expect(realNameProblem("Ana3")).toEqual({ ok: false, error: NAME_ERRORS.chars });
    expect(realNameProblem("<b>")).toEqual({ ok: false, error: NAME_ERRORS.chars });
    expect(realNameProblem("-Ana")).toEqual({ ok: false, error: NAME_ERRORS.chars });
    expect(realNameProblem("Ana\nRuiz")).toEqual({ ok: false, error: NAME_ERRORS.chars });
    expect(realNameProblem("Ana\tRuiz")).toEqual({ ok: false, error: NAME_ERRORS.chars });
    expect(realNameProblem("Ana\u0000")).toEqual({ ok: false, error: NAME_ERRORS.chars });
  });

  it("builds the full name and the needsRealName helper", () => {
    expect(fullNameOf("Ana", "Ruiz")).toBe("Ana Ruiz");
    expect(fullNameOf("", "")).toBe("");
    expect(needsRealName({ firstName: "Ana", lastName: "Ruiz" })).toBe(false);
    expect(needsRealName({ firstName: "Ana", lastName: "" })).toBe(true);
    expect(needsRealName({ firstName: "", lastName: "" })).toBe(true);
    expect(needsRealName(null)).toBe(true);
  });
});

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const rows: [string, number, string, string, string, string][] = [
    [TEA, 1, "Profe", "Tea", "Teacher", "member"],
    [STU, 0, "Estu", "Ana", "Ruiz", "member"],
    [STV, 0, "Vera", "Vera", "Gómez", "member"],
    ["nn@x.com", 0, "Nono", "", "", "member"],
    ["ada@x.com", 0, "Ada", "Ada", "Admin", "admin"],
  ];
  for (const [email, teacher, display, first, last, role] of rows) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at, teacher, display_name, first_name, last_name) VALUES (?, 'x', ?, ?, ?, ?, ?, ?)",
      args: [email, role, NOW.toISOString(), teacher, display, first, last],
    });
  }
  const groups = new GroupRepo(client);
  const classes = new ClassRepo(client, groups);
  const teacher = new TeacherRepo(client, groups);
  const created = await classes.createClass(TEA, { name: "A1", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 0 });
  if (!created.ok) throw new Error(created.error);
  await classes.addStudents(TEA, created.value.id, [STU, STV, "nn@x.com"]);
  return { client, groups, classes, teacher, classId: created.value.id, profiles: new ProfileRepo(client) };
}

describe("profile save and completion", () => {
  it("saves and reloads the names, validating each", async () => {
    const { profiles } = await setup();
    expect(await profiles.update("nn@x.com", { firstName: "  Noa ", lastName: "Peña" })).toBeNull();
    expect(await profiles.get("nn@x.com")).toMatchObject({ firstName: "Noa", lastName: "Peña" });
    expect(await profiles.update("nn@x.com", { firstName: "" })).toBeNull(); // blank = not provided
    expect(await profiles.update("nn@x.com", { lastName: "x".repeat(41) })).toBe(NAME_ERRORS.length);
    expect(await profiles.update("nn@x.com", { lastName: "R2D2" })).toBe(NAME_ERRORS.chars);
    expect(await profiles.get("nn@x.com")).toMatchObject({ firstName: "Noa", lastName: "Peña" });
    // patch without names leaves them
    expect(await profiles.update("nn@x.com", { level: "B1" })).toBeNull();
    expect(await profiles.get("nn@x.com")).toMatchObject({ firstName: "Noa", lastName: "Peña", level: "B1" });
  });

  it("requires a real name to complete the profile step (a stored name is enough)", async () => {
    const { profiles } = await setup();
    // nn@x.com has no names yet
    expect(await profiles.completeProfileStep("nn@x.com", { nickname: "Nono", avatar: "", skip: false })).toBe(NAME_ERRORS.required);
    expect(await profiles.completeProfileStep("nn@x.com", { firstName: "Noa", nickname: "Nono", avatar: "", skip: false })).toBe(NAME_ERRORS.required);
    expect(await profiles.completeProfileStep("nn@x.com", { firstName: "Noa", lastName: "R2", nickname: "Nono", avatar: "", skip: false })).toBe(NAME_ERRORS.chars);
    expect(await profiles.needsProfileStep("nn@x.com")).toBe(true);
    expect(await profiles.completeProfileStep("nn@x.com", { firstName: "Noa", lastName: "Peña", nickname: "Nono", avatar: "", skip: false })).toBeNull();
    expect(await profiles.get("nn@x.com")).toMatchObject({ firstName: "Noa", lastName: "Peña" });
    expect(await profiles.needsProfileStep("nn@x.com")).toBe(false);
    // a user who already has names can complete without sending them (and skip works)
    expect(await profiles.completeProfileStep(STU, { nickname: "", avatar: "", skip: true })).toBeNull();
  });

  it("blank names never block a profile save, and onboarding says 'required' for blank names", async () => {
    const { profiles } = await setup();
    expect(await profiles.update("nn@x.com", { firstName: "", lastName: "  ", level: "A2" })).toBeNull();
    expect(await profiles.get("nn@x.com")).toMatchObject({ level: "A2" });
    // a blank box does not erase a stored name either
    expect(await profiles.update(STU, { firstName: "", lastName: "", level: "B2" })).toBeNull();
    expect(await profiles.get(STU)).toMatchObject({ level: "B2" });
    expect((await profiles.get(STU)).firstName).not.toBe("");
    // invalid (non-blank) names are still refused
    expect(await profiles.update("nn@x.com", { firstName: "R2" })).toBe(NAME_ERRORS.chars);
    // onboarding: skip with blank names -> the clear "required" message; with names -> skips optional parts
    expect(await profiles.completeProfileStep("nn@x.com", { firstName: "", lastName: "", nickname: "", avatar: "", skip: true })).toBe(NAME_ERRORS.required);
    expect(await profiles.completeProfileStep("nn@x.com", { firstName: "Noa", lastName: "Peña", nickname: "", avatar: "", skip: true })).toBeNull();
    expect(await profiles.needsProfileStep("nn@x.com")).toBe(false);
  });

  it("keeps the names out of getMany", async () => {
    const { profiles } = await setup();
    const many = await profiles.getMany([STU]);
    expect(many.get(STU)).toMatchObject({ displayName: "Estu", firstName: "", lastName: "" });
  });
});

describe("who sees the full name", () => {
  it("members: empty for a plain member, filled for a teacher with powers", async () => {
    const { groups, classId } = await setup();
    const asStudent = await groups.listMembers(STV, classId);
    expect(asStudent.every((m) => m.fullName === "")).toBe(true);
    const asTeacher = await groups.listMembers(TEA, classId);
    expect(asTeacher.find((m) => m.userId === STU)?.fullName).toBe("Ana Ruiz");
    expect(asTeacher.find((m) => m.userId === "nn@x.com")?.fullName).toBe("");
  });

  it("a teacher flag without powers (plain member) does not unlock it", async () => {
    const { groups, classId, client } = await setup();
    await client.execute({ sql: "UPDATE users SET teacher = 1 WHERE email = ?", args: [STV] });
    expect((await groups.listMembers(STV, classId)).every((m) => m.fullName === "")).toBe(true);
    await groups.setRole(TEA, classId, STV, "moderator");
    expect((await groups.listMembers(STV, classId)).find((m) => m.userId === STU)?.fullName).toBe("Ana Ruiz");
  });

  it("admin list, search, roster and class progress carry it", async () => {
    const { client, classes, teacher, classId } = await setup();
    const admins = await listUsers(client, {});
    expect(admins.find((u) => u.email === STU)?.fullName).toBe("Ana Ruiz");
    expect(admins.find((u) => u.email === "nn@x.com")?.fullName).toBe("");
    const roster = await classes.teacherRoster(TEA, {}, NOW);
    expect(roster.ok && roster.value.find((r) => r.email === STV)?.fullName).toBe("Vera Gómez");
    const progress = await teacher.classProgress(TEA, classId, NOW);
    expect(progress.ok && progress.value.members.find((m) => m.userId === TEA)?.fullName).toBe("Tea Teacher");
    expect(progress.ok && progress.value.members.find((m) => m.userId === STU)?.fullName).toBe("Ana Ruiz");
  });

  it("searchUsers matches first name, last name and the full name", async () => {
    const { classes } = await setup();
    const emails = async (q: string) => {
      const r = await classes.searchUsers(TEA, q);
      return r.ok ? r.value.map((u) => u.email) : r.error;
    };
    expect(await emails("Gómez")).toEqual([STV]);
    expect(await emails("gomez")).toEqual([STV]); // accent-insensitive (foldForSearch)
    expect(await emails("ruiz")).toEqual([STU]);
    expect(await emails("Ana Ru")).toEqual([STU]);
    const hit = await classes.searchUsers(TEA, "Ruiz");
    expect(hit.ok && hit.value[0]).toMatchObject({ email: STU, fullName: "Ana Ruiz" });
    expect(await emails("R_iz")).toEqual([]);
  });

  it("search is still teacher-only", async () => {
    const { classes } = await setup();
    expect(await classes.searchUsers(STU, "Ruiz")).toMatchObject({ ok: false, status: 403 });
  });
});
