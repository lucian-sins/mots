/**
 * Classes: a group with kind = 'class' plus class metadata, owned by a teacher.
 *
 * Everything here needs users.teacher = 1 (403 otherwise); class writes also need teacher powers in that
 * class (owner or moderator, `isGroupTeacher`). A teacher adds any registered user directly (no invite).
 * Markers (level, tags, note) are a teacher's PRIVATE notes on a student: stored per teacher, never
 * returned to the student or to another teacher.
 */

import type { Client } from "@libsql/client";
import { keepStarted } from "./class-decks";
import { ensureSchema, getDb } from "./db";
import { isDeckColor } from "./deck-colors";
import { DEFAULT_CLASS_ICON, iconSetValue, sanitizeGroupIcon } from "./icon-set";
import { foldForSearch } from "./fold";
import { type Group, type GroupResult, GroupRepo, MAX_GROUP_SIZE, MAX_GROUPS_PER_USER, cappedMemberInsert } from "./groups";
import { type LearntLang, isLearntLang } from "./lang";
import { learnWithGroup, levelSql } from "./learning";
import { fullNameOf } from "./real-name";
import { backfillUserSearch } from "./user-search";
import { isEmail, normalizeEmail } from "./validate";

export const CLASS_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export const MAX_CLASS_NAME = 60;
export const MAX_SCHEDULE = 60;
export const MAX_TERM = 40;
export const MAX_DESCRIPTION = 300;
export const MAX_WEEKLY_GOAL = 2000;
export const MAX_ADD_PER_CALL = 50;
export const MAX_SEARCH_RESULTS = 20;
export const MIN_SEARCH_LENGTH = 2;
export const MAX_TAGS = 10;
export const MAX_TAG_LENGTH = 24;
export const MAX_MARKER_NOTE = 1000;
const DAY_MS = 86_400_000;

export interface StudentMarkers {
  level: string;
  tags: string[];
  note: string;
}

export const EMPTY_MARKERS: StudentMarkers = { level: "", tags: [], note: "" };

export interface ClassInput {
  name: string;
  /** The language the class learns; French when it is not said. */
  lang?: LearntLang;
  emoji?: string;
  color?: string;
  level: string;
  schedule: string;
  term: string;
  description: string;
  weeklyGoal: number;
}

export interface ClassSummary {
  id: string;
  name: string;
  lang: LearntLang;
  /** The language can only change while there is nothing in it: no deck, no test, no game. */
  empty: boolean;
  emoji: string;
  color: string;
  level: string;
  schedule: string;
  term: string;
  description: string;
  weeklyGoal: number;
  archived: boolean;
  /** People with role 'member' (the teachers are not counted). */
  studentCount: number;
  myRole: "owner" | "moderator";
}

export interface UserHit {
  email: string;
  displayName: string;
  avatar: string;
  /** Self-declared level, in the language asked about. */
  level: string;
  /** Real name (first + last), "" when not set. */
  fullName: string;
}

export interface AddStudentsResult {
  added: string[];
  /** Unknown email (no account) or not a valid address. */
  unknown: string[];
  blocked: string[];
  /** Already in the class (any role). */
  already: string[];
  /** Not added because the class reached its size limit while adding (a race; normally refused up front). */
  full?: string[];
}

export interface RosterRow {
  email: string;
  displayName: string;
  /** Real name (first + last), "" when not set. */
  fullName: string;
  avatar: string;
  /** Self-declared level in the language of the class (of the first one that has it, with more than one). */
  selfLevel: string;
  markers: StudentMarkers;
  classes: { id: string; name: string }[];
  lastActive: string;
  reviews7: number;
  accuracy7: number | null;
  belowGoal: boolean;
}

export interface RosterOptions {
  classId?: string;
  level?: string;
  tag?: string;
  includeArchived?: boolean;
}

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

function isLevel(value: string): boolean {
  return value === "" || (CLASS_LEVELS as readonly string[]).includes(value);
}

/** Tags stored as a JSON array in teacher_students.tags ('' = none). Tolerant of bad data. */
export function parseTags(raw: string): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Trim, drop empty labels, de-duplicate case-insensitively (first spelling wins). Too many or too
 * long → an error string.
 */
export function normalizeTags(input: unknown): { ok: true; tags: string[] } | { ok: false; error: string } {
  if (!Array.isArray(input)) return { ok: false, error: "Tags must be a list." };
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") return { ok: false, error: "Tags must be text." };
    const tag = item.trim();
    if (!tag) continue;
    if ([...tag].length > MAX_TAG_LENGTH) return { ok: false, error: `A tag can have at most ${MAX_TAG_LENGTH} characters.` };
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(tag);
  }
  if (tags.length > MAX_TAGS) return { ok: false, error: `A student can have at most ${MAX_TAGS} tags.` };
  return { ok: true, tags };
}

/** Escape LIKE wildcards so "%" and "_" in a search are literal. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

type ClassFields = {
  name: string;
  lang: LearntLang | undefined;
  emoji: string | undefined;
  color: string | undefined;
  level: string;
  schedule: string;
  term: string;
  description: string;
  weeklyGoal: number;
};

/** Validate the fields present in `input` (all of them are required when `full`). */
function validateClassFields(
  input: Partial<ClassInput>,
  full: boolean,
): { ok: true; fields: Partial<ClassFields> } | { ok: false; error: string } {
  const out: Partial<ClassFields> = {};
  const has = (key: keyof ClassInput) => input[key] !== undefined;
  if (full || has("name")) {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (!name) return { ok: false, error: "Class name is required." };
    if ([...name].length > MAX_CLASS_NAME) return { ok: false, error: `The class name can have at most ${MAX_CLASS_NAME} characters.` };
    out.name = name;
  }
  if (has("lang")) {
    if (!isLearntLang(input.lang)) return { ok: false, error: "Choose a language." };
    out.lang = input.lang;
  }
  if (has("emoji")) {
    if (typeof input.emoji !== "string") return { ok: false, error: "Invalid emoji." };
    out.emoji = sanitizeGroupIcon(input.emoji);
    if (out.emoji === "" && input.emoji.trim() !== "") return { ok: false, error: "Unknown icon." };
  }
  if (has("color")) {
    if (typeof input.color !== "string" || (input.color !== "" && !isDeckColor(input.color))) return { ok: false, error: "Invalid color." };
    out.color = input.color;
  }
  if (full || has("level")) {
    const level = typeof input.level === "string" ? input.level.trim() : null;
    if (level === null || !isLevel(level)) return { ok: false, error: "Level must be A1, A2, B1, B2, C1 or C2." };
    out.level = level;
  }
  for (const [key, max, label] of [
    ["schedule", MAX_SCHEDULE, "The schedule"],
    ["term", MAX_TERM, "The term"],
    ["description", MAX_DESCRIPTION, "The description"],
  ] as const) {
    if (!full && !has(key)) continue;
    const raw = input[key];
    if (typeof raw !== "string") return { ok: false, error: `${label} must be text.` };
    const value = raw.trim();
    if ([...value].length > max) return { ok: false, error: `${label} can have at most ${max} characters.` };
    out[key] = value;
  }
  if (full || has("weeklyGoal")) {
    const goal = input.weeklyGoal;
    if (typeof goal !== "number" || !Number.isInteger(goal) || goal < 0 || goal > MAX_WEEKLY_GOAL) {
      return { ok: false, error: `The weekly goal must be a whole number from 0 to ${MAX_WEEKLY_GOAL}.` };
    }
    out.weeklyGoal = goal;
  }
  return { ok: true, fields: out };
}

/** SQL: is there anything in class `g` that belongs to its language? 1 or 0. */
const HAS_WORK_SQL = `(EXISTS (SELECT 1 FROM deck_shares s WHERE s.group_id = g.id) OR EXISTS (SELECT 1 FROM class_tests t WHERE t.group_id = g.id)
  OR EXISTS (SELECT 1 FROM live_games l WHERE l.group_id = g.id))`;

function placeholders(n: number): string {
  return Array.from({ length: n }, () => "?").join(",");
}

export class ClassRepo {
  private readonly schema: Promise<void>;
  private readonly groups: GroupRepo;

  constructor(
    private readonly client: Client = getDb(),
    groups?: GroupRepo,
  ) {
    this.schema = ensureSchema(client);
    this.groups = groups ?? new GroupRepo(client);
  }

  /** 403 unless the user has the teacher flag. */
  private async teacherCheck(userId: string): Promise<{ ok: false; status: number; error: string } | null> {
    await this.schema;
    const row = (await this.client.execute({ sql: "SELECT teacher FROM users WHERE email = ?", args: [userId] })).rows[0];
    return row && Number(row.teacher) === 1 ? null : fail(403, "Only teachers can do that.");
  }

  /** The class when the teacher has powers in it (404 not a member / not a class, 403 no powers). */
  private async classFor(userId: string, classId: string): Promise<GroupResult<Group>> {
    const denied = await this.teacherCheck(userId);
    if (denied) return denied;
    const group = await this.groups.getGroup(userId, classId);
    if (!group || group.kind !== "class") return fail(404, "Class not found.");
    if (!group.iAmTeacher) return fail(403, "Only a teacher of this class can do that.");
    return { ok: true, value: group };
  }

  // -- classes ------------------------------------------------------------------

  async createClass(teacherId: string, input: ClassInput): Promise<GroupResult<{ id: string }>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const checked = validateClassFields(input, true);
    if (!checked.ok) return fail(400, checked.error);
    const f = checked.fields as ClassFields;
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    // The per-user group limit (same as createGroup) is part of the insert, so it cannot be raced.
    const [created] = await this.client.batch(
      [
        {
          sql: `INSERT INTO groups (id, name, emoji, color, owner_id, created_at, kind, lang, level, schedule, term, description, weekly_goal)
                SELECT ?, ?, ?, ?, ?, ?, 'class', ?, ?, ?, ?, ?, ?
                WHERE (SELECT COUNT(*) FROM group_members WHERE user_id = ?) < ?`,
          args: [id, f.name, f.emoji || iconSetValue(DEFAULT_CLASS_ICON), f.color ?? "", teacherId, now, f.lang ?? "fr", f.level, f.schedule, f.term, f.description, f.weeklyGoal, teacherId, MAX_GROUPS_PER_USER],
        },
        {
          sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) SELECT ?, ?, 'owner', ? WHERE EXISTS (SELECT 1 FROM groups WHERE id = ?)",
          args: [id, teacherId, now, id],
        },
      ],
      "write",
    );
    if (created.rowsAffected === 0) return fail(400, `You can be in at most ${MAX_GROUPS_PER_USER} groups.`);
    // They go on with the decks for it.
    await learnWithGroup(id, [teacherId], true, this.client);
    await this.groups.addActivity(id, teacherId, "group_created", "", f.name);
    return { ok: true, value: { id } };
  }

  async updateClass(teacherId: string, classId: string, patch: Partial<ClassInput>): Promise<GroupResult> {
    const auth = await this.classFor(teacherId, classId);
    if (!auth.ok) return auth;
    const checked = validateClassFields(patch, false);
    if (!checked.ok) return fail(400, checked.error);
    const f = checked.fields;
    const columns: [string, string | number][] = [];
    if (f.name !== undefined) columns.push(["name", f.name]);
    const relearn = f.lang !== undefined && f.lang !== auth.value.lang;
    if (relearn) {
      if (await this.hasWork(classId)) return fail(400, "This class already has work in its language. Create another class for the other language.");
      columns.push(["lang", f.lang!]);
    }
    if (f.emoji !== undefined) columns.push(["emoji", f.emoji]);
    if (f.color !== undefined) columns.push(["color", f.color]);
    if (f.level !== undefined) columns.push(["level", f.level]);
    if (f.schedule !== undefined) columns.push(["schedule", f.schedule]);
    if (f.term !== undefined) columns.push(["term", f.term]);
    if (f.description !== undefined) columns.push(["description", f.description]);
    if (f.weeklyGoal !== undefined) columns.push(["weekly_goal", f.weeklyGoal]);
    if (columns.length === 0) return { ok: true };
    await this.client.execute({
      sql: `UPDATE groups SET ${columns.map(([name]) => `${name} = ?`).join(", ")} WHERE id = ?`,
      args: [...columns.map(([, value]) => value), classId],
    });
    if (relearn) {
      const members = await this.client.execute({ sql: "SELECT user_id FROM group_members WHERE group_id = ?", args: [classId] });
      await learnWithGroup(classId, members.rows.map((row) => String(row.user_id)), false, this.client);
    }
    return { ok: true };
  }

  /** Decks, tests or live games: they are all in the language of the class. */
  private async hasWork(classId: string): Promise<boolean> {
    const result = await this.client.execute({ sql: `SELECT 1 FROM groups g WHERE g.id = ? AND ${HAS_WORK_SQL}`, args: [classId] });
    return result.rows.length > 0;
  }

  async archiveClass(teacherId: string, classId: string): Promise<GroupResult> {
    return this.setArchived(teacherId, classId, true);
  }

  async unarchiveClass(teacherId: string, classId: string): Promise<GroupResult> {
    return this.setArchived(teacherId, classId, false);
  }

  private async setArchived(teacherId: string, classId: string, archived: boolean): Promise<GroupResult> {
    const auth = await this.classFor(teacherId, classId);
    if (!auth.ok) return auth;
    if (archived && auth.value.archivedAt) return { ok: true };
    const now = new Date().toISOString();
    await this.client.batch(
      [
        ...(archived ? [keepStarted(classId, now)] : []),
        { sql: "UPDATE groups SET archived_at = ? WHERE id = ?", args: [archived ? now : "", classId] },
      ],
      "write",
    );
    return { ok: true };
  }

  /** Classes where the teacher is owner/moderator. One query. */
  async listMyClasses(teacherId: string, options: { includeArchived?: boolean } = {}): Promise<GroupResult<ClassSummary[]>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const result = await this.client.execute({
      sql: `SELECT g.id, g.name, g.lang, g.emoji, g.color, g.level, g.schedule, g.term, g.description, g.weekly_goal, g.archived_at, m.role,
                   ${HAS_WORK_SQL} AS has_work,
                   (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id AND x.role = 'member') AS student_count
            FROM groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = ?
            WHERE g.kind = 'class' AND m.role IN ('owner', 'moderator')
              ${options.includeArchived ? "" : "AND g.archived_at = ''"}
            ORDER BY (g.archived_at != ''), g.created_at DESC`,
      args: [teacherId],
    });
    return {
      ok: true,
      value: result.rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        lang: isLearntLang(row.lang) ? row.lang : "fr",
        empty: Number(row.has_work) === 0,
        emoji: String(row.emoji ?? ""),
        color: String(row.color ?? ""),
        level: String(row.level ?? ""),
        schedule: String(row.schedule ?? ""),
        term: String(row.term ?? ""),
        description: String(row.description ?? ""),
        weeklyGoal: Number(row.weekly_goal ?? 0),
        archived: String(row.archived_at ?? "") !== "",
        studentCount: Number(row.student_count ?? 0),
        myRole: row.role === "owner" ? "owner" : "moderator",
      })),
    };
  }

  // -- students -----------------------------------------------------------------

  /** The only place a teacher sees other people's emails. */
  async searchUsers(teacherId: string, query: string, lang: LearntLang = "fr"): Promise<GroupResult<UserHit[]>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const q = query.trim();
    if ([...q].length < MIN_SEARCH_LENGTH) return fail(400, `Type at least ${MIN_SEARCH_LENGTH} characters to search.`);
    // LIKE is neither accent- nor ligature-insensitive, so it runs on `users.search_fold`: the folded
    // email / nickname / real name stored when a profile is saved (users without one are filled in
    // first). Only matches are read and sorted, and at most MAX_SEARCH_RESULTS of them.
    await backfillUserSearch(this.client);
    const needle = foldForSearch(q);
    const result = await this.client.execute({
      sql: `SELECT email, display_name, avatar, ${levelSql(`'${lang}'`, "users")} AS level, first_name, last_name FROM users
            WHERE (blocked_at IS NULL OR blocked_at = '') AND search_fold LIKE ? ESCAPE '\\'
            ORDER BY COALESCE(NULLIF(display_name, ''), email) COLLATE NOCASE, email
            LIMIT ?`,
      args: [`%${escapeLike(needle)}%`, MAX_SEARCH_RESULTS],
    });
    return {
      ok: true,
      value: result.rows.map((row) => ({
        email: String(row.email),
        displayName: String(row.display_name ?? "") || String(row.email),
        avatar: String(row.avatar ?? ""),
        level: String(row.level ?? ""),
        fullName: fullNameOf(row.first_name, row.last_name),
      })),
    };
  }

  async addStudents(teacherId: string, classId: string, rawEmails: string[]): Promise<GroupResult<AddStudentsResult>> {
    const auth = await this.classFor(teacherId, classId);
    if (!auth.ok) return auth;
    if (!Array.isArray(rawEmails) || rawEmails.length === 0) return fail(400, "Choose at least one person to add.");
    if (rawEmails.length > MAX_ADD_PER_CALL) return fail(400, `You can add at most ${MAX_ADD_PER_CALL} people at a time.`);
    if (auth.value.archivedAt) return fail(400, "This class is archived. Restore it to add students.");

    const value: AddStudentsResult = { added: [], unknown: [], blocked: [], already: [] };
    const emails: string[] = [];
    for (const raw of rawEmails) {
      const email = typeof raw === "string" ? normalizeEmail(raw) : "";
      if (!isEmail(email)) {
        value.unknown.push(typeof raw === "string" ? raw : "");
        continue;
      }
      if (!emails.includes(email)) emails.push(email);
    }
    if (emails.length === 0) return { ok: true, value };

    const marks = placeholders(emails.length);
    const users = await this.client.execute({
      sql: `SELECT email, display_name, blocked_at FROM users WHERE email IN (${marks})`,
      args: emails,
    });
    const known = new Map(users.rows.map((row) => [String(row.email), row]));
    const members = await this.client.execute({
      sql: `SELECT user_id FROM group_members WHERE group_id = ? AND user_id IN (${marks})`,
      args: [classId, ...emails],
    });
    const inClass = new Set(members.rows.map((row) => String(row.user_id)));

    const now = new Date().toISOString();
    const toAdd: { email: string; name: string }[] = [];
    for (const email of emails) {
      const user = known.get(email);
      if (!user) value.unknown.push(email);
      else if (user.blocked_at != null && String(user.blocked_at) !== "") value.blocked.push(email);
      else if (inClass.has(email)) value.already.push(email);
      else toAdd.push({ email, name: String(user.display_name ?? "").slice(0, 200) });
    }
    if (toAdd.length === 0) return { ok: true, value };

    // Size limit: refuse up front with a clear message, and keep the same guard inside every insert
    // (members + pending invitations) so a parallel request cannot push the class past it.
    const counts = await this.client.execute({
      sql: `SELECT (SELECT COUNT(*) FROM group_members WHERE group_id = ?) + (SELECT COUNT(*) FROM group_invites WHERE group_id = ?) AS n`,
      args: [classId, classId],
    });
    const room = MAX_GROUP_SIZE - Number(counts.rows[0]?.n ?? 0);
    if (toAdd.length > room) {
      return fail(400, room <= 0 ? `This class is full (${MAX_GROUP_SIZE} people).` : `This class has room for ${room} more (${MAX_GROUP_SIZE} people at most).`);
    }
    const inserted = await this.client.batch(
      toAdd.map((entry) => cappedMemberInsert(classId, entry.email, now)),
      "write",
    );
    const activity: { sql: string; args: (string | number)[] }[] = [];
    toAdd.forEach((entry, index) => {
      if (inserted[index].rowsAffected === 0) {
        value.full ??= [];
        value.full.push(entry.email);
        return;
      }
      value.added.push(entry.email);
      activity.push({
        sql: `INSERT INTO group_activity (id, group_id, user_id, kind, ref_id, detail, created_at)
              VALUES (?, ?, ?, 'member_added', ?, ?, ?)`,
        args: [crypto.randomUUID(), classId, teacherId, entry.email, entry.name, now],
      });
    });
    if (activity.length > 0) await this.client.batch(activity, "write");
    await learnWithGroup(classId, value.added, false, this.client);
    return { ok: true, value };
  }

  /** Never the owner; another teacher with powers only when the actor is the owner. */
  async removeStudent(teacherId: string, classId: string, rawEmail: string): Promise<GroupResult> {
    const auth = await this.classFor(teacherId, classId);
    if (!auth.ok) return auth;
    return this.groups.removeMember(teacherId, classId, normalizeEmail(rawEmail));
  }

  // -- private markers ------------------------------------------------------------

  /** Teacher-only; { level?, tags?, note? } — omitted fields keep their value. */
  async setStudentMarkers(
    teacherId: string,
    studentId: string,
    patch: { level?: string; tags?: string[]; note?: string },
  ): Promise<GroupResult<StudentMarkers>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const student = normalizeEmail(studentId);
    const shared = await this.client.execute({
      sql: `SELECT 1 FROM group_members s
            JOIN group_members t ON t.group_id = s.group_id AND t.user_id = ? AND t.role IN ('owner', 'moderator')
            JOIN groups g ON g.id = s.group_id AND g.kind = 'class'
            WHERE s.user_id = ? AND s.role = 'member' LIMIT 1`,
      args: [teacherId, student],
    });
    if (!shared.rows[0]) return fail(404, "That student is not in any of your classes.");

    const current = await this.getStudentMarkers(teacherId, [student]);
    if (!current.ok) return current;
    const next: StudentMarkers = { ...(current.value[student] ?? EMPTY_MARKERS) };
    if (patch.level !== undefined) {
      const level = typeof patch.level === "string" ? patch.level.trim() : null;
      if (level === null || !isLevel(level)) return fail(400, "Level must be A1, A2, B1, B2, C1 or C2.");
      next.level = level;
    }
    if (patch.tags !== undefined) {
      const tags = normalizeTags(patch.tags);
      if (!tags.ok) return fail(400, tags.error);
      next.tags = tags.tags;
    }
    if (patch.note !== undefined) {
      if (typeof patch.note !== "string") return fail(400, "The note must be text.");
      const note = patch.note.trim();
      if ([...note].length > MAX_MARKER_NOTE) return fail(400, `The note can have at most ${MAX_MARKER_NOTE} characters.`);
      next.note = note;
    }
    await this.client.execute({
      sql: `INSERT INTO teacher_students (teacher_id, student_id, level, tags, note, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (teacher_id, student_id) DO UPDATE SET
              level = excluded.level, tags = excluded.tags, note = excluded.note, updated_at = excluded.updated_at`,
      args: [teacherId, student, next.level, next.tags.length ? JSON.stringify(next.tags) : "", next.note, new Date().toISOString()],
    });
    return { ok: true, value: next };
  }

  /** The teacher's own markers; students without any get empty defaults. Never reads another teacher's. */
  async getStudentMarkers(teacherId: string, studentIds: string[]): Promise<GroupResult<Record<string, StudentMarkers>>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const ids = [...new Set(studentIds.map(normalizeEmail))].slice(0, 500);
    const value: Record<string, StudentMarkers> = {};
    for (const id of ids) value[id] = { level: "", tags: [], note: "" };
    if (ids.length > 0) {
      const rows = await this.client.execute({
        sql: `SELECT student_id, level, tags, note FROM teacher_students
              WHERE teacher_id = ? AND student_id IN (${placeholders(ids.length)})`,
        args: [teacherId, ...ids],
      });
      for (const row of rows.rows) {
        value[String(row.student_id)] = { level: String(row.level), tags: parseTags(String(row.tags)), note: String(row.note) };
      }
    }
    return { ok: true, value };
  }

  /** Every tag this teacher has used (distinct case-insensitively), sorted. */
  async allTags(teacherId: string): Promise<GroupResult<string[]>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const rows = await this.client.execute({
      sql: "SELECT tags FROM teacher_students WHERE teacher_id = ? AND tags != ''",
      args: [teacherId],
    });
    const seen = new Map<string, string>();
    for (const row of rows.rows) {
      for (const tag of parseTags(String(row.tags))) if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
    }
    return { ok: true, value: [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })) };
  }

  // -- roster ---------------------------------------------------------------------

  /**
   * "All my students": one row per student across the teacher's classes. Four queries however many
   * students there are. Reviews only count on decks shared to those classes (as in classProgress).
   */
  async teacherRoster(teacherId: string, options: RosterOptions = {}, now = new Date()): Promise<GroupResult<RosterRow[]>> {
    const denied = await this.teacherCheck(teacherId);
    if (denied) return denied;
    const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();

    const members = await this.client.execute({
      sql: `SELECT s.user_id, g.id AS class_id, g.name AS class_name, g.weekly_goal,
                   COALESCE(NULLIF(u.display_name, ''), s.user_id) AS display_name,
                   COALESCE(u.avatar, '') AS avatar, ${levelSql("g.lang")} AS self_level,
                   COALESCE(u.first_name, '') AS first_name, COALESCE(u.last_name, '') AS last_name
            FROM groups g
            JOIN group_members t ON t.group_id = g.id AND t.user_id = ? AND t.role IN ('owner', 'moderator')
            JOIN group_members s ON s.group_id = g.id AND s.role = 'member'
            LEFT JOIN users u ON u.email = s.user_id
            WHERE g.kind = 'class' ${options.includeArchived ? "" : "AND g.archived_at = ''"}
            ORDER BY g.created_at, g.id`,
      args: [teacherId],
    });
    const classIds = [...new Set(members.rows.map((row) => String(row.class_id)))];
    if (classIds.length === 0) return { ok: true, value: [] };

    const reviews = await this.client.execute({
      sql: `SELECT l.user_id, MAX(l.reviewed_at) AS last_at,
                   SUM(CASE WHEN l.reviewed_at >= ? THEN 1 ELSE 0 END) AS n7,
                   SUM(CASE WHEN l.reviewed_at >= ? AND l.correct = 1 THEN 1 ELSE 0 END) AS c7
            FROM review_logs l
            WHERE l.counted = 1
              AND l.deck_id IN (SELECT deck_id FROM deck_shares WHERE group_id IN (${placeholders(classIds.length)}))
              AND l.user_id IN (SELECT user_id FROM group_members WHERE role = 'member' AND group_id IN (${placeholders(classIds.length)}))
            GROUP BY l.user_id`,
      args: [since, since, ...classIds, ...classIds],
    });
    const stats = new Map(reviews.rows.map((row) => [String(row.user_id), row]));

    const markerRows = await this.client.execute({
      sql: "SELECT student_id, level, tags, note FROM teacher_students WHERE teacher_id = ?",
      args: [teacherId],
    });
    const markers = new Map<string, StudentMarkers>(
      markerRows.rows.map((row) => [String(row.student_id), { level: String(row.level), tags: parseTags(String(row.tags)), note: String(row.note) }]),
    );

    const byStudent = new Map<string, RosterRow & { goals: number[] }>();
    for (const row of members.rows) {
      const email = String(row.user_id);
      let entry = byStudent.get(email);
      if (!entry) {
        const stat = stats.get(email);
        const total = Number(stat?.n7 ?? 0);
        entry = {
          email,
          displayName: String(row.display_name),
          fullName: fullNameOf(row.first_name, row.last_name),
          avatar: String(row.avatar),
          selfLevel: String(row.self_level),
          markers: markers.get(email) ?? { level: "", tags: [], note: "" },
          classes: [],
          lastActive: String(stat?.last_at ?? ""),
          reviews7: total,
          accuracy7: total > 0 ? Number(stat?.c7 ?? 0) / total : null,
          belowGoal: false,
          goals: [],
        };
        byStudent.set(email, entry);
      }
      entry.selfLevel ||= String(row.self_level);
      entry.classes.push({ id: String(row.class_id), name: String(row.class_name) });
      entry.goals.push(Number(row.weekly_goal ?? 0));
    }

    const tag = options.tag?.trim().toLowerCase() ?? "";
    const rows: RosterRow[] = [];
    for (const { goals, ...row } of byStudent.values()) {
      if (options.classId && !row.classes.some((c) => c.id === options.classId)) continue;
      if (options.level && row.markers.level !== options.level) continue;
      if (tag && !row.markers.tags.some((t) => t.toLowerCase() === tag)) continue;
      rows.push({ ...row, belowGoal: goals.some((goal) => goal > 0 && row.reviews7 < goal) });
    }
    rows.sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { sensitivity: "base" }) || a.email.localeCompare(b.email));
    return { ok: true, value: rows };
  }
}

let singleton: ClassRepo | null = null;

export function getClasses(): ClassRepo {
  singleton ??= new ClassRepo();
  return singleton;
}

// -- the student's side -----------------------------------------------------------

export interface StudentClass {
  id: string;
  name: string;
  lang: LearntLang;
  emoji: string;
  color: string;
  level: string;
  schedule: string;
  term: string;
  /** The owner's display name ("" when they have none); never an email. */
  teacherName: string;
  /** Students in the class (role 'member'; the teachers are not counted). */
  memberCount: number;
  /** The soonest highlighted deck whose due date is today or later. */
  nextDue: { deckId: string; deckName: string; dueAt: string } | null;
  /**
   * What I did this week towards `weeklyGoal`: my counted reviews of the last 7 days on the decks
   * shared with the class (the same measure the teacher sees as "reviews7"). The name follows the API contract.
   */
  weekXp: number;
  /** Reviews per week the teacher asks for, 0 = none. */
  weeklyGoal: number;
}

/**
 * The active classes the user is a student in, newest first. Three queries however many classes
 * there are. Archived classes and classes the user teaches are left out.
 */
export async function listMyClassesAsStudent(userId: string, client: Client = getDb(), now: Date = new Date()): Promise<StudentClass[]> {
  await ensureSchema(client);
  const rows = (
    await client.execute({
      sql: `SELECT g.id, g.name, g.lang, g.emoji, g.color, g.level, g.schedule, g.term, g.weekly_goal,
                   COALESCE(NULLIF(o.display_name, ''), '') AS teacher_name,
                   (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id AND x.role = 'member') AS member_count
            FROM groups g
            JOIN group_members m ON m.group_id = g.id AND m.user_id = ? AND m.role = 'member'
            LEFT JOIN users o ON o.email = g.owner_id
            WHERE g.kind = 'class' AND g.archived_at = ''
            ORDER BY g.created_at DESC`,
      args: [userId],
    })
  ).rows;
  if (rows.length === 0) return [];
  const ids = rows.map((row) => String(row.id));
  const marks = placeholders(ids.length);
  const today = now.toISOString().slice(0, 10);
  const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();

  const dueRows = await client.execute({
    sql: `SELECT s.group_id, s.deck_id, d.name, s.due_at
          FROM deck_shares s JOIN decks d ON d.id = s.deck_id
          WHERE s.group_id IN (${marks}) AND s.featured = 1 AND s.due_at != '' AND s.due_at >= ?
          ORDER BY s.due_at, s.featured_at DESC`,
    args: [...ids, today],
  });
  const nextDue = new Map<string, StudentClass["nextDue"]>();
  for (const row of dueRows.rows) {
    const id = String(row.group_id);
    if (!nextDue.has(id)) nextDue.set(id, { deckId: String(row.deck_id), deckName: String(row.name), dueAt: String(row.due_at) });
  }

  const doneRows = await client.execute({
    sql: `SELECT s.group_id, COUNT(*) AS n
          FROM review_logs l JOIN deck_shares s ON s.deck_id = l.deck_id
          WHERE l.user_id = ? AND l.counted = 1 AND l.reviewed_at >= ? AND s.group_id IN (${marks})
          GROUP BY s.group_id`,
    args: [userId, since, ...ids],
  });
  const done = new Map(doneRows.rows.map((row) => [String(row.group_id), Number(row.n ?? 0)]));

  return rows.map((row) => ({
    id: String(row.id),
    name: String(row.name),
    lang: isLearntLang(row.lang) ? row.lang : "fr",
    emoji: String(row.emoji ?? ""),
    color: String(row.color ?? ""),
    level: String(row.level ?? ""),
    schedule: String(row.schedule ?? ""),
    term: String(row.term ?? ""),
    teacherName: String(row.teacher_name ?? ""),
    memberCount: Number(row.member_count ?? 0),
    nextDue: nextDue.get(String(row.id)) ?? null,
    weekXp: done.get(String(row.id)) ?? 0,
    weeklyGoal: Number(row.weekly_goal ?? 0),
  }));
}
