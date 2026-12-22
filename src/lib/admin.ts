/**
 * Admin panel logic: who is the superuser, the writes the /api/admin/* routes perform, and the
 * reads for the pages. The pure rules live in roles.ts and email-list.ts (also used by the islands). Server only; every write leaves a row in `admin_log`.
 *
 * Roles:
 *   superuser  the account whose email equals env MOTS_SUPERUSER_EMAIL. Computed on every request
 *              (never stored), cannot be blocked or demoted from the UI. Everything an admin can do,
 *              plus making and unmaking admins.
 *   admin      users.role = 'admin': access list, users, settings. Cannot change roles.
 *   member     nothing here.
 *
 * Protected accounts: nobody acts on the superuser except the superuser on themself (sign out,
 * reset password), and only the superuser acts on another admin. Otherwise an admin could reset the
 * superuser's password and sign in as them, i.e. promote themself.
 */

import { randomInt } from "node:crypto";
import type { Client } from "@libsql/client";
import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "./api";
import { fullNameOf } from "./real-name";
import { MAX_ADMIN_ITEMS, parseEmailList } from "./email-list";
import { getAppSettings, getTtsUsage, saveSettings, validateSettingsPatch } from "./app-settings";
import { ensureSchema, getDb } from "./db";
import { canManage, canSetRole, userActionProblem, type Actor } from "./roles";
import type { Role } from "./schema";
import { isEmail, normalizeEmail } from "./validate";

export { canManage, canSetRole, userActionProblem } from "./roles";
export type { Actor, UserAction } from "./roles";
export { MAX_ADMIN_ITEMS, parseEmailList } from "./email-list";
export type { ParsedEmails } from "./email-list";

export const LOG_LIMIT = 200;

type Env = Record<string, string | undefined>;

// ---------------------------------------------------------------------------
// Roles and permissions
// ---------------------------------------------------------------------------

/** The configured superuser email (trimmed, lowercase), or "" when none is set. */
export function superuserEmail(env: Env = process.env): string {
  return normalizeEmail(env.MOTS_SUPERUSER_EMAIL ?? "");
}

export function isSuperuser(email: string, env: Env = process.env): boolean {
  const configured = superuserEmail(env);
  return configured !== "" && normalizeEmail(email) === configured;
}

export function actorFor(email: string, role: Role, env: Env = process.env): Actor {
  return { email, role, superuser: isSuperuser(email, env) };
}

/**
 * One POST route for /api/admin/*: signed in, an admin (the middleware checks too; this is the
 * second lock), a JSON body, then `run`. The request origin was already checked by the middleware.
 * `ctx` carries the admin's time zone (from the tz cookie, validated in the middleware) for ops that read local times.
 */
export function adminPost(
  run: (client: Client, actor: Actor, data: Record<string, unknown>, ctx: { timeZone: string }) => Promise<Outcome>,
): APIRoute {
  return async ({ request, locals }) => {
    const user = locals.user;
    if (!user) return errorResponse("Not signed in.", 401);
    const actor = actorFor(user.email, user.role);
    if (!canManage(actor)) return errorResponse("Forbidden.", 403);
    const { isJson, data } = await readBody(request);
    if (!isJson) return errorResponse("Unknown action.", 400);
    const outcome = await run(getDb(), actor, data, { timeZone: locals.timeZone });
    return outcome.ok ? json(outcome.result) : errorResponse(outcome.error, outcome.status);
  };
}

/** One GET route for /api/admin/*: same two locks as `adminPost`, no body. */
export function adminGet(run: (client: Client, actor: Actor) => Promise<Outcome>): APIRoute {
  return async ({ locals }) => {
    const user = locals.user;
    if (!user) return errorResponse("Not signed in.", 401);
    const actor = actorFor(user.email, user.role);
    if (!canManage(actor)) return errorResponse("Forbidden.", 403);
    const outcome = await run(getDb(), actor);
    return outcome.ok ? json(outcome.result) : errorResponse(outcome.error, outcome.status);
  };
}

// ---------------------------------------------------------------------------
// The audit log
// ---------------------------------------------------------------------------

export interface LogRow {
  id: number;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
}

export async function logAdmin(client: Client, actor: string, action: string, target = "", detail = ""): Promise<void> {
  await client.execute({
    sql: "INSERT INTO admin_log (at, actor, action, target, detail) VALUES (?, ?, ?, ?, ?)",
    args: [new Date().toISOString(), actor, action, target.slice(0, 254), detail.slice(0, 1000)],
  });
}

export async function recentLog(client: Client = getDb(), limit = LOG_LIMIT): Promise<LogRow[]> {
  await ensureSchema(client);
  const result = await client.execute({
    sql: "SELECT id, at, actor, action, target, detail FROM admin_log ORDER BY id DESC LIMIT ?",
    args: [limit],
  });
  return result.rows.map((row) => ({
    id: Number(row.id),
    at: String(row.at),
    actor: String(row.actor),
    action: String(row.action),
    target: String(row.target),
    detail: String(row.detail),
  }));
}

// ---------------------------------------------------------------------------
// Reads for the pages
// ---------------------------------------------------------------------------

export interface AllowRow {
  email: string;
  createdAt: string;
  addedBy: string;
  /** An account already exists for this email. */
  registered: boolean;
}

export async function listAllowlist(client: Client = getDb()): Promise<AllowRow[]> {
  await ensureSchema(client);
  const result = await client.execute(
    `SELECT a.email, a.created_at, a.added_by, EXISTS (SELECT 1 FROM users u WHERE u.email = a.email) AS registered
     FROM allowed_emails a ORDER BY a.created_at DESC, a.email LIMIT 2000`,
  );
  return result.rows.map((row) => ({
    email: String(row.email),
    createdAt: String(row.created_at),
    addedBy: String(row.added_by),
    registered: Number(row.registered) === 1,
  }));
}

export interface AdminUser {
  email: string;
  displayName: string;
  avatar: string;
  role: Role;
  superuser: boolean;
  blocked: boolean;
  createdAt: string;
  /** Latest sign-in or review, "" if none. */
  lastActive: string;
  decks: number;
  /** Global teacher flag (teacher powers apply only in groups they own or moderate). */
  teacher: boolean;
  /** Real name (first + last), "" when not set. Admins only. */
  fullName: string;
}

export async function listUsers(client: Client = getDb(), env: Env = process.env): Promise<AdminUser[]> {
  await ensureSchema(client);
  const result = await client.execute(
    `SELECT u.email, u.display_name, u.avatar, u.role, u.created_at, u.blocked_at, u.teacher, u.first_name, u.last_name,
            (SELECT COUNT(*) FROM decks d WHERE d.user_id = u.email) AS decks,
            (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.email) AS last_login,
            (SELECT MAX(r.reviewed_at) FROM review_logs r WHERE r.user_id = u.email) AS last_review
     FROM users u ORDER BY u.created_at DESC LIMIT 2000`,
  );
  return result.rows.map((row) => {
    const email = String(row.email);
    const times = [row.last_login, row.last_review].map((v) => (v == null ? "" : String(v))).sort();
    return {
      email,
      displayName: String(row.display_name ?? ""),
      avatar: String(row.avatar ?? ""),
      role: row.role === "admin" ? "admin" : "member",
      superuser: isSuperuser(email, env),
      blocked: row.blocked_at != null && String(row.blocked_at) !== "",
      createdAt: String(row.created_at),
      lastActive: times[1] ?? "",
      decks: Number(row.decks),
      teacher: Number(row.teacher) === 1,
      fullName: fullNameOf(row.first_name, row.last_name),
    };
  });
}

// ---------------------------------------------------------------------------
// Writes (called by the API routes)
// ---------------------------------------------------------------------------

export type Outcome = { ok: true; result: Record<string, unknown> } | { ok: false; error: string; status: number };

const fail = (error: string, status: number): Outcome => ({ ok: false, error, status });
const ok = (result: Record<string, unknown>): Outcome => ({ ok: true, result });

const TOO_MANY = `Too many items at once (max ${MAX_ADMIN_ITEMS}).`;

function emailList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") return null;
    const email = normalizeEmail(item);
    if (isEmail(email) && !out.includes(email)) out.push(email);
  }
  return out;
}

const listDetail = (emails: string[]) => emails.join(", ");

/** POST /api/admin/allowlist  { op: "add" | "remove" | "restore", emails | items } */
export async function runAllowlist(client: Client, actor: Actor, data: Record<string, unknown>, env: Env = process.env): Promise<Outcome> {
  if (!canManage(actor)) return fail("Forbidden.", 403);
  await ensureSchema(client);
  const op = data.op;

  if (op === "add") {
    // Raw text is parsed here too, so a direct POST gets the same rules as the paste box.
    const text = Array.isArray(data.emails) ? data.emails.filter((v) => typeof v === "string").join("\n") : "";
    const parsed = parseEmailList(text);
    if (parsed.valid.length === 0) return fail("Nothing to add.", 400);
    if (parsed.valid.length + parsed.invalid.length > MAX_ADMIN_ITEMS) return fail(TOO_MANY, 400);
    const added: string[] = [];
    const existing: string[] = [];
    const now = new Date().toISOString();
    // One write for the whole list; each statement still reports on its own whether the address was new.
    const results = await client.batch(
      parsed.valid.map((email) => ({
        sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING",
        args: [email, now, actor.email],
      })),
      "write",
    );
    parsed.valid.forEach((email, i) => (Number(results[i]!.rowsAffected) > 0 ? added : existing).push(email));
    if (added.length) await logAdmin(client, actor.email, "allowlist.add", "", `${added.length}: ${listDetail(added)}`);
    return ok({ added, existing, invalid: parsed.invalid });
  }

  if (op === "remove") {
    const emails = emailList(data.emails);
    if (!emails || emails.length === 0) return fail("Nothing selected.", 400);
    if (emails.length > MAX_ADMIN_ITEMS) return fail(TOO_MANY, 400);
    const removed: AllowRow[] = [];
    const skipped: { email: string; reason: "protected" | "missing" }[] = [];
    // The superuser and the actor keep their own way in: removing it would lock them out.
    const removable = emails.filter((email) => !(isSuperuser(email, env) || email === actor.email));
    const found = new Map<string, Record<string, unknown>>();
    if (removable.length > 0) {
      const rows = await client.execute({
        sql: `SELECT a.email, a.created_at, a.added_by, EXISTS (SELECT 1 FROM users u WHERE u.email = a.email) AS registered
              FROM allowed_emails a WHERE a.email IN (${removable.map(() => "?").join(", ")})`,
        args: removable,
      });
      for (const row of rows.rows) found.set(String(row.email), row);
    }
    for (const email of emails) {
      if (isSuperuser(email, env) || email === actor.email) {
        skipped.push({ email, reason: "protected" });
        continue;
      }
      const row = found.get(email);
      if (!row) {
        skipped.push({ email, reason: "missing" });
        continue;
      }
      removed.push({
        email,
        createdAt: String(row.created_at),
        addedBy: String(row.added_by),
        registered: Number(row.registered) === 1,
      });
    }
    if (removed.length > 0) {
      await client.batch(
        removed.map((row) => ({ sql: "DELETE FROM allowed_emails WHERE email = ?", args: [row.email] })),
        "write",
      );
    }
    if (removed.length) {
      await logAdmin(client, actor.email, "allowlist.remove", "", `${removed.length}: ${listDetail(removed.map((r) => r.email))}`);
    }
    return ok({ removed, skipped });
  }

  if (op === "restore") {
    // Undo of a removal: the client sends back the rows `remove` returned.
    const items = Array.isArray(data.items) ? data.items : null;
    if (!items || items.length === 0) return fail("Nothing selected.", 400);
    if (items.length > MAX_ADMIN_ITEMS) return fail(TOO_MANY, 400);
    const restored: string[] = [];
    const inserts: { email: string; sql: string; args: string[] }[] = [];
    for (const item of items) {
      const row = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      const email = typeof row.email === "string" ? normalizeEmail(row.email) : "";
      if (!isEmail(email)) continue;
      const createdAt =
        typeof row.createdAt === "string" && !Number.isNaN(Date.parse(row.createdAt)) ? row.createdAt : new Date().toISOString();
      const addedBy = typeof row.addedBy === "string" && row.addedBy.length <= 254 ? row.addedBy : actor.email;
      inserts.push({
        email,
        sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING",
        args: [email, createdAt, addedBy],
      });
    }
    if (inserts.length > 0) {
      const results = await client.batch(
        inserts.map(({ sql, args }) => ({ sql, args })),
        "write",
      );
      inserts.forEach((insert, i) => {
        if (Number(results[i]!.rowsAffected) > 0) restored.push(insert.email);
      });
    }
    if (restored.length) {
      await logAdmin(client, actor.email, "allowlist.restore", "", `${restored.length}: ${listDetail(restored)}`);
    }
    return ok({ restored });
  }

  return fail("Unknown action.", 400);
}

const TEMP_ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 16 random characters without look-alikes (0/O, 1/l/I); longer than the 12-character policy. */
export function newTempPassword(): string {
  return Array.from({ length: 16 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join("");
}

/** POST /api/admin/users  { op: "block" | "unblock" | "sign-out" | "reset-password" | "set-role" | "set-teacher", email, role?, teacher? } */
export async function runUserAction(client: Client, actor: Actor, data: Record<string, unknown>, env: Env = process.env): Promise<Outcome> {
  if (!canManage(actor)) return fail("Forbidden.", 403);
  const op = data.op;
  if (op !== "block" && op !== "unblock" && op !== "sign-out" && op !== "reset-password" && op !== "set-role" && op !== "set-teacher") {
    return fail("Unknown action.", 400);
  }
  // Role changes are for the superuser only, checked before anything about the target is revealed.
  if (op === "set-role" && !canSetRole(actor)) return fail("Only the superuser can change roles.", 403);
  const email = typeof data.email === "string" ? normalizeEmail(data.email) : "";
  if (!isEmail(email)) return fail("User not found.", 404);
  await ensureSchema(client);
  const row = (await client.execute({ sql: "SELECT email, role FROM users WHERE email = ?", args: [email] })).rows[0];
  if (!row) return fail("User not found.", 404);
  const target = { email, role: (row.role === "admin" ? "admin" : "member") as Role, superuser: isSuperuser(email, env) };
  const problem = userActionProblem(actor, target, op);
  if (problem) return fail(problem === "forbidden" ? "Forbidden." : "You cannot do that to this account.", 403);

  const dropSessions = () => client.execute({ sql: "DELETE FROM sessions WHERE user_id = ?", args: [email] });

  if (op === "block") {
    await client.execute({ sql: "UPDATE users SET blocked_at = ? WHERE email = ?", args: [new Date().toISOString(), email] });
    await dropSessions();
    await logAdmin(client, actor.email, "user.block", email);
    return ok({ email, blocked: true });
  }
  if (op === "unblock") {
    await client.execute({ sql: "UPDATE users SET blocked_at = NULL WHERE email = ?", args: [email] });
    await logAdmin(client, actor.email, "user.unblock", email);
    return ok({ email, blocked: false });
  }
  if (op === "sign-out") {
    await dropSessions();
    await logAdmin(client, actor.email, "user.sign-out", email);
    return ok({ email });
  }
  if (op === "reset-password") {
    // Unlike scripts/admin.mjs (which deletes the account so the next login sets a password),
    // keep the account and hand the admin a temporary password, shown once. Old sessions end.
    const temporary = newTempPassword();
    // Imported here so the middleware (which imports this file) does not load the Argon2 binary.
    const { hashPassword } = await import("./password");
    await client.execute({
      sql: "UPDATE users SET password_hash = ? WHERE email = ?",
      args: [await hashPassword(temporary), email],
    });
    await dropSessions();
    // Failed-login counters are keyed `<email>:<window start>`; clear them so the new password works now.
    await client.execute({
      sql: "DELETE FROM login_attempts WHERE substr(key, 1, ?) = ?",
      args: [email.length + 1, `${email}:`],
    });
    await logAdmin(client, actor.email, "user.reset-password", email);
    return ok({ email, temporaryPassword: temporary });
  }
  if (op === "set-teacher") {
    // Turning it off leaves group roles alone: the person just loses the teacher tools.
    if (typeof data.teacher !== "boolean") return fail("Unknown action.", 400);
    await client.execute({ sql: "UPDATE users SET teacher = ? WHERE email = ?", args: [data.teacher ? 1 : 0, email] });
    await logAdmin(client, actor.email, "user.set-teacher", email, data.teacher ? "on" : "off");
    return ok({ email, teacher: data.teacher });
  }
  // set-role
  const role = data.role;
  if (role !== "admin" && role !== "member") return fail("Unknown action.", 400);
  await client.execute({ sql: "UPDATE users SET role = ? WHERE email = ?", args: [role, email] });
  await logAdmin(client, actor.email, "user.set-role", email, role);
  return ok({ email, role });
}

export interface AdminGroup {
  id: string;
  name: string;
  emoji: string;
  ownerEmail: string;
  memberCount: number;
}

export interface AdminTeacherGroups {
  email: string;
  displayName: string;
  /** Groups where this teacher is owner or moderator (where they have teacher powers). */
  groups: { id: string; name: string; role: "owner" | "moderator" }[];
}

/** Every group, and per teacher the groups where they have powers (for the admin page). */
export async function listAdminGroups(
  client: Client = getDb(),
): Promise<{ groups: AdminGroup[]; teachers: AdminTeacherGroups[] }> {
  await ensureSchema(client);
  // The three reads are independent: they go out together.
  const [groups, teachers, powers] = await Promise.all([
    client.execute(
      `SELECT g.id, g.name, g.emoji, g.owner_id,
              (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id) AS member_count
       FROM groups g ORDER BY g.name COLLATE NOCASE LIMIT 2000`,
    ),
    client.execute(`SELECT u.email, u.display_name FROM users u WHERE u.teacher = 1 ORDER BY u.email LIMIT 2000`),
    client.execute(
      `SELECT m.user_id, m.role, g.id, g.name
       FROM group_members m JOIN groups g ON g.id = m.group_id
       JOIN users u ON u.email = m.user_id AND u.teacher = 1
       WHERE m.role IN ('owner', 'moderator') ORDER BY g.name COLLATE NOCASE`,
    ),
  ]);
  // Group the powers by teacher once, instead of filtering all of them for every teacher.
  const powersOf = new Map<string, { id: string; name: string; role: "owner" | "moderator" }[]>();
  for (const p of powers.rows) {
    const list = powersOf.get(String(p.user_id)) ?? [];
    list.push({ id: String(p.id), name: String(p.name), role: p.role === "owner" ? "owner" : "moderator" });
    powersOf.set(String(p.user_id), list);
  }
  return {
    groups: groups.rows.map((row) => ({
      id: String(row.id),
      name: String(row.name),
      emoji: String(row.emoji ?? ""),
      ownerEmail: String(row.owner_id),
      memberCount: Number(row.member_count),
    })),
    teachers: teachers.rows.map((row) => ({
      email: String(row.email),
      displayName: String(row.display_name ?? ""),
      groups: powersOf.get(String(row.email)) ?? [],
    })),
  };
}

/**
 * POST /api/admin/groups  { op: "assign-group" | "unassign-group", email, groupId }
 * Assign: the teacher becomes a moderator (owner stays owner; a member is upgraded).
 * Unassign: moderator -> member; the owner is never touched.
 */
export async function runAdminGroups(client: Client, actor: Actor, data: Record<string, unknown>): Promise<Outcome> {
  if (!canManage(actor)) return fail("Forbidden.", 403);
  const op = data.op;
  if (op !== "assign-group" && op !== "unassign-group") return fail("Unknown action.", 400);
  const email = typeof data.email === "string" ? normalizeEmail(data.email) : "";
  const groupId = typeof data.groupId === "string" ? data.groupId : "";
  if (!isEmail(email)) return fail("User not found.", 404);
  await ensureSchema(client);
  const user = (await client.execute({ sql: "SELECT teacher FROM users WHERE email = ?", args: [email] })).rows[0];
  if (!user) return fail("User not found.", 404);
  if (Number(user.teacher) !== 1) return fail("That account is not a teacher.", 400);
  const group = (await client.execute({ sql: "SELECT 1 FROM groups WHERE id = ?", args: [groupId] })).rows[0];
  if (!group) return fail("Group not found.", 404);
  const member = (
    await client.execute({ sql: "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", args: [groupId, email] })
  ).rows[0];
  const current = member ? String(member.role) : "";

  if (op === "assign-group") {
    if (!member) {
      await client.execute({
        sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'moderator', ?)",
        args: [groupId, email, new Date().toISOString()],
      });
    } else if (current === "member") {
      await client.execute({
        sql: "UPDATE group_members SET role = 'moderator' WHERE group_id = ? AND user_id = ?",
        args: [groupId, email],
      });
    }
    await logAdmin(client, actor.email, "group.assign-teacher", email, groupId);
    return ok({ email, groupId, role: current === "owner" ? "owner" : "moderator" });
  }
  // unassign-group
  if (current === "moderator") {
    await client.execute({
      sql: "UPDATE group_members SET role = 'member' WHERE group_id = ? AND user_id = ?",
      args: [groupId, email],
    });
  }
  await logAdmin(client, actor.email, "group.unassign-teacher", email, groupId);
  return ok({ email, groupId, role: current === "owner" ? "owner" : current === "" ? "" : "member" });
}

/** POST /api/admin/settings  { signupsOpen?, announcement?, ttsEnabled?, ttsMonthlyChars? } */
export async function runSettings(client: Client, actor: Actor, data: Record<string, unknown>): Promise<Outcome> {
  if (!canManage(actor)) return fail("Forbidden.", 403);
  const patch = validateSettingsPatch(data);
  if (!patch) return fail("Invalid setting value.", 400);
  await saveSettings(client, patch, actor.email);
  await logAdmin(client, actor.email, "settings.update", "", JSON.stringify(patch));
  return ok({ settings: await getAppSettings(client), ttsUsed: await getTtsUsage(client) });
}
