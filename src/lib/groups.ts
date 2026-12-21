/**
 * Groups (a class), members, invitations, deck sharing and group activity.
 *
 * Roles: owner (created the group: everything), moderator (invite, remove
 * members, launch challenges) and member. Inviting someone who has no account
 * yet adds their email to the access list, so a class can onboard itself
 * without the admin script.
 */

import type { Client, Row } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { type DeckColorKey, isDeckColor } from "./deck-colors";
import { isEmail, normalizeEmail } from "./validate";
import { inviteAllowlistRemovable, removalBlock } from "./member-rules";
import { isGroupTeacher } from "./roles";
import { fullNameOf } from "./real-name";

export type GroupRole = "owner" | "moderator" | "member";
export type SharePermission = "view" | "edit";

export const MAX_GROUP_SIZE = 40;
export const MAX_GROUPS_PER_USER = 20;

export interface Group {
  id: string;
  name: string;
  emoji: string;
  color: string;
  ownerId: string;
  createdAt: string;
  myRole: GroupRole;
  memberCount: number;
  deckCount: number;
  /** The viewer has teacher powers here (teacher flag AND owner/moderator in this group). */
  iAmTeacher: boolean;
  /** 'class' for a teacher's class, 'group' for an ordinary group. */
  kind: "group" | "class";
  /** Class metadata (empty / 0 for ordinary groups). */
  level: string;
  schedule: string;
  term: string;
  description: string;
  weeklyGoal: number;
  /** ISO time the class was archived, "" when active. */
  archivedAt: string;
}

export interface Member {
  userId: string;
  role: GroupRole;
  joinedAt: string;
  displayName: string;
  avatar: string;
  level: string;
  /** Carries the global teacher flag (for a badge), whatever their role in this group. */
  teacher: boolean;
  /** Real name; only filled when the viewer has teacher powers in this group, "" for everyone else. */
  fullName: string;
}

export interface Invite {
  email: string;
  invitedBy: string;
  createdAt: string;
}

export interface GroupDeck {
  deckId: string;
  name: string;
  mode: string;
  /** The deck owner's identity (shared decks keep one look for everybody). */
  emoji: string;
  color: DeckColorKey | "";
  description: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  permission: SharePermission;
  cardCount: number;
  studying: boolean;
  sharedAt: string;
  /** Highlighted by a teacher (shown first), with an optional note and due date (YYYY-MM-DD or ""). */
  featured: boolean;
  featuredNote: string;
  dueAt: string;
}

export interface Activity {
  id: string;
  userId: string;
  displayName: string;
  avatar: string;
  kind: string;
  refId: string;
  detail: string;
  createdAt: string;
}

export type GroupResult<T = void> =
  | ({ ok: true } & (T extends void ? object : { value: T }))
  | { ok: false; status: number; error: string };

/** Result of removing members / cancelling invitations in bulk. */
export interface MemberBulkResult {
  done: string[];
  skipped: { id: string; reason: "not-found" | "forbidden" | "self" | "owner" }[];
}

function isRole(value: unknown): value is GroupRole {
  return value === "owner" || value === "moderator" || value === "member";
}

export function isSharePermission(value: unknown): value is SharePermission {
  return value === "view" || value === "edit";
}

function toGroup(row: Row): Group {
  const myRole: GroupRole = isRole(row.role) ? row.role : "member";
  return {
    id: String(row.id),
    name: String(row.name),
    emoji: String(row.emoji ?? ""),
    color: String(row.color ?? ""),
    ownerId: String(row.owner_id),
    createdAt: String(row.created_at),
    myRole,
    iAmTeacher: isGroupTeacher(Number(row.my_teacher ?? 0) === 1, myRole),
    memberCount: Number(row.member_count ?? 0),
    deckCount: Number(row.deck_count ?? 0),
    kind: row.kind === "class" ? "class" : "group",
    level: String(row.level ?? ""),
    schedule: String(row.schedule ?? ""),
    term: String(row.term ?? ""),
    description: String(row.description ?? ""),
    weeklyGoal: Number(row.weekly_goal ?? 0),
    archivedAt: String(row.archived_at ?? ""),
  };
}

const GROUP_SELECT = `g.id, g.name, g.emoji, g.color, g.owner_id, g.created_at, m.role,
  g.kind, g.level, g.schedule, g.term, g.description, g.weekly_goal, g.archived_at,
  COALESCE((SELECT t.teacher FROM users t WHERE t.email = m.user_id), 0) AS my_teacher,
  (SELECT COUNT(*) FROM group_members x WHERE x.group_id = g.id) AS member_count,
  (SELECT COUNT(*) FROM deck_shares s WHERE s.group_id = g.id) AS deck_count`;

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export class GroupRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  // -- groups ---------------------------------------------------------------

  async createGroup(
    userId: string,
    input: { name: string; emoji?: string },
  ): Promise<GroupResult<Group>> {
    await this.schema;
    const name = input.name.trim().slice(0, 60);
    if (!name) return fail(400, "Group name is required.");
    const owned = await this.client.execute({
      sql: "SELECT COUNT(*) AS n FROM group_members WHERE user_id = ?",
      args: [userId],
    });
    if (Number(owned.rows[0]?.n ?? 0) >= MAX_GROUPS_PER_USER) {
      return fail(400, `You can be in at most ${MAX_GROUPS_PER_USER} groups.`);
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const emoji = [...(input.emoji ?? "").trim()].slice(0, 2).join("");
    await this.client.batch(
      [
        {
          sql: `INSERT INTO groups (id, name, emoji, color, owner_id, created_at) VALUES (?, ?, ?, '', ?, ?)`,
          args: [id, name, emoji, userId, now],
        },
        {
          sql: `INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'owner', ?)`,
          args: [id, userId, now],
        },
      ],
      "write",
    );
    await this.addActivity(id, userId, "group_created", "", name);
    const group = await this.getGroup(userId, id);
    return group ? { ok: true, value: group } : fail(500, "Could not create the group.");
  }

  async listGroups(userId: string): Promise<Group[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${GROUP_SELECT}
            FROM groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = ?
            ORDER BY g.created_at DESC`,
      args: [userId],
    });
    return result.rows.map(toGroup);
  }

  /** A group the user belongs to (null otherwise). */
  async getGroup(userId: string, groupId: string): Promise<Group | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${GROUP_SELECT}
            FROM groups g JOIN group_members m ON m.group_id = g.id AND m.user_id = ?
            WHERE g.id = ?`,
      args: [userId, groupId],
    });
    const row = result.rows[0];
    return row ? toGroup(row) : null;
  }

  async renameGroup(userId: string, groupId: string, name: string, emoji?: string): Promise<GroupResult> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole !== "owner") return fail(403, "Only the group owner can do that.");
    const clean = name.trim().slice(0, 60);
    if (!clean) return fail(400, "Group name is required.");
    await this.client.execute({
      sql: "UPDATE groups SET name = ?, emoji = ? WHERE id = ?",
      args: [clean, [...(emoji ?? group.emoji).trim()].slice(0, 2).join(""), groupId],
    });
    return { ok: true };
  }

  async deleteGroup(userId: string, groupId: string): Promise<GroupResult> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole !== "owner") return fail(403, "Only the group owner can do that.");
    const pending = await this.invitesOf(groupId);
    await this.client.batch(
      [
        { sql: "DELETE FROM group_members WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM group_invites WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM deck_shares WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM group_activity WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM group_messages WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM group_announcements WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM group_challenges WHERE group_id = ?", args: [groupId] },
        { sql: "DELETE FROM groups WHERE id = ?", args: [groupId] },
      ],
      "write",
    );
    await this.releaseInviteAllowlist(pending);
    return { ok: true };
  }

  // -- members -------------------------------------------------------------

  /** `known`: the user's own `getGroup` result, when the caller has it already (saves a query). */
  async listMembers(userId: string, groupId: string, known?: Group): Promise<Member[]> {
    const group = known ?? (await this.getGroup(userId, groupId));
    if (!group) return [];
    const result = await this.client.execute({
      sql: `SELECT m.user_id, m.role, m.joined_at, COALESCE(u.first_name, '') AS first_name, COALESCE(u.last_name, '') AS last_name,
                   COALESCE(NULLIF(u.display_name, ''), m.user_id) AS display_name,
                   COALESCE(u.avatar, '') AS avatar, COALESCE(u.level, '') AS level,
                   COALESCE(u.teacher, 0) AS teacher
            FROM group_members m LEFT JOIN users u ON u.email = m.user_id
            WHERE m.group_id = ?
            ORDER BY CASE m.role WHEN 'owner' THEN 0 WHEN 'moderator' THEN 1 ELSE 2 END,
                     display_name COLLATE NOCASE`,
      args: [groupId],
    });
    return result.rows.map((row) => ({
      userId: String(row.user_id),
      role: isRole(row.role) ? row.role : "member",
      joinedAt: String(row.joined_at),
      displayName: String(row.display_name),
      avatar: String(row.avatar),
      level: String(row.level),
      teacher: Number(row.teacher) === 1,
      fullName: group.iAmTeacher ? fullNameOf(row.first_name, row.last_name) : "",
    }));
  }

  async listInvites(userId: string, groupId: string, known?: Group): Promise<Invite[]> {
    if (!(known ?? (await this.getGroup(userId, groupId)))) return [];
    return this.invitesOf(groupId);
  }

  private async invitesOf(groupId: string): Promise<Invite[]> {
    const result = await this.client.execute({
      sql: "SELECT email, invited_by, created_at FROM group_invites WHERE group_id = ? ORDER BY created_at DESC",
      args: [groupId],
    });
    return result.rows.map((row) => ({
      email: String(row.email),
      invitedBy: String(row.invited_by),
      createdAt: String(row.created_at),
    }));
  }

  /**
   * After invites are gone (cancelled, or their group deleted): take the invited address off the
   * access list again when the invite created that entry and nothing else needs it.
   */
  private async releaseInviteAllowlist(invites: Invite[]): Promise<void> {
    if (invites.length === 0) return;
    // Three reads for all the addresses together, then one batch of deletes.
    const emails = [...new Set(invites.map((invite) => invite.email))];
    const marks = emails.map(() => "?").join(", ");
    const [entryRows, accountRows, inviteRows] = await Promise.all([
      this.client.execute({ sql: `SELECT email, added_by FROM allowed_emails WHERE email IN (${marks})`, args: emails }),
      this.client.execute({ sql: `SELECT email FROM users WHERE email IN (${marks})`, args: emails }),
      this.client.execute({ sql: `SELECT email, COUNT(*) AS n FROM group_invites WHERE email IN (${marks}) GROUP BY email`, args: emails }),
    ]);
    const addedBy = new Map(entryRows.rows.map((row) => [String(row.email), String(row.added_by)]));
    const accounts = new Set(accountRows.rows.map((row) => String(row.email)));
    const remaining = new Map(inviteRows.rows.map((row) => [String(row.email), Number(row.n ?? 0)]));
    const deletes: { sql: string; args: string[] }[] = [];
    for (const invite of invites) {
      const by = addedBy.get(invite.email);
      const entry = by === undefined ? null : { addedBy: by };
      const removable = inviteAllowlistRemovable({
        hasAccount: accounts.has(invite.email),
        otherInvites: remaining.get(invite.email) ?? 0,
        entry,
        invite,
      });
      if (removable) {
        deletes.push({ sql: "DELETE FROM allowed_emails WHERE email = ? AND added_by = ?", args: [invite.email, invite.invitedBy] });
      }
    }
    if (deletes.length > 0) await this.client.batch(deletes, "write");
  }

  /**
   * Invite by email. Existing users join at once; new people are added to the
   * access list and join the group when they create their password.
   */
  async invite(
    userId: string,
    groupId: string,
    rawEmail: string,
  ): Promise<GroupResult<{ joined: boolean }>> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole === "member") return fail(403, "Only the owner or a moderator can invite.");
    const email = normalizeEmail(rawEmail);
    if (!isEmail(email)) return fail(400, "That does not look like a valid email address.");

    const pending = await this.client.execute({
      sql: "SELECT COUNT(*) AS n FROM group_invites WHERE group_id = ?",
      args: [groupId],
    });
    if (group.memberCount + Number(pending.rows[0]?.n ?? 0) >= MAX_GROUP_SIZE) {
      return fail(400, `A group can have at most ${MAX_GROUP_SIZE} people.`);
    }
    const already = await this.client.execute({
      sql: "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?",
      args: [groupId, email],
    });
    if (already.rows.length > 0) return fail(400, "That person is already in the group.");

    const now = new Date().toISOString();
    const user = await this.client.execute({ sql: "SELECT 1 FROM users WHERE email = ?", args: [email] });
    if (user.rows.length > 0) {
      await this.client.execute({
        sql: "INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)",
        args: [groupId, email, now],
      });
      await this.addActivity(groupId, email, "member_joined");
      return { ok: true, value: { joined: true } };
    }
    await this.client.batch(
      [
        {
          sql: "INSERT OR IGNORE INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
          args: [email, now, userId],
        },
        {
          sql: "INSERT OR IGNORE INTO group_invites (group_id, email, invited_by, created_at) VALUES (?, ?, ?, ?)",
          args: [groupId, email, userId, now],
        },
      ],
      "write",
    );
    return { ok: true, value: { joined: false } };
  }

  async cancelInvite(userId: string, groupId: string, email: string): Promise<GroupResult> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole === "member") return fail(403, "Only the owner or a moderator can invite.");
    const target = normalizeEmail(email);
    const invite = (await this.invitesOf(groupId)).find((row) => row.email === target);
    await this.client.execute({
      sql: "DELETE FROM group_invites WHERE group_id = ? AND email = ?",
      args: [groupId, target],
    });
    if (invite) await this.releaseInviteAllowlist([invite]);
    return { ok: true };
  }

  /** Join every group the email was invited to (called after sign-in). */
  async acceptPendingInvites(email: string): Promise<number> {
    await this.schema;
    const invites = await this.client.execute({
      sql: "SELECT group_id FROM group_invites WHERE email = ?",
      args: [email],
    });
    if (invites.rows.length === 0) return 0;
    const now = new Date().toISOString();
    for (const row of invites.rows) {
      const groupId = String(row.group_id);
      await this.client.batch(
        [
          {
            sql: "INSERT OR IGNORE INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)",
            args: [groupId, email, now],
          },
          { sql: "DELETE FROM group_invites WHERE group_id = ? AND email = ?", args: [groupId, email] },
        ],
        "write",
      );
      await this.addActivity(groupId, email, "member_joined");
    }
    return invites.rows.length;
  }

  async leave(userId: string, groupId: string): Promise<GroupResult> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole === "owner") {
      return fail(400, "The owner cannot leave the group. Delete it or make someone else owner first.");
    }
    await this.removeMembership(groupId, userId);
    return { ok: true };
  }

  async removeMember(userId: string, groupId: string, memberId: string): Promise<GroupResult> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole === "member") return fail(403, "Only the owner or a moderator can do that.");
    const target = await this.client.execute({
      sql: "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?",
      args: [groupId, memberId],
    });
    const role = target.rows[0]?.role;
    if (!role) return fail(404, "That person is not in the group.");
    if (role === "owner") return fail(403, "The owner cannot be removed.");
    if (role === "moderator" && group.myRole !== "owner") {
      return fail(403, "Only the group owner can do that.");
    }
    await this.removeMembership(groupId, memberId);
    return { ok: true };
  }

  /**
   * Remove several members at once (the Personas selection). Every id is
   * checked on its own with the rules of `removeMember`; the caller themself
   * and the owner are never removed. Members cannot remove anybody.
   */
  async removeMembers(userId: string, groupId: string, memberIds: string[]): Promise<GroupResult<MemberBulkResult>> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole === "member") return fail(403, "Only the owner or a moderator can do that.");
    const roles = await this.client.execute({
      sql: "SELECT user_id, role FROM group_members WHERE group_id = ?",
      args: [groupId],
    });
    const roleOf = new Map(roles.rows.map((row) => [String(row.user_id), String(row.role)]));
    const value: MemberBulkResult = { done: [], skipped: [] };
    for (const id of memberIds) {
      const role = roleOf.get(id);
      if (!role || !isRole(role)) {
        value.skipped.push({ id, reason: id === userId ? "self" : "not-found" });
        continue;
      }
      const block = removalBlock(group.myRole, role, id === userId);
      if (block) value.skipped.push({ id, reason: block });
      else value.done.push(id);
    }
    // One write transaction for everyone removed.
    if (value.done.length > 0) await this.client.batch(value.done.flatMap((id) => this.removalStatements(groupId, id)), "write");
    return { ok: true, value };
  }

  /** Cancel several pending invitations (by email). Owner or moderator only. */
  async cancelInvites(userId: string, groupId: string, emails: string[]): Promise<GroupResult<MemberBulkResult>> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole === "member") return fail(403, "Only the owner or a moderator can invite.");
    const pending = new Map((await this.invitesOf(groupId)).map((invite) => [invite.email, invite]));
    const value: MemberBulkResult = { done: [], skipped: [] };
    const cancelled = new Map<string, Invite>();
    for (const raw of emails) {
      const email = normalizeEmail(raw);
      const invite = pending.get(email);
      if (!invite) {
        value.skipped.push({ id: raw, reason: "not-found" });
        continue;
      }
      cancelled.set(email, invite);
      value.done.push(raw);
    }
    if (cancelled.size > 0) {
      // One batch of deletes, then the access list is looked at once for all of them.
      await this.client.batch(
        [...cancelled.keys()].map((email) => ({ sql: "DELETE FROM group_invites WHERE group_id = ? AND email = ?", args: [groupId, email] })),
        "write",
      );
      await this.releaseInviteAllowlist([...cancelled.values()]);
    }
    return { ok: true, value };
  }

  /** Owner only: promote/demote moderators, or hand the group over. */
  async setRole(
    userId: string,
    groupId: string,
    memberId: string,
    role: GroupRole,
  ): Promise<GroupResult> {
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    if (group.myRole !== "owner") return fail(403, "Only the group owner can do that.");
    if (memberId === userId) return fail(400, "You already own this group.");
    const target = await this.client.execute({
      sql: "SELECT role FROM group_members WHERE group_id = ? AND user_id = ?",
      args: [groupId, memberId],
    });
    if (!target.rows[0]) return fail(404, "That person is not in the group.");
    if (role === "owner") {
      await this.client.batch(
        [
          {
            sql: "UPDATE group_members SET role = 'moderator' WHERE group_id = ? AND user_id = ?",
            args: [groupId, userId],
          },
          {
            sql: "UPDATE group_members SET role = 'owner' WHERE group_id = ? AND user_id = ?",
            args: [groupId, memberId],
          },
          { sql: "UPDATE groups SET owner_id = ? WHERE id = ?", args: [memberId, groupId] },
        ],
        "write",
      );
      return { ok: true };
    }
    await this.client.execute({
      sql: "UPDATE group_members SET role = ? WHERE group_id = ? AND user_id = ?",
      args: [role, groupId, memberId],
    });
    return { ok: true };
  }

  private removalStatements(groupId: string, memberId: string): { sql: string; args: string[] }[] {
    return [
      // Decks that member shared stay with the group only while they are in it.
      {
        sql: `DELETE FROM deck_shares WHERE group_id = ? AND deck_id IN
                (SELECT id FROM decks WHERE user_id = ?)`,
        args: [groupId, memberId],
      },
      {
        sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = ?",
        args: [groupId, memberId],
      },
    ];
  }

  private async removeMembership(groupId: string, memberId: string): Promise<void> {
    await this.client.batch(this.removalStatements(groupId, memberId), "write");
  }

  // -- sharing ---------------------------------------------------------------

  async shareDeck(
    userId: string,
    deckId: string,
    groupId: string,
    permission: SharePermission,
  ): Promise<GroupResult> {
    await this.schema;
    const group = await this.getGroup(userId, groupId);
    if (!group) return fail(404, "Group not found.");
    const deck = await this.client.execute({
      sql: "SELECT name FROM decks WHERE id = ? AND user_id = ?",
      args: [deckId, userId],
    });
    if (!deck.rows[0]) return fail(403, "Only the deck owner can share it.");
    const now = new Date().toISOString();
    const existing = await this.client.execute({
      sql: "SELECT 1 FROM deck_shares WHERE deck_id = ? AND group_id = ?",
      args: [deckId, groupId],
    });
    await this.client.execute({
      sql: `INSERT INTO deck_shares (deck_id, group_id, permission, shared_by, shared_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT (deck_id, group_id) DO UPDATE SET permission = excluded.permission`,
      args: [deckId, groupId, permission, userId, now],
    });
    if (existing.rows.length === 0) {
      await this.addActivity(groupId, userId, "deck_shared", deckId, String(deck.rows[0].name));
    }
    return { ok: true };
  }

  async unshareDeck(userId: string, deckId: string, groupId: string): Promise<GroupResult> {
    await this.schema;
    const deck = await this.client.execute({
      sql: "SELECT 1 FROM decks WHERE id = ? AND user_id = ?",
      args: [deckId, userId],
    });
    if (!deck.rows[0]) return fail(403, "Only the deck owner can share it.");
    await this.client.execute({
      sql: "DELETE FROM deck_shares WHERE deck_id = ? AND group_id = ?",
      args: [deckId, groupId],
    });
    return { ok: true };
  }

  /** The groups a deck is shared with (for the deck owner's share panel). */
  async listDeckShares(
    userId: string,
    deckId: string,
  ): Promise<{ groupId: string; name: string; emoji: string; permission: SharePermission }[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT s.group_id, g.name, g.emoji, s.permission
            FROM deck_shares s
            JOIN groups g ON g.id = s.group_id
            JOIN decks d ON d.id = s.deck_id AND d.user_id = ?
            WHERE s.deck_id = ?
            ORDER BY g.name COLLATE NOCASE`,
      args: [userId, deckId],
    });
    return result.rows.map((row) => ({
      groupId: String(row.group_id),
      name: String(row.name),
      emoji: String(row.emoji ?? ""),
      permission: isSharePermission(row.permission) ? row.permission : "view",
    }));
  }

  async listGroupDecks(userId: string, groupId: string, known?: Group): Promise<GroupDeck[]> {
    if (!(known ?? (await this.getGroup(userId, groupId)))) return [];
    const result = await this.client.execute({
      sql: `SELECT d.id, d.name, d.mode, d.emoji, d.color, d.description, d.user_id, s.permission, s.shared_at, s.featured, s.featured_note, s.due_at,
                   COALESCE(NULLIF(u.display_name, ''), d.user_id) AS owner_name,
                   COALESCE(u.avatar, '') AS owner_avatar,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count,
                   CASE WHEN d.user_id = ? OR ud.deck_id IS NOT NULL THEN 1 ELSE 0 END AS studying
            FROM deck_shares s
            JOIN decks d ON d.id = s.deck_id
            LEFT JOIN users u ON u.email = d.user_id
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE s.group_id = ?
            ORDER BY s.featured DESC, (s.due_at = ''), s.due_at, s.shared_at DESC`,
      args: [userId, userId, groupId],
    });
    return result.rows.map((row) => ({
      deckId: String(row.id),
      name: String(row.name),
      mode: String(row.mode),
      emoji: String(row.emoji ?? ""),
      color: isDeckColor(row.color) ? row.color : "",
      description: String(row.description ?? ""),
      ownerId: String(row.user_id),
      ownerName: String(row.owner_name),
      ownerAvatar: String(row.owner_avatar),
      permission: isSharePermission(row.permission) ? row.permission : "view",
      cardCount: Number(row.card_count ?? 0),
      studying: Number(row.studying ?? 0) === 1,
      sharedAt: String(row.shared_at),
      featured: Number(row.featured) === 1,
      featuredNote: String(row.featured_note ?? ""),
      dueAt: String(row.due_at ?? ""),
    }));
  }

  // -- activity ---------------------------------------------------------------

  async addActivity(
    groupId: string,
    userId: string,
    kind: string,
    refId = "",
    detail = "",
  ): Promise<void> {
    await this.schema;
    await this.client.execute({
      sql: `INSERT INTO group_activity (id, group_id, user_id, kind, ref_id, detail, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [crypto.randomUUID(), groupId, userId, kind, refId, detail.slice(0, 200), new Date().toISOString()],
    });
  }

  /** Record an activity in every group a deck is shared with (e.g. words added). */
  async addDeckActivity(deckId: string, userId: string, kind: string, detail: string): Promise<void> {
    await this.schema;
    const groups = await this.client.execute({
      sql: "SELECT group_id FROM deck_shares WHERE deck_id = ?",
      args: [deckId],
    });
    for (const row of groups.rows) {
      await this.addActivity(String(row.group_id), userId, kind, deckId, detail);
    }
  }

  async listActivity(userId: string, groupId: string, limit = 30, known?: Group): Promise<Activity[]> {
    if (!(known ?? (await this.getGroup(userId, groupId)))) return [];
    const result = await this.client.execute({
      sql: `SELECT a.id, a.user_id, a.kind, a.ref_id, a.detail, a.created_at,
                   COALESCE(NULLIF(u.display_name, ''), a.user_id) AS display_name,
                   COALESCE(u.avatar, '') AS avatar
            FROM group_activity a LEFT JOIN users u ON u.email = a.user_id
            WHERE a.group_id = ?
            ORDER BY a.created_at DESC
            LIMIT ?`,
      args: [groupId, Math.max(1, Math.min(100, limit))],
    });
    return result.rows.map((row) => ({
      id: String(row.id),
      userId: String(row.user_id),
      displayName: String(row.display_name),
      avatar: String(row.avatar),
      kind: String(row.kind),
      refId: String(row.ref_id),
      detail: String(row.detail),
      createdAt: String(row.created_at),
    }));
  }
}

let singleton: GroupRepo | null = null;

export function getGroups(): GroupRepo {
  singleton ??= new GroupRepo();
  return singleton;
}
