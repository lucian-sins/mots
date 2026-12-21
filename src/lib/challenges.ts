/** Class challenges: the same cards for every member of a group. */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { type Group, GroupRepo } from "./groups";

export interface Challenge {
  id: string;
  groupId: string;
  createdBy: string;
  title: string;
  cardIds: string[];
  gameMode: string;
  createdAt: string;
}

export class ChallengeRepo {
  private readonly schema: Promise<void>;
  private readonly groups: GroupRepo;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
    this.groups = new GroupRepo(client);
  }

  /** Create a challenge from 10 random cards of the decks shared with the group. */
  async create(userId: string, groupId: string, title: string): Promise<Challenge | null> {
    await this.schema;
    const group = await this.groups.getGroup(userId, groupId);
    if (!group || group.myRole === "member") return null;
    const cards = await this.client.execute({
      sql: `SELECT c.id FROM cards c JOIN deck_shares s ON s.deck_id = c.deck_id
            WHERE s.group_id = ? ORDER BY RANDOM() LIMIT 10`,
      args: [groupId],
    });
    if (cards.rows.length < 3) return null;
    const challenge: Challenge = {
      id: crypto.randomUUID(),
      groupId,
      createdBy: userId,
      title: title.trim().slice(0, 80) || "Reto",
      cardIds: cards.rows.map((r) => String(r.id)),
      gameMode: "mix",
      createdAt: new Date().toISOString(),
    };
    await this.client.execute({
      sql: `INSERT INTO group_challenges (id, group_id, created_by, title, card_ids, game_mode, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [challenge.id, groupId, userId, challenge.title, JSON.stringify(challenge.cardIds), "mix", challenge.createdAt],
    });
    await this.groups.addActivity(groupId, userId, "challenge_created", challenge.id, challenge.title);
    return challenge;
  }

  /** A challenge of a group the user belongs to. */
  async get(userId: string, id: string): Promise<Challenge | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ch.* FROM group_challenges ch
            JOIN group_members m ON m.group_id = ch.group_id AND m.user_id = ?
            WHERE ch.id = ?`,
      args: [userId, id],
    });
    const row = result.rows[0];
    return row ? this.toChallenge(row) : null;
  }

  async list(userId: string, groupId: string, limit = 5, known?: Group): Promise<Challenge[]> {
    await this.schema;
    if (!(known ?? (await this.groups.getGroup(userId, groupId)))) return [];
    const result = await this.client.execute({
      sql: "SELECT * FROM group_challenges WHERE group_id = ? ORDER BY created_at DESC LIMIT ?",
      args: [groupId, limit],
    });
    return result.rows.map((row) => this.toChallenge(row));
  }

  private toChallenge(row: Record<string, unknown>): Challenge {
    let cardIds: string[] = [];
    try {
      cardIds = JSON.parse(String(row.card_ids));
    } catch {
      cardIds = [];
    }
    return {
      id: String(row.id),
      groupId: String(row.group_id),
      createdBy: String(row.created_by),
      title: String(row.title),
      cardIds,
      gameMode: String(row.game_mode),
      createdAt: String(row.created_at),
    };
  }
}

let singleton: ChallengeRepo | null = null;

export function getChallenges(): ChallengeRepo {
  singleton ??= new ChallengeRepo();
  return singleton;
}
