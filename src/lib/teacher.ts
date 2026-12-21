/**
 * Teacher tools for a group: announcements, highlighted decks and class progress.
 *
 * A user has teacher powers in a group when users.teacher = 1 AND they are its owner or a moderator
 * (`isGroupTeacher`). Every write and every teacher-only read re-checks that on the server:
 * not in the group = 404, in the group without powers = 403.
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { type Group, type GroupResult, GroupRepo } from "./groups";
import { fullNameOf } from "./real-name";
import { type StudentMarkers, EMPTY_MARKERS, parseTags } from "./classes";

export { isGroupTeacher } from "./roles";

export const MAX_ANNOUNCEMENT_LENGTH = 1000;
export const MAX_PINNED = 3;
export const MAX_FEATURED_NOTE = 200;
export const ANNOUNCEMENTS_LIMIT = 20;
const DAY_MS = 86_400_000;

export interface Announcement {
  id: string;
  authorId: string;
  displayName: string;
  avatar: string;
  body: string;
  pinned: boolean;
  createdAt: string;
}

export interface ClassProgressDeck {
  deckId: string;
  name: string;
  cardCount: number;
}

export interface ClassProgressRow {
  userId: string;
  displayName: string;
  /** Real name (first + last), "" when not set. Only teachers reach this view. */
  fullName: string;
  avatar: string;
  role: "owner" | "moderator" | "member";
  /** Teacher flag, so the table can mark the teacher rows. */
  teacher: boolean;
  /** Latest answer on one of the group's shared decks (ISO), "" if none. */
  lastActive: string;
  reviews7: number;
  /** correct / total over the last 7 days, null when there were no reviews. */
  accuracy7: number | null;
  /** Per featured deck (same order as `featuredDecks`): cards the member has started. */
  decks: { deckId: string; started: number; total: number }[];
  /** The viewing teacher's private markers on this member (empty defaults when none). */
  markers: StudentMarkers;
  /** A plain member whose reviews7 is under the class weekly goal (false when the class has no goal). */
  belowGoal: boolean;
}

export interface ClassProgress {
  featuredDecks: ClassProgressDeck[];
  members: ClassProgressRow[];
  /** Reviews per student per week the class asks for, 0 = none. */
  weeklyGoal: number;
}

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

/** YYYY-MM-DD that is a real calendar date. */
export function isValidDueDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export class TeacherRepo {
  private readonly schema: Promise<void>;
  private readonly groups: GroupRepo;

  constructor(
    private readonly client: Client = getDb(),
    groups?: GroupRepo,
  ) {
    this.schema = ensureSchema(client);
    this.groups = groups ?? new GroupRepo(client);
  }

  /** The group when the user has teacher powers in it, else the failure to return. */
  private async teacherGroup(userId: string, groupId: string, known?: Group): Promise<GroupResult<Group>> {
    await this.schema;
    const group = known ?? (await this.groups.getGroup(userId, groupId));
    if (!group) return fail(404, "Group not found.");
    if (!group.iAmTeacher) return fail(403, "Only a teacher of this group can do that.");
    return { ok: true, value: group };
  }

  // -- announcements ----------------------------------------------------------

  async announce(userId: string, groupId: string, rawBody: string, pinned = false): Promise<GroupResult<{ id: string }>> {
    const auth = await this.teacherGroup(userId, groupId);
    if (!auth.ok) return auth;
    const body = rawBody.trim();
    if (!body) return fail(400, "The announcement cannot be empty.");
    if (body.length > MAX_ANNOUNCEMENT_LENGTH) return fail(400, `An announcement can have at most ${MAX_ANNOUNCEMENT_LENGTH} characters.`);
    const id = crypto.randomUUID();
    await this.client.execute({
      sql: `INSERT INTO group_announcements (id, group_id, author_id, body, pinned, created_at)
            VALUES (?, ?, ?, ?, 0, ?)`,
      args: [id, groupId, userId, body, new Date().toISOString()],
    });
    if (pinned) await this.applyPin(groupId, id);
    await this.groups.addActivity(groupId, userId, "announcement", id, body);
    return { ok: true, value: { id } };
  }

  async deleteAnnouncement(userId: string, groupId: string, id: string): Promise<GroupResult> {
    const auth = await this.teacherGroup(userId, groupId);
    if (!auth.ok) return auth;
    const res = await this.client.execute({
      sql: "UPDATE group_announcements SET deleted_at = ?, pinned = 0 WHERE id = ? AND group_id = ? AND deleted_at = ''",
      args: [new Date().toISOString(), id, groupId],
    });
    if (Number(res.rowsAffected) === 0) return fail(404, "Announcement not found.");
    return { ok: true };
  }

  async pinAnnouncement(userId: string, groupId: string, id: string, pinned: boolean): Promise<GroupResult> {
    const auth = await this.teacherGroup(userId, groupId);
    if (!auth.ok) return auth;
    const row = await this.client.execute({
      sql: "SELECT 1 FROM group_announcements WHERE id = ? AND group_id = ? AND deleted_at = ''",
      args: [id, groupId],
    });
    if (!row.rows[0]) return fail(404, "Announcement not found.");
    if (pinned) await this.applyPin(groupId, id);
    else await this.client.execute({ sql: "UPDATE group_announcements SET pinned = 0 WHERE id = ?", args: [id] });
    return { ok: true };
  }

  /** Pin one announcement; when that would make a 4th, the oldest pinned ones are unpinned. */
  private async applyPin(groupId: string, id: string): Promise<void> {
    await this.client.execute({ sql: "UPDATE group_announcements SET pinned = 1 WHERE id = ?", args: [id] });
    await this.client.execute({
      sql: `UPDATE group_announcements SET pinned = 0 WHERE group_id = ? AND pinned = 1 AND deleted_at = '' AND id != ?
              AND id NOT IN (SELECT id FROM group_announcements WHERE group_id = ? AND pinned = 1 AND deleted_at = ''
                             AND id != ? ORDER BY created_at DESC LIMIT ?)`,
      args: [groupId, id, groupId, id, MAX_PINNED - 1],
    });
  }

  /** For every member: pinned first, then newest; deleted ones are left out. */
  async listAnnouncements(userId: string, groupId: string, known?: Group): Promise<Announcement[]> {
    await this.schema;
    if (!(known ?? (await this.groups.getGroup(userId, groupId)))) return [];
    const result = await this.client.execute({
      sql: `SELECT a.id, a.author_id, a.body, a.pinned, a.created_at,
                   COALESCE(NULLIF(u.display_name, ''), a.author_id) AS display_name,
                   COALESCE(u.avatar, '') AS avatar
            FROM group_announcements a LEFT JOIN users u ON u.email = a.author_id
            WHERE a.group_id = ? AND a.deleted_at = ''
            ORDER BY a.pinned DESC, a.created_at DESC
            LIMIT ?`,
      args: [groupId, ANNOUNCEMENTS_LIMIT],
    });
    return result.rows.map((row) => ({
      id: String(row.id),
      authorId: String(row.author_id),
      displayName: String(row.display_name),
      avatar: String(row.avatar),
      body: String(row.body),
      pinned: Number(row.pinned) === 1,
      createdAt: String(row.created_at),
    }));
  }

  // -- highlighted decks ------------------------------------------------------

  async featureDeck(
    userId: string,
    groupId: string,
    deckId: string,
    featured: boolean,
    note = "",
    dueAt = "",
  ): Promise<GroupResult> {
    const auth = await this.teacherGroup(userId, groupId);
    if (!auth.ok) return auth;
    const cleanNote = note.trim();
    const cleanDue = dueAt.trim();
    if (cleanNote.length > MAX_FEATURED_NOTE) return fail(400, `The note can have at most ${MAX_FEATURED_NOTE} characters.`);
    if (cleanDue !== "" && !isValidDueDate(cleanDue)) return fail(400, "The due date must be YYYY-MM-DD.");
    const shared = await this.client.execute({
      sql: "SELECT featured FROM deck_shares WHERE deck_id = ? AND group_id = ?",
      args: [deckId, groupId],
    });
    if (!shared.rows[0]) return fail(404, "That deck is not shared with this group.");
    if (featured) {
      const was = Number(shared.rows[0].featured) === 1;
      await this.client.execute({
        sql: `UPDATE deck_shares SET featured = 1, featured_note = ?, due_at = ?,
                featured_at = CASE WHEN ? = 1 THEN featured_at ELSE ? END
              WHERE deck_id = ? AND group_id = ?`,
        args: [cleanNote, cleanDue, was ? 1 : 0, new Date().toISOString(), deckId, groupId],
      });
    } else {
      await this.client.execute({
        sql: "UPDATE deck_shares SET featured = 0, featured_note = '', due_at = '', featured_at = '' WHERE deck_id = ? AND group_id = ?",
        args: [deckId, groupId],
      });
    }
    return { ok: true };
  }

  // -- class progress -----------------------------------------------------------

  /** Teacher-only. Three queries however many members and highlighted decks there are. */
  async classProgress(userId: string, groupId: string, now = new Date(), known?: Group): Promise<GroupResult<ClassProgress>> {
    const auth = await this.teacherGroup(userId, groupId, known);
    if (!auth.ok) return auth;
    const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();

    // Reviews are limited to the group's shared decks: a teacher sees class work, not private study.
    const members = await this.client.execute({
      sql: `SELECT m.user_id, m.role,
                   COALESCE(NULLIF(u.display_name, ''), m.user_id) AS display_name,
                   COALESCE(u.avatar, '') AS avatar, COALESCE(u.teacher, 0) AS teacher,
                   COALESCE(u.first_name, '') AS first_name, COALESCE(u.last_name, '') AS last_name,
                   COALESCE(r.last_at, '') AS last_at, COALESCE(r.n7, 0) AS n7, COALESCE(r.c7, 0) AS c7
            FROM group_members m
            LEFT JOIN users u ON u.email = m.user_id
            LEFT JOIN (
              SELECT l.user_id, MAX(l.reviewed_at) AS last_at,
                     SUM(CASE WHEN l.reviewed_at >= ? THEN 1 ELSE 0 END) AS n7,
                     SUM(CASE WHEN l.reviewed_at >= ? AND l.correct = 1 THEN 1 ELSE 0 END) AS c7
              FROM review_logs l
              WHERE l.counted = 1 AND l.deck_id IN (SELECT deck_id FROM deck_shares WHERE group_id = ?)
              GROUP BY l.user_id
            ) r ON r.user_id = m.user_id
            WHERE m.group_id = ?
            ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END,
                     display_name COLLATE NOCASE`,
      args: [since, since, groupId, groupId],
    });

    const decks = await this.client.execute({
      sql: `SELECT d.id, d.name, (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count
            FROM deck_shares s JOIN decks d ON d.id = s.deck_id
            WHERE s.group_id = ? AND s.featured = 1
            ORDER BY (s.due_at = ''), s.due_at, s.featured_at DESC`,
      args: [groupId],
    });
    const featuredDecks: ClassProgressDeck[] = decks.rows.map((row) => ({
      deckId: String(row.id),
      name: String(row.name),
      cardCount: Number(row.card_count),
    }));

    const started = new Map<string, number>();
    if (featuredDecks.length > 0) {
      const counts = await this.client.execute({
        sql: `SELECT p.user_id, c.deck_id, COUNT(DISTINCT c.id) AS n
              FROM card_progress p JOIN cards c ON c.id = p.card_id
              WHERE c.deck_id IN (SELECT deck_id FROM deck_shares WHERE group_id = ? AND featured = 1)
                AND p.user_id IN (SELECT user_id FROM group_members WHERE group_id = ?)
              GROUP BY p.user_id, c.deck_id`,
        args: [groupId, groupId],
      });
      for (const row of counts.rows) started.set(`${row.user_id}\u0000${row.deck_id}`, Number(row.n));
    }

    const goal = Number(
      (await this.client.execute({ sql: "SELECT weekly_goal FROM groups WHERE id = ?", args: [groupId] })).rows[0]?.weekly_goal ?? 0,
    );
    const markerRows = await this.client.execute({
      sql: `SELECT student_id, level, tags, note FROM teacher_students
            WHERE teacher_id = ? AND student_id IN (SELECT user_id FROM group_members WHERE group_id = ?)`,
      args: [userId, groupId],
    });
    const markers = new Map<string, StudentMarkers>(
      markerRows.rows.map((row) => [
        String(row.student_id),
        { level: String(row.level), tags: parseTags(String(row.tags)), note: String(row.note) },
      ]),
    );

    return {
      ok: true,
      value: {
        weeklyGoal: goal,
        featuredDecks,
        members: members.rows.map((row) => {
          const total = Number(row.n7);
          const role = row.role === "owner" ? "owner" : row.role === "moderator" ? "moderator" : "member";
          return {
            userId: String(row.user_id),
            displayName: String(row.display_name),
            fullName: fullNameOf(row.first_name, row.last_name),
            avatar: String(row.avatar),
            role,
            teacher: Number(row.teacher) === 1,
            lastActive: String(row.last_at),
            reviews7: total,
            accuracy7: total > 0 ? Number(row.c7) / total : null,
            markers: markers.get(String(row.user_id)) ?? { ...EMPTY_MARKERS, tags: [] },
            belowGoal: role === "member" && goal > 0 && total < goal,
            decks: featuredDecks.map((deck) => ({
              deckId: deck.deckId,
              started: started.get(`${row.user_id}\u0000${deck.deckId}`) ?? 0,
              total: deck.cardCount,
            })),
          };
        }),
      },
    };
  }
}

let singleton: TeacherRepo | null = null;

export function getTeacher(): TeacherRepo {
  singleton ??= new TeacherRepo();
  return singleton;
}
