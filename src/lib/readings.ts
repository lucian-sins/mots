/** Mini readings generated (once) from the words of one deck the learner studies. */

import type { Client } from "@libsql/client";
import {
  READING_FOCI,
  READING_LEVELS,
  type Reading,
  type ReadingFocus,
  type ReadingLevel,
  generateReading,
} from "./ai";
import { stripLeadingArticle } from "./articles";
import { DeckRepo, type Deck } from "./decks";
import { ensureSchema, getDb } from "./db";
import { foldForSearch } from "./fold";
import { frenchSide } from "./headword";
import { type LearntLang, isLearntLang, learntLang, otherLang } from "./lang";

export { READING_FOCI, READING_LEVELS };
export type { ReadingFocus, ReadingLevel };

/** Words of a deck the learner must have studied (any review) before it is offered. */
export const MIN_STUDIED_WORDS = 5;
const MAX_KNOWN_WORDS = 40;
const MAX_NEW_WORDS = 2;

export interface UsedCard {
  word: string;
  form: string;
  cardId: string;
}

export interface StoredReading extends Reading {
  id: string;
  /** The language it is written in. */
  lang: LearntLang;
  createdAt: string;
  /** When the learner saved it; "" = not saved (only the latest unsaved ones are listed). */
  savedAt: string;
  /** "" for readings made before decks were chosen. */
  deckId: string;
  /** "" when the deck is gone (or for old readings). */
  deckName: string;
  focus: string;
  level: string;
  used: (UsedCard & { known: boolean })[];
  /** deckWords = distinct deck words used; known = how many of them the learner knows now. */
  stats: { deckWords: number; known: number };
}

export interface DeckOption {
  id: string;
  /** The language it teaches. */
  lang: LearntLang;
  name: string;
  emoji: string;
  color: string;
  cover: string;
  studied: number;
  known: number;
  eligible: boolean;
}

/** Unsaved readings shown on the page; saved ones are always listed. */
export const RECENT_READINGS = 10;
/** Upper bound on saved readings listed, so the page stays light. */
export const MAX_SAVED_READINGS = 200;

export function isReadingFocus(value: unknown): value is ReadingFocus {
  return typeof value === "string" && (READING_FOCI as readonly string[]).includes(value);
}

export function isReadingLevel(value: unknown): value is ReadingLevel {
  return typeof value === "string" && (READING_LEVELS as readonly string[]).includes(value);
}

/**
 * KNOWN RULE: a card is "known" when the learner has at least one successful answer on it, i.e. a
 * `review_logs` row for that user and card with rating >= 3 (1 again, 2 hard, 3 good, 4 easy).
 * Study and every game record answers through StudyService.recordReview into review_logs, so this
 * covers all of them; nothing else stores answers.
 * "Studied" = any review_logs row or a card_progress row.
 */
const KNOWN_SQL = "EXISTS (SELECT 1 FROM review_logs r WHERE r.user_id = ? AND r.card_id = c.id AND r.rating >= 3)";
const STUDIED_SQL = `(EXISTS (SELECT 1 FROM review_logs r2 WHERE r2.user_id = ? AND r2.card_id = c.id)
  OR EXISTS (SELECT 1 FROM card_progress p WHERE p.user_id = ? AND p.card_id = c.id))`;

function parseUsed(raw: unknown): UsedCard[] {
  try {
    const list = JSON.parse(String(raw ?? "[]")) as unknown;
    if (!Array.isArray(list)) return [];
    return list.flatMap((item) => {
      const e = (item ?? {}) as Record<string, unknown>;
      return typeof e.word === "string" && typeof e.form === "string" && typeof e.cardId === "string"
        ? [{ word: e.word, form: e.form, cardId: e.cardId }]
        : [];
    });
  } catch {
    return [];
  }
}

function toReading(row: Record<string, unknown>): StoredReading[] {
  try {
    const sentences = JSON.parse(String(row.body)) as Reading["sentences"];
    return [
      {
        id: String(row.id),
        lang: isLearntLang(row.lang) ? row.lang : "fr",
        title: String(row.title),
        sentences,
        createdAt: String(row.created_at),
        savedAt: String(row.saved_at ?? ""),
        deckId: String(row.deck_id ?? ""),
        deckName: "",
        focus: String(row.focus ?? ""),
        level: String(row.level ?? ""),
        used: parseUsed(row.used).map((u) => ({ ...u, known: false })),
        stats: { deckWords: 0, known: 0 },
      },
    ];
  } catch {
    return [];
  }
}

const READING_COLUMNS = "id, lang, title, body, created_at, saved_at, deck_id, focus, level, used";

export class ReadingRepo {
  private readonly schema: Promise<void>;
  private readonly decks: DeckRepo;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
    this.decks = new DeckRepo(client);
  }

  /** The learner's saved readings in a language (newest saved first) and their latest unsaved ones. */
  async list(userId: string, recent = RECENT_READINGS, lang: LearntLang = "fr"): Promise<{ saved: StoredReading[]; recent: StoredReading[] }> {
    await this.schema;
    const [saved, latest] = await Promise.all([
      this.client.execute({
        sql: `SELECT ${READING_COLUMNS} FROM readings WHERE user_id = ? AND lang = ? AND saved_at != '' ORDER BY saved_at DESC LIMIT ?`,
        args: [userId, lang, MAX_SAVED_READINGS],
      }),
      this.client.execute({
        sql: `SELECT ${READING_COLUMNS} FROM readings WHERE user_id = ? AND lang = ? AND saved_at = '' ORDER BY created_at DESC LIMIT ?`,
        args: [userId, lang, recent],
      }),
    ]);
    const result = {
      saved: saved.rows.flatMap((row) => toReading(row as Record<string, unknown>)),
      recent: latest.rows.flatMap((row) => toReading(row as Record<string, unknown>)),
    };
    const all = [...result.saved, ...result.recent];
    const [knownIds, names] = await Promise.all([
      this.knownCardIds(userId, all.flatMap((r) => r.used.map((u) => u.cardId))),
      this.deckNames([...new Set(all.map((r) => r.deckId).filter(Boolean))]),
    ]);
    for (const reading of all) {
      reading.deckName = names.get(reading.deckId) ?? "";
      for (const u of reading.used) u.known = knownIds.has(u.cardId);
      const cards = new Map(reading.used.map((u) => [u.cardId, u.known]));
      reading.stats = { deckWords: cards.size, known: [...cards.values()].filter(Boolean).length };
    }
    return result;
  }

  /** Which of these cards the learner knows (see KNOWN RULE above). */
  private async knownCardIds(userId: string, cardIds: string[]): Promise<Set<string>> {
    const unique = [...new Set(cardIds)];
    const known = new Set<string>();
    for (let i = 0; i < unique.length; i += 400) {
      const chunk = unique.slice(i, i + 400);
      const rows = await this.client.execute({
        sql: `SELECT DISTINCT card_id FROM review_logs WHERE user_id = ? AND rating >= 3 AND card_id IN (${chunk.map(() => "?").join(",")})`,
        args: [userId, ...chunk],
      });
      for (const row of rows.rows) known.add(String(row.card_id));
    }
    return known;
  }

  private async deckNames(ids: string[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    if (ids.length === 0) return names;
    const rows = await this.client.execute({
      sql: `SELECT id, name FROM decks WHERE id IN (${ids.map(() => "?").join(",")})`,
      args: ids,
    });
    for (const row of rows.rows) names.set(String(row.id), String(row.name));
    return names;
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

  /** Every deck the learner can study, with how many of its words they studied / know. */
  async deckOptions(userId: string): Promise<DeckOption[]> {
    await this.schema;
    const decks = await this.decks.listStudyDecks(userId);
    if (decks.length === 0) return [];
    const counts = new Map<string, { studied: number; known: number }>();
    const rows = await this.client.execute({
      sql: `SELECT c.deck_id AS deck_id,
                   SUM(CASE WHEN ${STUDIED_SQL} THEN 1 ELSE 0 END) AS studied,
                   SUM(CASE WHEN ${KNOWN_SQL} THEN 1 ELSE 0 END) AS known
            FROM cards c WHERE c.deck_id IN (${decks.map(() => "?").join(",")}) GROUP BY c.deck_id`,
      args: [userId, userId, userId, ...decks.map((d) => d.id)],
    });
    for (const row of rows.rows) counts.set(String(row.deck_id), { studied: Number(row.studied ?? 0), known: Number(row.known ?? 0) });
    return decks.map((deck) => {
      const c = counts.get(deck.id) ?? { studied: 0, known: 0 };
      return {
        id: deck.id,
        lang: learntLang(deck.mode),
        name: deck.name,
        emoji: deck.emoji,
        color: deck.color,
        cover: deck.cover,
        studied: c.studied,
        known: c.known,
        eligible: c.studied >= MIN_STUDIED_WORDS,
      };
    });
  }

  /**
   * The deck's bare words: up to 40 the learner studied (known ones first) and up to 2
   * not studied yet, each with its card id.
   */
  private async deckVocabulary(userId: string, deck: Deck): Promise<{ known: UsedCardWord[]; fresh: UsedCardWord[] }> {
    const rows = await this.client.execute({
      sql: `SELECT c.id AS id, c.text AS text, c.answer AS answer,
                   CASE WHEN ${KNOWN_SQL} THEN 2 WHEN ${STUDIED_SQL} THEN 1 ELSE 0 END AS level
            FROM cards c WHERE c.deck_id = ? ORDER BY RANDOM()`,
      args: [userId, userId, userId, deck.id],
    });
    const seen = new Set<string>();
    const studied: (UsedCardWord & { level: number })[] = [];
    const fresh: UsedCardWord[] = [];
    for (const row of rows.rows) {
      const word = stripLeadingArticle(frenchSide({ text: String(row.text), answer: String(row.answer) }, deck.mode), learntLang(deck.mode)).word;
      const key = foldForSearch(word);
      if (!word || seen.has(key)) continue;
      seen.add(key);
      const level = Number(row.level);
      if (level === 0) fresh.push({ word, cardId: String(row.id) });
      else studied.push({ word, cardId: String(row.id), level });
    }
    studied.sort((a, b) => b.level - a.level);
    return { known: studied.slice(0, MAX_KNOWN_WORDS), fresh: fresh.slice(0, MAX_NEW_WORDS) };
  }

  /**
   * Generates a reading from one deck the learner studies. "no-deck" when the deck does not exist
   * or is not theirs to study, "no-words" when they studied fewer than 5 of its words, null when
   * the AI did not answer.
   */
  async create(
    userId: string,
    input: { deckId: string; focus?: ReadingFocus; level?: ReadingLevel },
  ): Promise<StoredReading | "no-deck" | "no-words" | null> {
    await this.schema;
    const deck = (await this.decks.listStudyDecks(userId)).find((d) => d.id === input.deckId);
    if (!deck) return "no-deck";
    const lang = learntLang(deck.mode);
    const focus = input.focus ?? "mix";
    const level = input.level ?? "A2";
    const { known, fresh } = await this.deckVocabulary(userId, deck);
    if (known.length < MIN_STUDIED_WORDS) return "no-words";
    const reading = await generateReading({
      known: known.map((w) => w.word),
      fresh: fresh.map((w) => w.word),
      other: otherLang(deck.mode) === "en" ? "en" : "es",
      learnt: lang,
      focus,
      level,
    });
    if (!reading) return null;
    const cardByWord = new Map([...known, ...fresh].map((w) => [foldForSearch(w.word), w.cardId]));
    const used: UsedCard[] = reading.used.flatMap((u) => {
      const cardId = cardByWord.get(foldForSearch(u.word));
      return cardId ? [{ word: u.word, form: u.form, cardId }] : [];
    });
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    await this.client.execute({
      sql: `INSERT INTO readings (id, user_id, lang, title, body, created_at, deck_id, focus, level, used)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, userId, lang, reading.title, JSON.stringify(reading.sentences), createdAt, deck.id, focus, level, JSON.stringify(used)],
    });
    const knownIds = await this.knownCardIds(userId, used.map((u) => u.cardId));
    const cards = new Set(used.map((u) => u.cardId));
    return {
      id,
      lang,
      title: reading.title,
      sentences: reading.sentences,
      createdAt,
      savedAt: "",
      deckId: deck.id,
      deckName: deck.name,
      focus,
      level,
      used: used.map((u) => ({ ...u, known: knownIds.has(u.cardId) })),
      stats: { deckWords: cards.size, known: [...cards].filter((c) => knownIds.has(c)).length },
    };
  }
}

interface UsedCardWord {
  word: string;
  cardId: string;
}

let singleton: ReadingRepo | null = null;

export function getReadings(): ReadingRepo {
  singleton ??= new ReadingRepo();
  return singleton;
}
