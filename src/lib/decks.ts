/** SQL persistence for decks and cards. */

import type { Client, Row } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import {
  type ArticleMode,
  type Gender,
  type Mode,
  isArticleMode,
  isMode,
} from "./lang";

export interface Deck {
  id: string;
  userId: string;
  name: string;
  mode: Mode;
  articleMode: ArticleMode;
  createdAt: string;
  updatedAt: string;
}

export interface DeckSummary extends Deck {
  cardCount: number;
}

export interface Card {
  id: string;
  deckId: string;
  userId: string;
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  createdAt: string;
  updatedAt: string;
}

export interface NewCard {
  text: string;
  answer: string;
  sourceGender?: Gender;
  targetGender?: Gender;
  ipa?: string;
}

export interface CardPatch {
  answer?: string;
  sourceGender?: Gender;
  targetGender?: Gender;
  ipa?: string;
}

function toGender(value: unknown): Gender {
  return value === "m" || value === "f" ? value : "";
}

function toDeck(row: Row): Deck {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    mode: isMode(row.mode) ? row.mode : "esfr",
    articleMode: isArticleMode(row.article_mode) ? row.article_mode : "definite",
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toCard(row: Row): Card {
  return {
    id: String(row.id),
    deckId: String(row.deck_id),
    userId: String(row.user_id),
    text: String(row.text),
    answer: String(row.answer),
    sourceGender: toGender(row.source_gender),
    targetGender: toGender(row.target_gender),
    ipa: String(row.ipa ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export class DeckRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  // -- decks -------------------------------------------------------------
  async listDecks(userId: string): Promise<DeckSummary[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT d.id, d.user_id, d.name, d.mode, d.article_mode, d.created_at, d.updated_at,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count
            FROM decks d
            WHERE d.user_id = ?
            ORDER BY d.created_at DESC`,
      args: [userId],
    });
    return result.rows.map((row) => ({
      ...toDeck(row),
      cardCount: Number(row.card_count ?? 0),
    }));
  }

  async getDeck(userId: string, deckId: string): Promise<Deck | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: "SELECT id, user_id, name, mode, article_mode, created_at, updated_at FROM decks WHERE id = ? AND user_id = ?",
      args: [deckId, userId],
    });
    const row = result.rows[0];
    return row ? toDeck(row) : null;
  }

  async createDeck(
    userId: string,
    input: { name: string; mode: Mode; articleMode: ArticleMode },
  ): Promise<Deck> {
    await this.schema;
    const now = new Date().toISOString();
    const deck: Deck = {
      id: crypto.randomUUID(),
      userId,
      name: input.name,
      mode: input.mode,
      articleMode: input.articleMode,
      createdAt: now,
      updatedAt: now,
    };
    await this.client.execute({
      sql: `INSERT INTO decks (id, user_id, name, mode, article_mode, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [deck.id, deck.userId, deck.name, deck.mode, deck.articleMode, now, now],
    });
    return deck;
  }

  async updateDeck(
    userId: string,
    deckId: string,
    patch: { name?: string; articleMode?: ArticleMode },
  ): Promise<boolean> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck) return false;
    const name = patch.name ?? deck.name;
    const articleMode = patch.articleMode ?? deck.articleMode;
    await this.client.execute({
      sql: "UPDATE decks SET name = ?, article_mode = ?, updated_at = ? WHERE id = ? AND user_id = ?",
      args: [name, articleMode, new Date().toISOString(), deckId, userId],
    });
    return true;
  }

  async deleteDeck(userId: string, deckId: string): Promise<boolean> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck) return false;
    await this.client.batch(
      [
        { sql: "DELETE FROM cards WHERE deck_id = ? AND user_id = ?", args: [deckId, userId] },
        { sql: "DELETE FROM decks WHERE id = ? AND user_id = ?", args: [deckId, userId] },
      ],
      "write",
    );
    return true;
  }

  // -- cards -------------------------------------------------------------
  async listCards(userId: string, deckId: string): Promise<Card[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT id, deck_id, user_id, text, answer, source_gender, target_gender, ipa,
                   created_at, updated_at
            FROM cards
            WHERE deck_id = ? AND user_id = ?
            ORDER BY created_at DESC, text COLLATE NOCASE ASC`,
      args: [deckId, userId],
    });
    return result.rows.map(toCard);
  }

  async getCard(userId: string, cardId: string): Promise<Card | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT id, deck_id, user_id, text, answer, source_gender, target_gender, ipa,
                   created_at, updated_at
            FROM cards WHERE id = ? AND user_id = ?`,
      args: [cardId, userId],
    });
    const row = result.rows[0];
    return row ? toCard(row) : null;
  }

  /** Insert cards; duplicates (same deck + text + answer) are skipped. */
  async addCards(
    userId: string,
    deckId: string,
    inputs: NewCard[],
  ): Promise<{ added: number; skipped: number }> {
    await this.schema;
    if (inputs.length === 0) return { added: 0, skipped: 0 };
    const now = new Date().toISOString();
    const statements = inputs.map((input) => ({
      sql: `INSERT OR IGNORE INTO cards
              (id, deck_id, user_id, text, answer, source_gender, target_gender, ipa, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        crypto.randomUUID(),
        deckId,
        userId,
        input.text,
        input.answer,
        input.sourceGender ?? "",
        input.targetGender ?? "",
        input.ipa ?? "",
        now,
        now,
      ],
    }));
    const results = await this.client.batch(statements, "write");
    let added = 0;
    for (const result of results) added += Number(result.rowsAffected ?? 0);
    return { added, skipped: inputs.length - added };
  }

  async updateCard(userId: string, cardId: string, patch: CardPatch): Promise<Card | null> {
    await this.schema;
    const existing = await this.getCard(userId, cardId);
    if (!existing) return null;
    const updated: Card = {
      ...existing,
      answer: patch.answer ?? existing.answer,
      sourceGender: patch.sourceGender ?? existing.sourceGender,
      targetGender: patch.targetGender ?? existing.targetGender,
      ipa: patch.ipa ?? existing.ipa,
      updatedAt: new Date().toISOString(),
    };
    await this.client.execute({
      sql: `UPDATE cards
            SET answer = ?, source_gender = ?, target_gender = ?, ipa = ?, updated_at = ?
            WHERE id = ? AND user_id = ?`,
      args: [
        updated.answer,
        updated.sourceGender,
        updated.targetGender,
        updated.ipa,
        updated.updatedAt,
        cardId,
        userId,
      ],
    });
    return updated;
  }

  async deleteCard(userId: string, cardId: string): Promise<Card | null> {
    await this.schema;
    const card = await this.getCard(userId, cardId);
    if (!card) return null;
    await this.client.execute({
      sql: "DELETE FROM cards WHERE id = ? AND user_id = ?",
      args: [cardId, userId],
    });
    return card;
  }
}

let singleton: DeckRepo | null = null;

export function getDeckRepo(): DeckRepo {
  singleton ??= new DeckRepo();
  return singleton;
}
