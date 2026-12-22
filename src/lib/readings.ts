/** Mini readings generated (once) from words the learner already studies. */

import type { Client } from "@libsql/client";
import { type Reading, generateReading } from "./ai";
import { ensureSchema, getDb } from "./db";
import { isMode, otherLang } from "./lang";

export interface StoredReading extends Reading {
  id: string;
  createdAt: string;
  /** When the learner saved it; "" = not saved (only the latest unsaved ones are listed). */
  savedAt: string;
}

/** Unsaved readings shown on the page; saved ones are always listed. */
export const RECENT_READINGS = 10;
/** Upper bound on saved readings listed, so the page stays light. */
export const MAX_SAVED_READINGS = 200;

function toReading(row: Record<string, unknown>): StoredReading[] {
  try {
    const sentences = JSON.parse(String(row.body)) as Reading["sentences"];
    return [{ id: String(row.id), title: String(row.title), sentences, createdAt: String(row.created_at), savedAt: String(row.saved_at ?? "") }];
  } catch {
    return [];
  }
}

export class ReadingRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  /** The learner's saved readings (newest saved first) and their latest unsaved ones. */
  async list(userId: string, recent = RECENT_READINGS): Promise<{ saved: StoredReading[]; recent: StoredReading[] }> {
    await this.schema;
    const [saved, latest] = await Promise.all([
      this.client.execute({
        sql: "SELECT id, title, body, created_at, saved_at FROM readings WHERE user_id = ? AND saved_at != '' ORDER BY saved_at DESC LIMIT ?",
        args: [userId, MAX_SAVED_READINGS],
      }),
      this.client.execute({
        sql: "SELECT id, title, body, created_at, saved_at FROM readings WHERE user_id = ? AND saved_at = '' ORDER BY created_at DESC LIMIT ?",
        args: [userId, recent],
      }),
    ]);
    return {
      saved: saved.rows.flatMap((row) => toReading(row as Record<string, unknown>)),
      recent: latest.rows.flatMap((row) => toReading(row as Record<string, unknown>)),
    };
  }

  /** Save or unsave one of the learner's own readings. False when it is not theirs. */
  async setSaved(userId: string, id: string, saved: boolean, now = new Date()): Promise<boolean> {
    await this.schema;
    const result = await this.client.execute({
      sql: "UPDATE readings SET saved_at = ? WHERE id = ? AND user_id = ?",
      args: [saved ? now.toISOString() : "", id, userId],
    });
    return Number(result.rowsAffected) === 1;
  }

  /** Delete one of the learner's own readings. False when it is not theirs. */
  async remove(userId: string, id: string): Promise<boolean> {
    await this.schema;
    const result = await this.client.execute({ sql: "DELETE FROM readings WHERE id = ? AND user_id = ?", args: [id, userId] });
    return Number(result.rowsAffected) === 1;
  }

  /**
   * French words the user knows (studied at least once) and a couple of new ones, plus the
   * language the translations are written in (English when most words come from English decks).
   */
  async vocabulary(userId: string): Promise<{ known: string[]; fresh: string[]; other: "es" | "en" }> {
    await this.schema;
    const rows = await this.client.execute({
      sql: `SELECT CASE WHEN d.mode IN ('esfr', 'enfr') THEN c.answer ELSE c.text END AS fr, d.mode AS mode,
                   CASE WHEN p.card_id IS NULL THEN 0 ELSE 1 END AS known
            FROM cards c
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            LEFT JOIN card_progress p ON p.card_id = c.id AND p.user_id = ?
            WHERE (d.user_id = ? AND d.archived_at IS NULL)
               OR (d.user_id <> ? AND ud.deck_id IS NOT NULL AND EXISTS (SELECT 1 FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id WHERE s.deck_id = d.id AND m.user_id = ?))
            ORDER BY RANDOM() LIMIT 200`,
      args: [userId, userId, userId, userId, userId],
    });
    const known = rows.rows.filter((r) => Number(r.known) === 1).map((r) => String(r.fr));
    const fresh = rows.rows.filter((r) => Number(r.known) === 0).map((r) => String(r.fr));
    const english = rows.rows.filter((r) => isMode(r.mode) && otherLang(r.mode) === "en").length;
    const other: "es" | "en" = english * 2 > rows.rows.length ? "en" : "es";
    return { known: known.slice(0, 40), fresh: fresh.slice(0, 2), other };
  }

  async create(userId: string): Promise<StoredReading | "no-words" | null> {
    const { known, fresh, other } = await this.vocabulary(userId);
    if (known.length < 5) return "no-words";
    const reading = await generateReading(known, fresh, other);
    if (!reading) return null;
    const stored: StoredReading = { ...reading, id: crypto.randomUUID(), createdAt: new Date().toISOString(), savedAt: "" };
    await this.client.execute({
      sql: "INSERT INTO readings (id, user_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)",
      args: [stored.id, userId, stored.title, JSON.stringify(stored.sentences), stored.createdAt],
    });
    return stored;
  }
}

let singleton: ReadingRepo | null = null;

export function getReadings(): ReadingRepo {
  singleton ??= new ReadingRepo();
  return singleton;
}
