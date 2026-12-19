/**
 * SQL persistence for decks and cards.
 *
 * Decks always have an owner. A deck can be shared with groups (deck_shares),
 * with "view" or "edit" permission. Cards are content shared by everyone who
 * can see the deck; each user's FSRS progress lives in card_progress, so a
 * shared deck is studied by every member with their own schedule.
 *
 * Access levels:
 *   owner — created the deck: everything, including settings, sharing, delete
 *   edit  — member of a group the deck is shared with for editing: add / edit cards
 *   view  — member of a group the deck is shared with: study, copy
 */

import type { Client, InStatement, Row } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import {
  type ArticleMode,
  type Gender,
  type Mode,
  isArticleMode,
  isMode,
} from "./lang";

export type DeckAccess = "owner" | "edit" | "view";

export interface Deck {
  id: string;
  /** Owner of the deck. */
  userId: string;
  name: string;
  mode: Mode;
  articleMode: ArticleMode;
  /** Daily limits and typing mode as they apply to the current user. */
  newPerDay: number;
  /** 0 = no daily cap */
  reviewsPerDay: number;
  typingMode: boolean;
  createdAt: string;
  updatedAt: string;
  /** The current user's access level (owner for their own decks). */
  access: DeckAccess;
  /** For shared decks: whether the current user studies it. Own decks: true. */
  studying: boolean;
}

export interface DeckSummary extends Deck {
  cardCount: number;
}

export interface SharedDeckSummary extends DeckSummary {
  ownerName: string;
  groups: { id: string; name: string }[];
}

export interface Card {
  id: string;
  deckId: string;
  /** Who added the card. */
  userId: string;
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  /** The current user's FSRS state (JSON) — empty while the card is new to them. */
  fsrs: string;
  /** The current user's ISO due date, empty while new. */
  due: string;
  createdAt: string;
  updatedAt: string;
  pos: string;
  lemma: string;
  family: string;
  femForm: string;
  plural: string;
  audioUrl: string;
  exampleFr: string;
  exampleEs: string;
  falseFriend: boolean;
  note: string;
}

export interface NewCard {
  text: string;
  answer: string;
  sourceGender?: Gender;
  targetGender?: Gender;
  ipa?: string;
  pos?: string;
  lemma?: string;
  family?: string;
  femForm?: string;
  plural?: string;
  audioUrl?: string;
  exampleFr?: string;
  exampleEs?: string;
  falseFriend?: boolean;
  note?: string;
}

export interface DeckPatch {
  name?: string;
  articleMode?: ArticleMode;
  newPerDay?: number;
  reviewsPerDay?: number;
  typingMode?: boolean;
}

export interface CardPatch {
  answer?: string;
  sourceGender?: Gender;
  targetGender?: Gender;
  ipa?: string;
  pos?: string;
  lemma?: string;
  family?: string;
  femForm?: string;
  plural?: string;
  audioUrl?: string;
  exampleFr?: string;
  exampleEs?: string;
  falseFriend?: boolean;
  note?: string;
}

export interface Mnemonic {
  userId: string;
  displayName: string;
  avatar: string;
  mnemonic: string;
}

function toGender(value: unknown): Gender {
  return value === "m" || value === "f" ? value : "";
}

function toAccess(value: unknown): DeckAccess {
  return value === "owner" || value === "edit" ? value : "view";
}

function toDeck(row: Row): Deck {
  const access = toAccess(row.access ?? "owner");
  const own = access === "owner";
  const pick = (mine: unknown, deck: unknown) => (own || mine === null || mine === undefined ? deck : mine);
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    mode: isMode(row.mode) ? row.mode : "esfr",
    articleMode: isArticleMode(row.article_mode) ? row.article_mode : "definite",
    newPerDay: Number(pick(row.my_new_per_day, row.new_per_day) ?? 20),
    reviewsPerDay: Number(pick(row.my_reviews_per_day, row.reviews_per_day) ?? 200),
    typingMode: Number(pick(row.my_typing_mode, row.typing_mode) ?? 0) !== 0,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    access,
    studying: own || Number(row.studying ?? 0) === 1,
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
    fsrs: String(row.p_fsrs ?? ""),
    due: String(row.p_due ?? ""),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    pos: String(row.pos ?? ""),
    lemma: String(row.lemma ?? ""),
    family: String(row.family ?? ""),
    femForm: String(row.fem_form ?? ""),
    plural: String(row.plural ?? ""),
    audioUrl: String(row.audio_url ?? ""),
    exampleFr: String(row.example_fr ?? ""),
    exampleEs: String(row.example_es ?? ""),
    falseFriend: Number(row.false_friend ?? 0) !== 0,
    note: String(row.note ?? ""),
  };
}

/** SQL expression: the access level of user `?` to deck `d` (NULL = none). */
const ACCESS_SQL = `CASE
    WHEN d.user_id = ? THEN 'owner'
    ELSE (SELECT CASE WHEN MAX(s.permission = 'edit') = 1 THEN 'edit' ELSE 'view' END
          FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id
          WHERE s.deck_id = d.id AND m.user_id = ?)
  END`;

/** SQL condition: user `?` can see deck `d`. */
const VISIBLE_SQL = `(d.user_id = ? OR EXISTS (
    SELECT 1 FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id
    WHERE s.deck_id = d.id AND m.user_id = ?))`;

const DECK_SELECT = `d.id, d.user_id, d.name, d.mode, d.article_mode, d.new_per_day,
  d.reviews_per_day, d.typing_mode, d.created_at, d.updated_at,
  ud.new_per_day AS my_new_per_day, ud.reviews_per_day AS my_reviews_per_day,
  ud.typing_mode AS my_typing_mode, CASE WHEN ud.deck_id IS NULL THEN 0 ELSE 1 END AS studying`;

const CARD_SELECT = `c.id, c.deck_id, c.user_id, c.text, c.answer, c.source_gender,
  c.target_gender, c.ipa, c.created_at, c.updated_at, c.pos, c.lemma, c.family,
  c.fem_form, c.plural, c.audio_url, c.example_fr, c.example_es, c.false_friend, c.note,
  p.fsrs AS p_fsrs, p.due AS p_due`;

const CARD_FIELDS: [keyof NewCard, string][] = [
  ["pos", "pos"],
  ["lemma", "lemma"],
  ["family", "family"],
  ["femForm", "fem_form"],
  ["plural", "plural"],
  ["audioUrl", "audio_url"],
  ["exampleFr", "example_fr"],
  ["exampleEs", "example_es"],
  ["note", "note"],
];

export class DeckRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  // -- decks -------------------------------------------------------------

  /** The user's own decks. */
  async listDecks(userId: string): Promise<DeckSummary[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, 'owner' AS access,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE d.user_id = ?
            ORDER BY d.created_at DESC`,
      args: [userId, userId],
    });
    return result.rows.map((row) => ({ ...toDeck(row), cardCount: Number(row.card_count ?? 0) }));
  }

  /** Decks other people shared with the user's groups. */
  async listSharedDecks(userId: string): Promise<SharedDeckSummary[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count,
                   COALESCE(NULLIF(u.display_name, ''), d.user_id) AS owner_name,
                   (SELECT json_group_array(json_object('id', g.id, 'name', g.name))
                      FROM deck_shares s
                      JOIN group_members m ON m.group_id = s.group_id AND m.user_id = ?
                      JOIN groups g ON g.id = s.group_id
                     WHERE s.deck_id = d.id) AS groups_json
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            LEFT JOIN users u ON u.email = d.user_id
            WHERE d.user_id != ? AND EXISTS (
              SELECT 1 FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id
              WHERE s.deck_id = d.id AND m.user_id = ?)
            ORDER BY d.updated_at DESC`,
      args: [userId, userId, userId, userId, userId, userId],
    });
    return result.rows.map((row) => {
      let groups: { id: string; name: string }[] = [];
      try {
        groups = JSON.parse(String(row.groups_json ?? "[]"));
      } catch {
        groups = [];
      }
      return {
        ...toDeck(row),
        cardCount: Number(row.card_count ?? 0),
        ownerName: String(row.owner_name ?? ""),
        groups,
      };
    });
  }

  /** Decks the user studies: their own plus shared decks they chose to study. */
  async listStudyDecks(userId: string): Promise<Deck[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE d.user_id = ? OR (ud.deck_id IS NOT NULL AND ${VISIBLE_SQL})
            ORDER BY d.created_at DESC`,
      args: [userId, userId, userId, userId, userId, userId],
    });
    return result.rows.map(toDeck);
  }

  /** A deck the user can see (own or shared with one of their groups). */
  async getDeck(userId: string, deckId: string): Promise<Deck | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE d.id = ? AND ${VISIBLE_SQL}`,
      args: [userId, userId, userId, deckId, userId, userId],
    });
    const row = result.rows[0];
    return row ? toDeck(row) : null;
  }

  async createDeck(
    userId: string,
    input: {
      name: string;
      mode: Mode;
      articleMode: ArticleMode;
      newPerDay?: number;
      reviewsPerDay?: number;
      typingMode?: boolean;
    },
  ): Promise<Deck> {
    await this.schema;
    const now = new Date().toISOString();
    const deck: Deck = {
      id: crypto.randomUUID(),
      userId,
      name: input.name,
      mode: input.mode,
      articleMode: input.articleMode,
      newPerDay: input.newPerDay ?? 20,
      reviewsPerDay: input.reviewsPerDay ?? 200,
      typingMode: input.typingMode ?? false,
      createdAt: now,
      updatedAt: now,
      access: "owner",
      studying: true,
    };
    await this.client.execute({
      sql: `INSERT INTO decks (id, user_id, name, mode, article_mode, new_per_day,
              reviews_per_day, typing_mode, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        deck.id,
        deck.userId,
        deck.name,
        deck.mode,
        deck.articleMode,
        deck.newPerDay,
        deck.reviewsPerDay,
        deck.typingMode ? 1 : 0,
        now,
        now,
      ],
    });
    return deck;
  }

  /**
   * Update a deck. Owners change the deck itself; other members can only
   * change their own daily limits and typing mode for a shared deck.
   */
  async updateDeck(userId: string, deckId: string, patch: DeckPatch): Promise<boolean> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck) return false;
    const now = new Date().toISOString();
    const newPerDay = patch.newPerDay ?? deck.newPerDay;
    const reviewsPerDay = patch.reviewsPerDay ?? deck.reviewsPerDay;
    const typingMode = patch.typingMode ?? deck.typingMode;
    if (deck.access !== "owner") {
      await this.client.execute({
        sql: `INSERT INTO user_decks (user_id, deck_id, new_per_day, reviews_per_day, typing_mode, added_at)
              VALUES (?, ?, ?, ?, ?, ?)
              ON CONFLICT (user_id, deck_id) DO UPDATE SET
                new_per_day = excluded.new_per_day,
                reviews_per_day = excluded.reviews_per_day,
                typing_mode = excluded.typing_mode`,
        args: [userId, deckId, newPerDay, reviewsPerDay, typingMode ? 1 : 0, now],
      });
      return true;
    }
    await this.client.execute({
      sql: `UPDATE decks
            SET name = ?, article_mode = ?, new_per_day = ?, reviews_per_day = ?,
                typing_mode = ?, updated_at = ?
            WHERE id = ? AND user_id = ?`,
      args: [
        patch.name ?? deck.name,
        patch.articleMode ?? deck.articleMode,
        newPerDay,
        reviewsPerDay,
        typingMode ? 1 : 0,
        now,
        deckId,
        userId,
      ],
    });
    return true;
  }

  /** Delete a deck and everything attached to it. Owner only. */
  async deleteDeck(userId: string, deckId: string): Promise<boolean> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck || deck.access !== "owner") return false;
    const cardIds = "SELECT id FROM cards WHERE deck_id = ?";
    await this.client.batch(
      [
        { sql: `DELETE FROM card_progress WHERE card_id IN (${cardIds})`, args: [deckId] },
        { sql: `DELETE FROM user_card_extras WHERE card_id IN (${cardIds})`, args: [deckId] },
        { sql: "DELETE FROM cards WHERE deck_id = ?", args: [deckId] },
        { sql: "DELETE FROM deck_shares WHERE deck_id = ?", args: [deckId] },
        { sql: "DELETE FROM user_decks WHERE deck_id = ?", args: [deckId] },
        { sql: "DELETE FROM decks WHERE id = ? AND user_id = ?", args: [deckId, userId] },
      ],
      "write",
    );
    return true;
  }

  /** Start or stop studying a deck shared with the user. */
  async setStudying(userId: string, deckId: string, studying: boolean): Promise<boolean> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck || deck.access === "owner") return false;
    if (studying) {
      await this.client.execute({
        sql: `INSERT OR IGNORE INTO user_decks (user_id, deck_id, added_at) VALUES (?, ?, ?)`,
        args: [userId, deckId, new Date().toISOString()],
      });
    } else {
      await this.client.execute({
        sql: "DELETE FROM user_decks WHERE user_id = ? AND deck_id = ?",
        args: [userId, deckId],
      });
    }
    return true;
  }

  /** Copy a visible deck (cards only, no progress) into a new deck owned by the user. */
  async duplicateDeck(userId: string, deckId: string, name?: string): Promise<Deck | null> {
    await this.schema;
    const source = await this.getDeck(userId, deckId);
    if (!source) return null;
    const copy = await this.createDeck(userId, {
      name: (name ?? source.name).slice(0, 80),
      mode: source.mode,
      articleMode: source.articleMode,
    });
    const cards = await this.listCards(userId, deckId);
    await this.addCards(userId, copy.id, cards.map((card) => ({ ...card })));
    return copy;
  }

  // -- cards -------------------------------------------------------------

  /** Cards of a visible deck, with the user's own progress. */
  async listCards(userId: string, deckId: string, direction = "fwd"): Promise<Card[]> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck) return [];
    const result = await this.client.execute({
      sql: `SELECT ${CARD_SELECT}
            FROM cards c
            LEFT JOIN card_progress p
              ON p.card_id = c.id AND p.user_id = ? AND p.direction = ?
            WHERE c.deck_id = ?
            ORDER BY c.created_at DESC, c.text COLLATE NOCASE ASC`,
      args: [userId, direction, deckId],
    });
    return result.rows.map(toCard);
  }

  /** A card in a deck the user can see, with the user's progress. */
  async getCard(userId: string, cardId: string, direction = "fwd"): Promise<Card | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${CARD_SELECT}
            FROM cards c
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN card_progress p
              ON p.card_id = c.id AND p.user_id = ? AND p.direction = ?
            WHERE c.id = ? AND ${VISIBLE_SQL}`,
      args: [userId, direction, cardId, userId, userId],
    });
    const row = result.rows[0];
    return row ? toCard(row) : null;
  }

  /** The user's access level to the deck that holds a card (null = none). */
  async cardAccess(userId: string, cardId: string): Promise<DeckAccess | null> {
    const card = await this.getCard(userId, cardId);
    if (!card) return null;
    return (await this.getDeck(userId, card.deckId))?.access ?? null;
  }

  /**
   * Insert cards; duplicates (same deck + text + answer) are skipped.
   * Requires owner or edit access; returns zeros otherwise.
   */
  async addCards(
    userId: string,
    deckId: string,
    inputs: NewCard[],
  ): Promise<{ added: number; skipped: number; ids: string[] }> {
    await this.schema;
    if (inputs.length === 0) return { added: 0, skipped: 0, ids: [] };
    const deck = await this.getDeck(userId, deckId);
    if (!deck || deck.access === "view") return { added: 0, skipped: inputs.length, ids: [] };
    const now = new Date().toISOString();
    const ids = inputs.map(() => crypto.randomUUID());
    const statements: InStatement[] = inputs.map((input, index) => ({
      sql: `INSERT OR IGNORE INTO cards
              (id, deck_id, user_id, text, answer, source_gender, target_gender, ipa,
               pos, lemma, family, fem_form, plural, audio_url, example_fr, example_es,
               false_friend, note, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        ids[index],
        deckId,
        userId,
        input.text,
        input.answer,
        input.sourceGender ?? "",
        input.targetGender ?? "",
        input.ipa ?? "",
        input.pos ?? "",
        input.lemma ?? "",
        input.family ?? "",
        input.femForm ?? "",
        input.plural ?? "",
        input.audioUrl ?? "",
        input.exampleFr ?? "",
        input.exampleEs ?? "",
        input.falseFriend ? 1 : 0,
        input.note ?? "",
        now,
        now,
      ],
    }));
    statements.push({ sql: "UPDATE decks SET updated_at = ? WHERE id = ?", args: [now, deckId] });
    const results = await this.client.batch(statements, "write");
    let added = 0;
    const addedIds: string[] = [];
    results.slice(0, inputs.length).forEach((result, index) => {
      if (Number(result.rowsAffected ?? 0) > 0) {
        added++;
        addedIds.push(ids[index]);
      }
    });
    return { added, skipped: inputs.length - added, ids: addedIds };
  }

  /** Edit a card's content. Requires owner or edit access to its deck. */
  async updateCard(userId: string, cardId: string, patch: CardPatch): Promise<Card | null> {
    await this.schema;
    const existing = await this.getCard(userId, cardId);
    if (!existing) return null;
    const access = (await this.getDeck(userId, existing.deckId))?.access;
    if (access !== "owner" && access !== "edit") return null;
    const updated: Card = {
      ...existing,
      answer: patch.answer ?? existing.answer,
      sourceGender: patch.sourceGender ?? existing.sourceGender,
      targetGender: patch.targetGender ?? existing.targetGender,
      ipa: patch.ipa ?? existing.ipa,
      pos: patch.pos ?? existing.pos,
      lemma: patch.lemma ?? existing.lemma,
      family: patch.family ?? existing.family,
      femForm: patch.femForm ?? existing.femForm,
      plural: patch.plural ?? existing.plural,
      audioUrl: patch.audioUrl ?? existing.audioUrl,
      exampleFr: patch.exampleFr ?? existing.exampleFr,
      exampleEs: patch.exampleEs ?? existing.exampleEs,
      falseFriend: patch.falseFriend ?? existing.falseFriend,
      note: patch.note ?? existing.note,
      updatedAt: new Date().toISOString(),
    };
    const sets = ["answer = ?", "source_gender = ?", "target_gender = ?", "ipa = ?"];
    const args: (string | number)[] = [
      updated.answer,
      updated.sourceGender,
      updated.targetGender,
      updated.ipa,
    ];
    for (const [key, column] of CARD_FIELDS) {
      sets.push(`${column} = ?`);
      args.push(String(updated[key as keyof Card] ?? ""));
    }
    sets.push("false_friend = ?", "updated_at = ?");
    args.push(updated.falseFriend ? 1 : 0, updated.updatedAt, cardId);
    await this.client.execute({
      sql: `UPDATE cards SET ${sets.join(", ")} WHERE id = ?`,
      args,
    });
    return updated;
  }

  /** Delete a card (and everyone's progress on it). Requires owner or edit access. */
  async deleteCard(userId: string, cardId: string): Promise<Card | null> {
    await this.schema;
    const card = await this.getCard(userId, cardId);
    if (!card) return null;
    const access = (await this.getDeck(userId, card.deckId))?.access;
    if (access !== "owner" && access !== "edit") return null;
    await this.client.batch(
      [
        { sql: "DELETE FROM card_progress WHERE card_id = ?", args: [cardId] },
        { sql: "DELETE FROM user_card_extras WHERE card_id = ?", args: [cardId] },
        { sql: "DELETE FROM cards WHERE id = ?", args: [cardId] },
      ],
      "write",
    );
    return card;
  }

  // -- enrichment (system writes, no access check: callers check access) ----

  /** Cards of a deck whose word data has not been completed yet. */
  async cardsToEnrich(deckId: string, limit: number): Promise<{ cards: Card[]; remaining: number }> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${CARD_SELECT} FROM cards c
            LEFT JOIN card_progress p ON 0
            WHERE c.deck_id = ? AND c.enriched_at = ''
            ORDER BY c.created_at ASC LIMIT ?`,
      args: [deckId, limit],
    });
    const count = await this.client.execute({
      sql: "SELECT COUNT(*) AS n FROM cards WHERE deck_id = ? AND enriched_at = ''",
      args: [deckId],
    });
    return { cards: result.rows.map(toCard), remaining: Number(count.rows[0]?.n ?? 0) };
  }

  /** Write automatically found word data; only empty fields are filled unless `overwrite`. */
  async applyEnrichment(cardId: string, patch: CardPatch, overwrite: (keyof CardPatch)[] = []): Promise<void> {
    await this.schema;
    const current = await this.client.execute({
      sql: `SELECT ${CARD_SELECT} FROM cards c LEFT JOIN card_progress p ON 0 WHERE c.id = ?`,
      args: [cardId],
    });
    const row = current.rows[0];
    if (!row) return;
    const card = toCard(row);
    const sets: string[] = [];
    const args: (string | number)[] = [];
    const fill = (key: keyof CardPatch, column: string, value: string | boolean | undefined) => {
      if (value === undefined || value === "") return;
      const existing = card[key as keyof Card];
      if (!overwrite.includes(key) && existing !== "" && existing !== false) return;
      sets.push(`${column} = ?`);
      args.push(typeof value === "boolean" ? (value ? 1 : 0) : value);
    };
    fill("sourceGender", "source_gender", patch.sourceGender);
    fill("targetGender", "target_gender", patch.targetGender);
    fill("ipa", "ipa", patch.ipa);
    for (const [key, column] of CARD_FIELDS) fill(key as keyof CardPatch, column, patch[key as keyof CardPatch] as string);
    if (patch.falseFriend) fill("falseFriend", "false_friend", true);
    sets.push("enriched_at = ?");
    args.push(new Date().toISOString(), cardId);
    await this.client.execute({ sql: `UPDATE cards SET ${sets.join(", ")} WHERE id = ?`, args });
  }

  // -- progress ------------------------------------------------------------

  async saveProgress(
    userId: string,
    cardId: string,
    fsrs: string,
    due: string,
    direction = "fwd",
  ): Promise<void> {
    await this.schema;
    await this.client.execute({
      sql: `INSERT INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (user_id, card_id, direction) DO UPDATE SET
              fsrs = excluded.fsrs, due = excluded.due, updated_at = excluded.updated_at`,
      args: [userId, cardId, direction, fsrs, due, new Date().toISOString()],
    });
  }

  // -- mnemonics ("mi truco") -----------------------------------------------

  async setMnemonic(userId: string, cardId: string, mnemonic: string): Promise<boolean> {
    await this.schema;
    if (!(await this.getCard(userId, cardId))) return false;
    const text = mnemonic.trim().slice(0, 500);
    if (!text) {
      await this.client.execute({
        sql: "DELETE FROM user_card_extras WHERE user_id = ? AND card_id = ?",
        args: [userId, cardId],
      });
      return true;
    }
    await this.client.execute({
      sql: `INSERT INTO user_card_extras (user_id, card_id, mnemonic, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT (user_id, card_id) DO UPDATE SET
              mnemonic = excluded.mnemonic, updated_at = excluded.updated_at`,
      args: [userId, cardId, text, new Date().toISOString()],
    });
    return true;
  }

  /**
   * Mnemonics for the cards of a deck: the user's own, plus those written by
   * people who share the deck with them (members of its groups and the owner).
   */
  async listMnemonics(userId: string, deckId: string): Promise<Map<string, Mnemonic[]>> {
    await this.schema;
    const out = new Map<string, Mnemonic[]>();
    if (!(await this.getDeck(userId, deckId))) return out;
    const result = await this.client.execute({
      sql: `SELECT e.card_id, e.user_id, e.mnemonic,
                   COALESCE(NULLIF(u.display_name, ''), e.user_id) AS display_name,
                   COALESCE(u.avatar, '') AS avatar
            FROM user_card_extras e
            JOIN cards c ON c.id = e.card_id AND c.deck_id = ?
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN users u ON u.email = e.user_id
            WHERE e.mnemonic != '' AND (
              e.user_id = ? OR e.user_id = d.user_id OR EXISTS (
                SELECT 1 FROM deck_shares s
                JOIN group_members m1 ON m1.group_id = s.group_id AND m1.user_id = ?
                JOIN group_members m2 ON m2.group_id = s.group_id AND m2.user_id = e.user_id
                WHERE s.deck_id = d.id))
            ORDER BY CASE WHEN e.user_id = ? THEN 0 ELSE 1 END, e.updated_at DESC`,
      args: [deckId, userId, userId, userId],
    });
    for (const row of result.rows) {
      const cardId = String(row.card_id);
      const list = out.get(cardId) ?? [];
      list.push({
        userId: String(row.user_id),
        displayName: String(row.display_name),
        avatar: String(row.avatar),
        mnemonic: String(row.mnemonic),
      });
      out.set(cardId, list);
    }
    return out;
  }
}

let singleton: DeckRepo | null = null;

export function getDeckRepo(): DeckRepo {
  singleton ??= new DeckRepo();
  return singleton;
}
