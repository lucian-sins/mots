/** Group chat: messages, "word of the day" and the /reto command. */

import type { Client } from "@libsql/client";
import { bumpCounter } from "./cache";
import { userKey } from "./user-key";
import { ChallengeRepo } from "./challenges";
import { ensureSchema, getDb } from "./db";
import { GroupRepo } from "./groups";
import { type Mode, frenchIsSource, isMode } from "./lang";

export const SYSTEM_USER = "mots";
export const MAX_MESSAGE = 1000;

export interface Message {
  id: string;
  userId: string;
  body: string;
  kind: "text" | "word" | "challenge";
  refId: string;
  createdAt: string;
}

/** A message as sent to browsers: the author is an opaque key, never an email ("mots" stays as is). */
export function toPublicMessage(message: Message): Message {
  return message.userId === SYSTEM_USER ? message : { ...message, userId: userKey(message.userId) };
}

export interface ChatBulkResult {
  done: string[];
  skipped: { id: string; reason: "not-found" | "forbidden" }[];
}

export type ChatResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string };

export class ChatRepo {
  private readonly schema: Promise<void>;
  private readonly groups: GroupRepo;
  private readonly challenges: ChallengeRepo;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
    this.groups = new GroupRepo(client);
    this.challenges = new ChallengeRepo(client);
  }

  private toMessage(row: Record<string, unknown>): Message {
    const kind = row.kind === "word" || row.kind === "challenge" ? row.kind : "text";
    return {
      id: String(row.id),
      userId: String(row.user_id),
      body: String(row.body),
      kind,
      refId: String(row.ref_id ?? ""),
      createdAt: String(row.created_at),
    };
  }

  async list(userId: string, groupId: string, after = "", limit = 60): Promise<ChatResult<Message[]>> {
    await this.schema;
    if (!(await this.groups.getGroup(userId, groupId))) return { ok: false, status: 404, error: "Group not found." };
    if (!after) await this.ensureWordOfDay(groupId);
    const result = after
      ? await this.client.execute({
          sql: `SELECT * FROM group_messages WHERE group_id = ? AND deleted_at = '' AND created_at > ?
                ORDER BY created_at ASC LIMIT ?`,
          args: [groupId, after, limit],
        })
      : await this.client.execute({
          sql: `SELECT * FROM (SELECT * FROM group_messages WHERE group_id = ? AND deleted_at = ''
                ORDER BY created_at DESC LIMIT ?) ORDER BY created_at ASC`,
          args: [groupId, limit],
        });
    return { ok: true, value: result.rows.map((row) => this.toMessage(row)) };
  }

  async post(userId: string, groupId: string, rawBody: string): Promise<ChatResult<Message>> {
    await this.schema;
    const group = await this.groups.getGroup(userId, groupId);
    if (!group) return { ok: false, status: 404, error: "Group not found." };
    const body = rawBody.replace(/\s+$/g, "").slice(0, MAX_MESSAGE);
    if (!body.trim()) return { ok: false, status: 400, error: "Nothing to add." };
    const minute = new Date().toISOString().slice(0, 16);
    if ((await bumpCounter(`chat:${userId}:${minute}`, 120, this.client)) > 20) {
      return { ok: false, status: 429, error: "Too many messages. Wait a moment." };
    }
    if (body.trim().toLowerCase().startsWith("/reto")) {
      const title = body.trim().slice(5).trim();
      const challenge = await this.challenges.create(userId, groupId, title || "Reto");
      if (!challenge) return { ok: false, status: 400, error: "Only the owner or a moderator can start a challenge, and the group needs shared words." };
      return this.insert(groupId, userId, challenge.title, "challenge", challenge.id);
    }
    return this.insert(groupId, userId, body, "text", "");
  }

  async remove(userId: string, groupId: string, messageId: string): Promise<ChatResult<null>> {
    await this.schema;
    const group = await this.groups.getGroup(userId, groupId);
    if (!group) return { ok: false, status: 404, error: "Group not found." };
    const result = await this.client.execute({
      sql: "SELECT user_id FROM group_messages WHERE id = ? AND group_id = ?",
      args: [messageId, groupId],
    });
    const author = result.rows[0]?.user_id;
    if (!author) return { ok: false, status: 404, error: "Unknown action." };
    if (author !== userId && group.myRole === "member") {
      return { ok: false, status: 403, error: "Only the owner or a moderator can do that." };
    }
    await this.client.execute({
      sql: "UPDATE group_messages SET deleted_at = ? WHERE id = ?",
      args: [new Date().toISOString(), messageId],
    });
    return { ok: true, value: null };
  }

  /**
   * Delete several messages at once (the chat selection). Same rule as `remove`
   * for each one: authors delete their own, the owner and moderators any.
   */
  async removeMany(userId: string, groupId: string, messageIds: string[]): Promise<ChatResult<ChatBulkResult>> {
    await this.schema;
    const group = await this.groups.getGroup(userId, groupId);
    if (!group) return { ok: false, status: 404, error: "Group not found." };
    const wanted = [...new Set(messageIds)];
    const value: ChatBulkResult = { done: [], skipped: [] };
    if (wanted.length === 0) return { ok: true, value };
    const found = await this.client.execute({
      sql: `SELECT id, user_id FROM group_messages
            WHERE group_id = ? AND deleted_at = '' AND id IN (${wanted.map(() => "?").join(", ")})`,
      args: [groupId, ...wanted],
    });
    const authorOf = new Map(found.rows.map((row) => [String(row.id), String(row.user_id)]));
    for (const id of wanted) {
      const author = authorOf.get(id);
      if (author === undefined) value.skipped.push({ id, reason: "not-found" });
      else if (author !== userId && group.myRole === "member") value.skipped.push({ id, reason: "forbidden" });
      else value.done.push(id);
    }
    if (value.done.length > 0) {
      await this.client.execute({
        sql: `UPDATE group_messages SET deleted_at = ? WHERE group_id = ? AND id IN (${value.done.map(() => "?").join(", ")})`,
        args: [new Date().toISOString(), groupId, ...value.done],
      });
    }
    return { ok: true, value };
  }

  private async insert(groupId: string, userId: string, body: string, kind: Message["kind"], refId: string): Promise<ChatResult<Message>> {
    const message: Message = {
      id: crypto.randomUUID(),
      userId,
      body,
      kind,
      refId,
      createdAt: new Date().toISOString(),
    };
    await this.client.execute({
      sql: `INSERT INTO group_messages (id, group_id, user_id, body, kind, ref_id, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [message.id, groupId, userId, body, kind, refId, message.createdAt],
    });
    return { ok: true, value: message };
  }

  /** Post today's "word of the day" (a random shared card) once per group per day. */
  private async ensureWordOfDay(groupId: string): Promise<void> {
    const today = new Date().toISOString().slice(0, 10);
    const exists = await this.client.execute({
      sql: "SELECT 1 FROM group_messages WHERE group_id = ? AND kind = 'word' AND deleted_at = '' AND created_at >= ? LIMIT 1",
      args: [groupId, `${today}T00:00:00.000Z`],
    });
    if (exists.rows.length > 0) return;
    const card = await this.client.execute({
      sql: `SELECT c.id, c.text, c.answer, d.mode FROM cards c
            JOIN deck_shares s ON s.deck_id = c.deck_id JOIN decks d ON d.id = c.deck_id
            WHERE s.group_id = ? ORDER BY RANDOM() LIMIT 1`,
      args: [groupId],
    });
    const row = card.rows[0];
    if (!row) return;
    const frenchFirst = isMode(row.mode) ? frenchIsSource(row.mode as Mode) : true;
    const fr = frenchFirst ? String(row.text) : String(row.answer);
    const es = frenchFirst ? String(row.answer) : String(row.text);
    await this.insert(groupId, SYSTEM_USER, `${fr} — ${es}`, "word", String(row.id));
  }
}

let singleton: ChatRepo | null = null;

export function getChat(): ChatRepo {
  singleton ??= new ChatRepo();
  return singleton;
}
