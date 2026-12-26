/**
 * Study sessions in progress, kept on the server so a round started on the
 * phone can be continued on the desktop. A session is saved after every
 * answer (same id as the round), is "unfinished" until `finished_at` is set,
 * and every method is scoped to the user: nobody can read or touch another
 * user's sessions.
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { isGameMode, type GameMode } from "./games";
import { type LearntLang, isLearntLang, learntSql } from "./lang";
import { isStudySize } from "./nav";

export const MAX_UNFINISHED = 5;
export const EXPIRE_DAYS = 14;
const MAX_CARDS = 50;
const DAY_MS = 86_400_000;

export interface SessionStats {
  correct: number;
  answered: number;
  combo: number;
  bestCombo: number;
  newLearned: number;
  genderErrors: number;
  xp: number;
}

export interface StudySessionInput {
  id: string;
  /** [] = every deck. */
  deckIds: string[];
  mode: GameMode;
  size: number;
  cardIds: string[];
  /** Cards already answered (the next one is `cardIds[position]`). */
  position: number;
  stats: SessionStats;
  startedAt: string;
}

export interface StudySession extends StudySessionInput {
  updatedAt: string;
  /** The language of its cards. */
  lang: LearntLang;
}

/** SQL: a session with the language of its first card. */
const SESSION_SELECT = `s.*, (SELECT ${learntSql("d.mode")} FROM cards c JOIN decks d ON d.id = c.deck_id WHERE c.id = json_extract(s.card_ids, '$[0]')) AS lang`;

const int = (value: unknown, max = 100_000) => Math.max(0, Math.min(max, Math.round(Number(value) || 0)));

export function cleanStats(raw: unknown): SessionStats {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    correct: int(r.correct),
    answered: int(r.answered),
    combo: int(r.combo),
    bestCombo: int(r.bestCombo),
    newLearned: int(r.newLearned),
    genderErrors: int(r.genderErrors),
    xp: int(r.xp),
  };
}

/** Validate untrusted input; null when it is not a usable session. */
export function cleanSessionInput(raw: unknown, now: Date): StudySessionInput | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const id = typeof r.id === "string" ? r.id : "";
  if (!/^[0-9a-f-]{16,64}$/i.test(id) || !isGameMode(r.mode)) return null;
  const strings = (value: unknown, max: number) =>
    Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && v.length > 0 && v.length <= 64).slice(0, max) : [];
  const cardIds = strings(r.cardIds, MAX_CARDS);
  if (cardIds.length === 0) return null;
  const started = typeof r.startedAt === "string" ? Date.parse(r.startedAt) : NaN;
  return {
    id,
    deckIds: strings(r.deckIds, 1),
    mode: r.mode,
    size: isStudySize(Number(r.size)) ? Number(r.size) : 10,
    cardIds,
    position: Math.min(int(r.position), cardIds.length),
    stats: cleanStats(r.stats),
    startedAt: new Date(Number.isNaN(started) || started > now.getTime() ? now.getTime() : started).toISOString(),
  };
}

export class StudySessionStore {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  /** Create or update one of the user's unfinished sessions; false when `id` belongs to someone else or is finished. */
  async save(userId: string, input: StudySessionInput, now: Date = new Date()): Promise<boolean> {
    await this.schema;
    const stamp = now.toISOString();
    // One write transaction: the upsert plus the housekeeping (expired ones go, only the 5 most
    // recent unfinished stay). A save that arrives late (lower position than the stored one) keeps
    // the newer position and stats instead of moving the session backwards.
    const [saved] = await this.client.batch(
      [
        {
          sql: `INSERT INTO study_sessions (id, user_id, deck_ids, mode, size, card_ids, position, stats, started_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                  stats = CASE WHEN excluded.position >= study_sessions.position THEN excluded.stats ELSE study_sessions.stats END,
                  updated_at = CASE WHEN excluded.position >= study_sessions.position THEN excluded.updated_at ELSE study_sessions.updated_at END,
                  position = MAX(excluded.position, study_sessions.position)
                WHERE study_sessions.user_id = excluded.user_id AND study_sessions.finished_at = ''`,
          args: [input.id, userId, JSON.stringify(input.deckIds), input.mode, input.size, JSON.stringify(input.cardIds), input.position, JSON.stringify(input.stats), input.startedAt, stamp],
        },
        { sql: "DELETE FROM study_sessions WHERE user_id = ? AND updated_at < ?", args: [userId, new Date(now.getTime() - EXPIRE_DAYS * DAY_MS).toISOString()] },
        {
          sql: `DELETE FROM study_sessions WHERE user_id = ? AND finished_at = '' AND id NOT IN
                (SELECT id FROM study_sessions WHERE user_id = ? AND finished_at = '' ORDER BY updated_at DESC, id LIMIT ?)`,
          args: [userId, userId, MAX_UNFINISHED],
        },
      ],
      "write",
    );
    if (saved.rowsAffected === 0) return false;
    return true;
  }

  private toSession(row: Record<string, unknown>): StudySession {
    const parse = (value: unknown): unknown => {
      try {
        return JSON.parse(String(value));
      } catch {
        return null;
      }
    };
    return {
      id: String(row.id),
      deckIds: (parse(row.deck_ids) as string[]) ?? [],
      mode: isGameMode(row.mode) ? row.mode : "mix",
      size: Number(row.size),
      cardIds: (parse(row.card_ids) as string[]) ?? [],
      position: Number(row.position),
      stats: cleanStats(parse(row.stats)),
      startedAt: String(row.started_at),
      updatedAt: String(row.updated_at),
      lang: isLearntLang(row.lang) ? row.lang : "fr",
    };
  }

  /** One unfinished, unexpired session of this user. */
  async get(userId: string, id: string, now: Date = new Date()): Promise<StudySession | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${SESSION_SELECT} FROM study_sessions s WHERE id = ? AND user_id = ? AND finished_at = '' AND updated_at >= ?`,
      args: [id, userId, new Date(now.getTime() - EXPIRE_DAYS * DAY_MS).toISOString()],
    });
    return result.rows[0] ? this.toSession(result.rows[0]) : null;
  }

  /** Unfinished, unexpired sessions, newest first. */
  async listUnfinished(userId: string, now: Date = new Date()): Promise<StudySession[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${SESSION_SELECT} FROM study_sessions s WHERE user_id = ? AND finished_at = '' AND updated_at >= ? ORDER BY updated_at DESC LIMIT ?`,
      args: [userId, new Date(now.getTime() - EXPIRE_DAYS * DAY_MS).toISOString(), MAX_UNFINISHED],
    });
    return result.rows.map((row) => this.toSession(row));
  }

  async finish(userId: string, id: string, now: Date = new Date()): Promise<void> {
    await this.schema;
    await this.client.execute({ sql: "UPDATE study_sessions SET finished_at = ? WHERE id = ? AND user_id = ? AND finished_at = ''", args: [now.toISOString(), id, userId] });
  }

  async discard(userId: string, id: string): Promise<void> {
    await this.schema;
    await this.client.execute({ sql: "DELETE FROM study_sessions WHERE id = ? AND user_id = ? AND finished_at = ''", args: [id, userId] });
  }
}

let singleton: StudySessionStore | null = null;

export function getStudySessions(): StudySessionStore {
  singleton ??= new StudySessionStore();
  return singleton;
}
