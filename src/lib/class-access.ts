/**
 * How people get into a class, and what a teacher can do across classes.
 *
 *  - Join links: one code per class (`class_join_codes`), with on/off, expiry, max uses and a
 *    "restricted" mode. Joining only ever happens on a POST (`joinWithCode`); looking a code up
 *    (`lookupJoin`, for the public page) never changes anything.
 *  - Access list: emails a teacher lists for one class. Registered people are added at once;
 *    the others become pending enrolments (`group_invites` + an `allowed_emails` entry, exactly like
 *    a group invitation) and join when they sign in or register, even while sign-ups are closed.
 *  - Teacher extras: one deck to several classes, moving a student between classes.
 *  - A student leaving a class.
 *
 * Every teacher operation re-checks teacher powers on every class it touches (users.teacher = 1 AND
 * owner/moderator there): 403 for a non-teacher or a class without powers, 404 when the class is not theirs.
 */

import type { Client } from "@libsql/client";
import { APP_URL } from "./config";
import { bumpCounter } from "./cache";
import { ClassRepo } from "./classes";
import { ensureSchema, getDb } from "./db";
import { type GroupResult, GroupRepo, MAX_GROUP_SIZE, OTHER_LANGUAGE, type SharePermission, cappedMemberInsert, sameLanguage } from "./groups";
import { generateJoinCode, formatJoinCode, parseJoinCode } from "./join-code";
import { type LearntLang, isLearntLang } from "./lang";
import { learnWithGroup } from "./learning";
import { MAX_FEATURED_NOTE, TeacherRepo, isValidDueDate } from "./teacher";
import { isEmail, normalizeEmail } from "./validate";

export const JOIN_EXPIRIES = { "7d": 7, "30d": 30, never: 0 } as const;
export type JoinExpiry = keyof typeof JOIN_EXPIRIES;
export const MAX_JOIN_USES = 1000;
export const MAX_ASSIGN_CLASSES = 20;
/** Join attempts per user, and failed code lookups per IP, per hour. */
export const JOIN_RATE_PER_HOUR = 20;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type JoinLinkStatus = "active" | "disabled" | "expired" | "used-up";

export interface JoinLink {
  /** Canonical code (8 characters, no dash). */
  code: string;
  /** XXXX-XXXX. */
  display: string;
  /** Full link to share. */
  url: string;
  enabled: boolean;
  /** 7, 30 or 0 (never): the choice, re-applied when the code is regenerated. */
  expiryDays: number;
  /** ISO time the link stops working, "" = never. */
  expiresAt: string;
  /** 0 = unlimited. */
  maxUses: number;
  uses: number;
  restricted: boolean;
  lastUsedAt: string;
  createdAt: string;
  status: JoinLinkStatus;
}

export interface JoinLinkOptions {
  enabled?: boolean;
  expiry?: JoinExpiry;
  maxUses?: number;
  restricted?: boolean;
}

export type AccessStatus = "joined" | "pending" | "blocked";

export interface AccessEntry {
  email: string;
  status: AccessStatus;
  displayName: string;
  /** joined_at for members, the invitation time for pending entries. */
  since: string;
}

export interface AccessAddResult {
  /** Registered people added to the class right now. */
  added: string[];
  /** No account yet: they join when they sign in or register. */
  pending: string[];
  already: string[];
  blocked: string[];
  /** Not a valid email address. */
  invalid: string[];
  /** Not added: the class is full. */
  full: string[];
}

/** What the public join page shows for a code. Never emails. */
export interface JoinPreview {
  classId: string;
  name: string;
  lang: LearntLang;
  emoji: string;
  color: string;
  level: string;
  schedule: string;
  term: string;
  description: string;
  teacherName: string;
}

export type JoinState = "ok" | "member" | "disabled" | "expired" | "used-up" | "archived" | "full" | "not-listed";

export type JoinLookup = { state: "invalid" } | { state: JoinState; preview: JoinPreview };

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export const JOIN_MESSAGES: Record<Exclude<JoinState, "ok" | "member"> | "invalid", { status: number; error: string }> = {
  invalid: { status: 404, error: "This join link is invalid or has expired." },
  disabled: { status: 400, error: "This join link is turned off." },
  expired: { status: 400, error: "This join link has expired." },
  "used-up": { status: 400, error: "This join link has reached its limit." },
  archived: { status: 400, error: "This class is no longer active." },
  full: { status: 400, error: `This class is full (${MAX_GROUP_SIZE} people).` },
  "not-listed": { status: 403, error: "This link is only for people the teacher has added." },
};


export class ClassAccessRepo {
  private readonly schema: Promise<void>;
  private readonly groups: GroupRepo;
  private readonly classes: ClassRepo;
  private readonly teacher: TeacherRepo;

  constructor(
    private readonly client: Client = getDb(),
    groups?: GroupRepo,
  ) {
    this.schema = ensureSchema(client);
    this.groups = groups ?? new GroupRepo(client);
    this.classes = new ClassRepo(client, this.groups);
    this.teacher = new TeacherRepo(client, this.groups);
  }

  /** The teacher's powers in a class: 403 not a teacher / no powers, 404 not their class. */
  async teacherClass(userId: string, classId: string, opts: { active?: boolean } = {}) {
    await this.schema;
    const row = (await this.client.execute({ sql: "SELECT teacher FROM users WHERE email = ?", args: [userId] })).rows[0];
    if (!row || Number(row.teacher) !== 1) return fail(403, "Only teachers can do that.");
    const group = await this.groups.getGroup(userId, classId);
    if (!group || group.kind !== "class") return fail(404, "Class not found.");
    if (!group.iAmTeacher) return fail(403, "Only a teacher of this class can do that.");
    if (opts.active && group.archivedAt) return fail(400, "This class is archived. Restore it first.");
    return { ok: true as const, value: group };
  }

  // -- join links (teacher) ---------------------------------------------------------

  private toLink(row: Record<string, unknown>, now: Date): JoinLink {
    const code = String(row.code);
    const expiresAt = String(row.expires_at ?? "");
    const maxUses = Number(row.max_uses ?? 0);
    const uses = Number(row.uses ?? 0);
    const enabled = Number(row.enabled) === 1;
    const expired = expiresAt !== "" && Date.parse(expiresAt) <= now.getTime();
    return {
      code,
      display: formatJoinCode(code),
      url: `${APP_URL}/join/${code}`,
      enabled,
      expiryDays: Number(row.expiry_days ?? 0),
      expiresAt,
      maxUses,
      uses,
      restricted: Number(row.restricted) === 1,
      lastUsedAt: String(row.last_used_at ?? ""),
      createdAt: String(row.created_at),
      status: !enabled ? "disabled" : expired ? "expired" : maxUses > 0 && uses >= maxUses ? "used-up" : "active",
    };
  }

  private async linkRow(classId: string) {
    return (await this.client.execute({ sql: "SELECT * FROM class_join_codes WHERE class_id = ?", args: [classId] })).rows[0] ?? null;
  }

  async getLink(teacherId: string, classId: string, now = new Date()): Promise<GroupResult<{ link: JoinLink | null }>> {
    const auth = await this.teacherClass(teacherId, classId);
    if (!auth.ok) return auth;
    const row = await this.linkRow(classId);
    return { ok: true, value: { link: row ? this.toLink(row, now) : null } };
  }

  private validateOptions(options: JoinLinkOptions): { ok: true } | { ok: false; status: number; error: string } {
    if (options.enabled !== undefined && typeof options.enabled !== "boolean") return fail(400, "Invalid link option.");
    if (options.restricted !== undefined && typeof options.restricted !== "boolean") return fail(400, "Invalid link option.");
    if (options.expiry !== undefined && !Object.hasOwn(JOIN_EXPIRIES, options.expiry)) return fail(400, "The expiry must be 7d, 30d or never.");
    if (options.maxUses !== undefined && (!Number.isInteger(options.maxUses) || options.maxUses < 0 || options.maxUses > MAX_JOIN_USES)) {
      return fail(400, `The maximum uses must be a whole number from 0 to ${MAX_JOIN_USES}.`);
    }
    return { ok: true };
  }

  private expiryFrom(days: number, now: Date): string {
    return days > 0 ? new Date(now.getTime() + days * DAY_MS).toISOString() : "";
  }

  async createLink(teacherId: string, classId: string, options: JoinLinkOptions = {}, now = new Date()): Promise<GroupResult<{ link: JoinLink }>> {
    const auth = await this.teacherClass(teacherId, classId, { active: true });
    if (!auth.ok) return auth;
    const checked = this.validateOptions(options);
    if (!checked.ok) return checked;
    if (await this.linkRow(classId)) return fail(400, "This class already has a join link.");
    const days = JOIN_EXPIRIES[options.expiry ?? "never"];
    for (let attempt = 0; attempt < 5; attempt++) {
      const inserted = await this.client.execute({
        sql: `INSERT OR IGNORE INTO class_join_codes
                (class_id, code, enabled, expires_at, expiry_days, max_uses, uses, restricted, last_used_at, created_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, 0, ?, '', ?, ?)`,
        args: [
          classId,
          generateJoinCode(),
          options.enabled === false ? 0 : 1,
          this.expiryFrom(days, now),
          days,
          options.maxUses ?? 0,
          options.restricted ? 1 : 0,
          teacherId,
          now.toISOString(),
        ],
      });
      if (inserted.rowsAffected > 0) break;
      if (await this.linkRow(classId)) return fail(400, "This class already has a join link.");
    }
    const row = await this.linkRow(classId);
    return row ? { ok: true, value: { link: this.toLink(row, now) } } : fail(500, "Could not create the join link.");
  }

  async updateLink(teacherId: string, classId: string, options: JoinLinkOptions, now = new Date()): Promise<GroupResult<{ link: JoinLink }>> {
    const auth = await this.teacherClass(teacherId, classId);
    if (!auth.ok) return auth;
    const checked = this.validateOptions(options);
    if (!checked.ok) return checked;
    if (!(await this.linkRow(classId))) return fail(404, "This class has no join link yet.");
    const sets: string[] = [];
    const args: (string | number)[] = [];
    if (options.enabled !== undefined) (sets.push("enabled = ?"), args.push(options.enabled ? 1 : 0));
    if (options.restricted !== undefined) (sets.push("restricted = ?"), args.push(options.restricted ? 1 : 0));
    if (options.maxUses !== undefined) (sets.push("max_uses = ?"), args.push(options.maxUses));
    if (options.expiry !== undefined) {
      const days = JOIN_EXPIRIES[options.expiry];
      sets.push("expiry_days = ?", "expires_at = ?");
      args.push(days, this.expiryFrom(days, now));
    }
    if (sets.length > 0) await this.client.execute({ sql: `UPDATE class_join_codes SET ${sets.join(", ")} WHERE class_id = ?`, args: [...args, classId] });
    return { ok: true, value: { link: this.toLink((await this.linkRow(classId))!, now) } };
  }

  /** A new code: the old one stops working at once. Uses restart; the options (and a fresh expiry window) are kept. */
  async regenerateLink(teacherId: string, classId: string, now = new Date()): Promise<GroupResult<{ link: JoinLink }>> {
    const auth = await this.teacherClass(teacherId, classId, { active: true });
    if (!auth.ok) return auth;
    const current = await this.linkRow(classId);
    if (!current) return fail(404, "This class has no join link yet.");
    const days = Number(current.expiry_days ?? 0);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await this.client.execute({
          sql: `UPDATE class_join_codes SET code = ?, uses = 0, last_used_at = '', expires_at = ?, enabled = 1, created_at = ?, created_by = ?
                WHERE class_id = ?`,
          args: [generateJoinCode(), this.expiryFrom(days, now), now.toISOString(), teacherId, classId],
        });
        break;
      } catch (error) {
        // Only a collision on the unique code index is worth another try.
        if (attempt === 4 || !/unique|constraint/i.test(String(error))) throw error;
      }
    }
    return { ok: true, value: { link: this.toLink((await this.linkRow(classId))!, now) } };
  }

  async disableLink(teacherId: string, classId: string, now = new Date()): Promise<GroupResult<{ link: JoinLink }>> {
    return this.updateLink(teacherId, classId, { enabled: false }, now);
  }

  // -- joining ----------------------------------------------------------------------

  /** Everything the page or the join needs to know about a code for this person. Reads only. */
  private async evaluate(rawCode: unknown, userId: string | null, now: Date): Promise<(JoinLookup & { code?: string; row?: Record<string, unknown> })> {
    await this.schema;
    const code = parseJoinCode(rawCode);
    if (!code) return { state: "invalid" };
    const row = (
      await this.client.execute({
        sql: `SELECT c.*, g.id AS gid, g.name, g.lang, g.emoji, g.color, g.level, g.schedule, g.term, g.description, g.archived_at,
                     COALESCE(NULLIF(o.display_name, ''), '') AS teacher_name,
                     (SELECT COUNT(*) FROM group_members WHERE group_id = g.id) AS n_members,
                     (SELECT COUNT(*) FROM group_invites WHERE group_id = g.id) AS n_invites
              FROM class_join_codes c
              JOIN groups g ON g.id = c.class_id AND g.kind = 'class'
              LEFT JOIN users o ON o.email = g.owner_id
              WHERE c.code = ?`,
        args: [code],
      })
    ).rows[0];
    if (!row) return { state: "invalid" };
    const preview: JoinPreview = {
      classId: String(row.gid),
      name: String(row.name),
      lang: isLearntLang(row.lang) ? row.lang : "fr",
      emoji: String(row.emoji ?? ""),
      color: String(row.color ?? ""),
      level: String(row.level ?? ""),
      schedule: String(row.schedule ?? ""),
      term: String(row.term ?? ""),
      description: String(row.description ?? ""),
      teacherName: String(row.teacher_name ?? ""),
    };
    const link = this.toLink(row, now);
    let isMember = false;
    let isListed = false;
    if (userId) {
      const [member, invite] = await Promise.all([
        this.client.execute({ sql: "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", args: [preview.classId, userId] }),
        this.client.execute({ sql: "SELECT 1 FROM group_invites WHERE group_id = ? AND email = ?", args: [preview.classId, userId] }),
      ]);
      isMember = member.rows.length > 0;
      isListed = invite.rows.length > 0;
    }
    const base = { code, row, preview };
    if (isMember) return { ...base, state: "member" };
    if (String(row.archived_at ?? "") !== "") return { ...base, state: "archived" };
    if (link.status === "disabled") return { ...base, state: "disabled" };
    if (link.status === "expired") return { ...base, state: "expired" };
    if (link.status === "used-up") return { ...base, state: "used-up" };
    if (link.restricted && userId && !isListed) return { ...base, state: "not-listed" };
    // The person's own pending invitation turns into the membership, so it does not count against the limit.
    if (Number(row.n_members) + Number(row.n_invites) - (isListed ? 1 : 0) >= MAX_GROUP_SIZE) return { ...base, state: "full" };
    return { ...base, state: "ok" };
  }

  private async peek(key: string): Promise<number> {
    const row = (await this.client.execute({ sql: "SELECT value, expires_at FROM cache WHERE key = ?", args: [key] })).rows[0];
    return row && Number(row.expires_at) >= Math.floor(Date.now() / 1000) ? Number(row.value) : 0;
  }

  private ipKey(ip: string, nowMs: number): string {
    return `join-fail:ip:${ip}:${Math.floor(nowMs / HOUR_MS)}`;
  }

  private async ipBlocked(ip: string, nowMs: number): Promise<boolean> {
    return ip !== "" && (await this.peek(this.ipKey(ip, nowMs))) >= JOIN_RATE_PER_HOUR;
  }

  /** Unknown codes (and codes that are not even codes) count against the IP; real classes share school Wi-Fi, so valid lookups do not. */
  private async ipFailed(ip: string, nowMs: number): Promise<void> {
    if (ip !== "") await bumpCounter(this.ipKey(ip, nowMs), 3700, this.client);
  }

  /**
   * The public join page. Never joins anyone. `userId` is null for visitors who are not signed in.
   * Rate limited per IP on unknown codes: the answer for an unknown code is always the same.
   */
  async lookupJoin(rawCode: unknown, userId: string | null, ip: string, now = new Date()): Promise<GroupResult<{ lookup: JoinLookup }>> {
    await this.schema;
    if (await this.ipBlocked(ip, now.getTime())) return fail(429, "Too many join attempts. Try again later.");
    const result = await this.evaluate(rawCode, userId, now);
    if (result.state === "invalid") await this.ipFailed(ip, now.getTime());
    const { code: _code, row: _row, ...lookup } = result;
    return { ok: true, value: { lookup: lookup as JoinLookup } };
  }

  /**
   * Join a class with a code (the only place a link adds somebody). Per user at most JOIN_RATE_PER_HOUR
   * attempts an hour; unknown codes also count against the IP. Already a member → ok with `already`.
   */
  async joinWithCode(userId: string, rawCode: unknown, ip: string, now = new Date()): Promise<GroupResult<{ classId: string; already: boolean }>> {
    await this.schema;
    const nowMs = now.getTime();
    const attempts = await bumpCounter(`join:user:${userId}:${Math.floor(nowMs / HOUR_MS)}`, 3700, this.client);
    if (attempts > JOIN_RATE_PER_HOUR || (await this.ipBlocked(ip, nowMs))) return fail(429, "Too many join attempts. Try again later.");

    const user = (await this.client.execute({ sql: "SELECT blocked_at FROM users WHERE email = ?", args: [userId] })).rows[0];
    if (!user || (user.blocked_at != null && String(user.blocked_at) !== "")) return fail(403, "This account cannot join classes right now.");

    const result = await this.evaluate(rawCode, userId, now);
    if (result.state === "invalid") {
      await this.ipFailed(ip, nowMs);
      return fail(JOIN_MESSAGES.invalid.status, JOIN_MESSAGES.invalid.error);
    }
    const { preview, code } = result as Extract<typeof result, { preview: JoinPreview }> & { code: string };
    if (result.state === "member") return { ok: true, value: { classId: preview.classId, already: true } };
    if (result.state !== "ok") {
      const m = JOIN_MESSAGES[result.state];
      return fail(m.status, m.error);
    }

    // Reserve a use first (one statement: it also re-checks on/off, expiry and the limit, so parallel
    // joins cannot go past max uses), then insert the member under the size guard; undo the use if full.
    const stamp = now.toISOString();
    const reserved = await this.client.execute({
      sql: `UPDATE class_join_codes SET uses = uses + 1, last_used_at = ?
            WHERE class_id = ? AND code = ? AND enabled = 1 AND (expires_at = '' OR expires_at > ?) AND (max_uses = 0 OR uses < max_uses)`,
      args: [stamp, preview.classId, code, stamp],
    });
    if (reserved.rowsAffected === 0) {
      const m = JOIN_MESSAGES["used-up"];
      return fail(m.status, m.error);
    }
    const listed = (
      await this.client.execute({ sql: "SELECT 1 FROM group_invites WHERE group_id = ? AND email = ?", args: [preview.classId, userId] })
    ).rows.length > 0;
    const [inserted] = await this.client.batch(
      [
        cappedMemberInsert(preview.classId, userId, stamp, listed),
        {
          sql: `DELETE FROM group_invites WHERE group_id = ? AND email = ?
                AND EXISTS (SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?)`,
          args: [preview.classId, userId, preview.classId, userId],
        },
      ],
      "write",
    );
    if (inserted.rowsAffected === 0) {
      await this.client.execute({ sql: "UPDATE class_join_codes SET uses = MAX(uses - 1, 0) WHERE class_id = ? AND code = ?", args: [preview.classId, code] });
      const stillMember = (
        await this.client.execute({ sql: "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", args: [preview.classId, userId] })
      ).rows.length > 0;
      if (stillMember) return { ok: true, value: { classId: preview.classId, already: true } };
      const m = JOIN_MESSAGES.full;
      return fail(m.status, m.error);
    }
    await learnWithGroup(preview.classId, [userId], true, this.client);
    await this.groups.addActivity(preview.classId, userId, "member_joined_link");
    return { ok: true, value: { classId: preview.classId, already: false } };
  }

  /** A student leaves a class. Teachers (owner / moderator) cannot. */
  async leaveClass(userId: string, classId: unknown): Promise<GroupResult> {
    await this.schema;
    if (typeof classId !== "string" || !classId) return fail(404, "Class not found.");
    const group = await this.groups.getGroup(userId, classId);
    if (!group || group.kind !== "class") return fail(404, "You are not in this class.");
    if (group.myRole !== "member") return fail(400, "Teachers cannot leave their own class.");
    const left = await this.groups.leave(userId, classId);
    if (!left.ok) return left;
    await this.groups.addActivity(classId, userId, "member_left");
    return { ok: true };
  }

  // -- registering through a class ---------------------------------------------------

  /** An email with a pending enrolment in an active class. */
  private async hasPendingEnrolment(email: string): Promise<boolean> {
    await this.schema;
    const row = await this.client.execute({
      sql: `SELECT 1 FROM group_invites i JOIN groups g ON g.id = i.group_id
            WHERE i.email = ? AND g.kind = 'class' AND g.archived_at = '' LIMIT 1`,
      args: [email],
    });
    return row.rows.length > 0;
  }

  /**
   * The scoped pass the sign-in flow uses for somebody WITHOUT an account (see `AuthOptions.registerPass`):
   * a pending enrolment in an active class, or a valid join code in the visitor's cookie (enabled, not
   * expired, not used up, class active and with room; in restricted mode only a listed email, which is the
   * pending enrolment above). Nothing else is opened up.
   */
  registerPass(rawCookieCode: string | undefined, now = new Date()) {
    return {
      allows: async (rawEmail: string): Promise<boolean> => {
        const email = normalizeEmail(rawEmail);
        if (!isEmail(email)) return false;
        if (await this.hasPendingEnrolment(email)) return true;
        if (!rawCookieCode) return false;
        const result = await this.evaluate(rawCookieCode, null, now);
        return result.state === "ok" && Number((result as { row?: Record<string, unknown> }).row?.restricted) !== 1;
      },
      /** A person who registered through a pass gets an access-list entry, so they can sign in again later. */
      granted: async (rawEmail: string): Promise<void> => {
        await this.client.execute({
          sql: "INSERT OR IGNORE INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
          args: [normalizeEmail(rawEmail), now.toISOString(), "class-join"],
        });
      },
    };
  }

  // -- access list (teacher) ----------------------------------------------------------

  /** Joined, pending and blocked people of one class (teachers are not listed). */
  async accessList(teacherId: string, classId: string): Promise<GroupResult<{ entries: AccessEntry[]; capacity: number }>> {
    const auth = await this.teacherClass(teacherId, classId);
    if (!auth.ok) return auth;
    const [members, invites] = await Promise.all([
      this.client.execute({
        sql: `SELECT m.user_id, m.joined_at, COALESCE(u.display_name, '') AS display_name, COALESCE(u.blocked_at, '') AS blocked_at
              FROM group_members m LEFT JOIN users u ON u.email = m.user_id
              WHERE m.group_id = ? AND m.role = 'member'
              ORDER BY display_name COLLATE NOCASE, m.user_id`,
        args: [classId],
      }),
      this.client.execute({ sql: "SELECT email, created_at FROM group_invites WHERE group_id = ? ORDER BY created_at DESC", args: [classId] }),
    ]);
    const entries: AccessEntry[] = [
      ...invites.rows.map((row) => ({ email: String(row.email), status: "pending" as const, displayName: "", since: String(row.created_at) })),
      ...members.rows.map((row) => ({
        email: String(row.user_id),
        status: String(row.blocked_at) !== "" ? ("blocked" as const) : ("joined" as const),
        displayName: String(row.display_name),
        since: String(row.joined_at),
      })),
    ];
    return { ok: true, value: { entries, capacity: MAX_GROUP_SIZE } };
  }

  /** Registered people join now; the rest become pending enrolments. */
  async accessAdd(teacherId: string, classId: string, rawEmails: unknown): Promise<GroupResult<AccessAddResult>> {
    const auth = await this.teacherClass(teacherId, classId, { active: true });
    if (!auth.ok) return auth;
    const list = Array.isArray(rawEmails) ? (rawEmails as unknown[]) : [];
    const existing = await this.classes.addStudents(teacherId, classId, list as string[]);
    if (!existing.ok) return existing;
    const value: AccessAddResult = {
      added: existing.value.added,
      pending: [],
      already: existing.value.already,
      blocked: existing.value.blocked,
      invalid: [],
      full: existing.value.full ?? [],
    };
    for (const entry of existing.value.unknown) {
      const email = normalizeEmail(entry);
      if (!isEmail(email)) {
        value.invalid.push(entry);
        continue;
      }
      // addStudents calls "no account" unknown: that is a pending enrolment here (same rules as a group invitation).
      const invited = await this.groups.invite(teacherId, classId, email);
      if (invited.ok) {
        if (invited.value.joined) value.added.push(email);
        else value.pending.push(email);
      } else if (invited.error.startsWith("A group can have at most")) value.full.push(email);
      else if (invited.status === 400 && /already in the group/.test(invited.error)) value.already.push(email);
      else return invited;
    }
    return { ok: true, value };
  }

  /** A pending entry is cancelled (its access-list entry is released); a joined student is removed. */
  async accessRemove(teacherId: string, classId: string, rawEmail: unknown): Promise<GroupResult> {
    const auth = await this.teacherClass(teacherId, classId);
    if (!auth.ok) return auth;
    const email = normalizeEmail(typeof rawEmail === "string" ? rawEmail : "");
    const pending = await this.client.execute({ sql: "SELECT 1 FROM group_invites WHERE group_id = ? AND email = ?", args: [classId, email] });
    if (pending.rows.length > 0) return this.groups.cancelInvite(teacherId, classId, email);
    const member = await this.client.execute({ sql: "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", args: [classId, email] });
    if (member.rows.length === 0) return fail(404, "That person is not on the access list.");
    return this.classes.removeStudent(teacherId, classId, email);
  }

  // -- teacher extras --------------------------------------------------------------------

  /**
   * One deck, several classes: shared with each (`shareDeck`) and highlighted with the same note and due date. A class
   * that has the deck already keeps its own note, date and permission where none is given.
   */
  async assignDeck(
    teacherId: string,
    deckId: unknown,
    classIds: unknown,
    dueAt = "",
    note = "",
    permission?: SharePermission,
  ): Promise<GroupResult<{ classIds: string[] }>> {
    await this.schema;
    const ids = Array.isArray(classIds) ? [...new Set(classIds.filter((id): id is string => typeof id === "string" && id !== ""))] : [];
    if (ids.length === 0) return fail(400, "Choose at least one class.");
    if (ids.length > MAX_ASSIGN_CLASSES) return fail(400, `You can choose at most ${MAX_ASSIGN_CLASSES} classes.`);
    // Powers on every class first: nothing is written when any one of them is refused.
    const classes = [];
    for (const id of ids) {
      const auth = await this.teacherClass(teacherId, id, { active: true });
      if (!auth.ok) return auth;
      classes.push(auth.value);
    }
    if (typeof deckId !== "string" || !deckId) return fail(404, "Deck not found.");
    const deck = await this.client.execute({ sql: "SELECT mode FROM decks WHERE id = ? AND user_id = ?", args: [deckId, teacherId] });
    if (!deck.rows[0]) return fail(403, "Only the deck owner can share it.");
    if (classes.some((group) => !sameLanguage(deck.rows[0]!.mode, group))) return fail(400, OTHER_LANGUAGE);
    const cleanNote = typeof note === "string" ? note.trim() : "";
    const cleanDue = typeof dueAt === "string" ? dueAt.trim() : "";
    if (cleanNote.length > MAX_FEATURED_NOTE) return fail(400, `The note can have at most ${MAX_FEATURED_NOTE} characters.`);
    if (cleanDue !== "" && !isValidDueDate(cleanDue)) return fail(400, "The due date must be YYYY-MM-DD.");

    for (const id of ids) {
      const had = (await this.client.execute({ sql: "SELECT permission, featured_note, due_at FROM deck_shares WHERE deck_id = ? AND group_id = ?", args: [deckId, id] })).rows[0];
      if (!had || (permission && permission !== had.permission)) {
        const result = await this.groups.shareDeck(teacherId, deckId, id, permission ?? "view");
        if (!result.ok) return result;
      }
      const featured = await this.teacher.featureDeck(teacherId, id, deckId, true, cleanNote || String(had?.featured_note ?? ""), cleanDue || String(had?.due_at ?? ""));
      if (!featured.ok) return featured;
    }
    return { ok: true, value: { classIds: ids } };
  }

  /** The same announcement in several classes. Powers on every one are checked before anything is written. */
  async announceTo(teacherId: string, classIds: unknown, body: string, pinned: boolean): Promise<GroupResult<{ classIds: string[] }>> {
    await this.schema;
    const ids = Array.isArray(classIds) ? [...new Set(classIds.filter((id): id is string => typeof id === "string" && id !== ""))] : [];
    if (ids.length === 0) return fail(400, "Choose at least one class.");
    if (ids.length > MAX_ASSIGN_CLASSES) return fail(400, `You can choose at most ${MAX_ASSIGN_CLASSES} classes.`);
    for (const id of ids) {
      const auth = await this.teacherClass(teacherId, id, { active: true });
      if (!auth.ok) return auth;
    }
    for (const id of ids) {
      const posted = await this.teacher.announce(teacherId, id, body, pinned);
      if (!posted.ok) return posted;
    }
    return { ok: true, value: { classIds: ids } };
  }

  /** Move a student from one of the teacher's classes to another. Their private markers belong to the teacher and stay. */
  async moveStudent(teacherId: string, rawEmail: unknown, fromId: unknown, toId: unknown): Promise<GroupResult> {
    await this.schema;
    if (typeof fromId !== "string" || typeof toId !== "string" || !fromId || !toId || fromId === toId) {
      return fail(400, "Choose two different classes.");
    }
    const from = await this.teacherClass(teacherId, fromId);
    if (!from.ok) return from;
    const to = await this.teacherClass(teacherId, toId, { active: true });
    if (!to.ok) return to;
    const email = normalizeEmail(typeof rawEmail === "string" ? rawEmail : "");
    const role = (await this.client.execute({ sql: "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?", args: [fromId, email] })).rows[0]?.role;
    if (role !== "member") return fail(404, "That student is not in the first class.");
    const there = await this.client.execute({ sql: "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", args: [toId, email] });
    if (there.rows.length > 0) return fail(400, "That student is already in the other class.");

    const inserted = await this.client.execute(cappedMemberInsert(toId, email, new Date().toISOString()));
    if (inserted.rowsAffected === 0) return fail(400, `This class is full (${MAX_GROUP_SIZE} people).`);
    const removed = await this.groups.removeMember(teacherId, fromId, email);
    if (!removed.ok) {
      await this.client.execute({ sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = ? AND role = 'member'", args: [toId, email] });
      return removed;
    }
    await learnWithGroup(toId, [email], false, this.client);
    await this.groups.addActivity(toId, email, "member_moved_in", fromId, from.value.name);
    await this.groups.addActivity(fromId, email, "member_moved_out", toId, to.value.name);
    return { ok: true };
  }
}

let singleton: ClassAccessRepo | null = null;

export function getClassAccess(): ClassAccessRepo {
  singleton ??= new ClassAccessRepo();
  return singleton;
}

