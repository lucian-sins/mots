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
 *   add   — the same in a class, for its students: add cards, and edit / delete only their own
 *   view  — member of a group the deck is shared with: study, copy
 */

import type { Client, InStatement, Row } from "@libsql/client";
import { VERIFY_VERSION, mainWord, stripLeadingArticle } from "./articles";
import { normalizeEntry } from "./headword";
import { falseFriend } from "./false-friends";
import { foldForSearch } from "./fold";
import { ensureSchema, getDb } from "./db";
import type { BulkResult } from "./bulk";
import { CLASS_DECK_SQL, STUDYING_SQL } from "./class-decks";
import { type DeckColorKey, isDeckColor, normalizeDeckIdentity } from "./deck-colors";
import { type CoverKey, RANDOM_COVER, isCoverKey, pickLeastUsedCover } from "./deck-covers";
import {
  flipMode,
  type ArticleMode,
  type Gender,
  type Lang,
  type LearntLang,
  MODE_LANGS,
  type Mode,
  learntIsSource,
  learntLang,
  otherLang,
  isArticleMode,
  isMode,
} from "./lang";

export type DeckAccess = "owner" | "edit" | "add" | "view";

/** May change or delete every word of the deck. */
export const mayEdit = (access: DeckAccess): boolean => access === "owner" || access === "edit";
/** May put new words in it. */
export const mayAdd = (access: DeckAccess): boolean => access !== "view";
/** May change or delete this word: students of a class only the ones they added. */
export const mayEditCard = (access: DeckAccess, addedBy: string, userId: string): boolean =>
  mayEdit(access) || (access === "add" && addedBy === userId);
/** Why somebody may not change a word. */
export const refusedChange = (access: DeckAccess | null): string =>
  access === "add" ? "You can only change the words you added." : "You can only view this deck.";

/** An edit would make a card equal to another one of its deck. */
export class DuplicateCardError extends Error {}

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
  /** One emoji, or '' (the tile then shows the name's initial). Always the owner's. */
  emoji: string;
  /** A palette key, or '' = auto (see deckColorFor). Always the owner's. */
  color: DeckColorKey | "";
  /** An illustrated cover key (see deck-covers.ts), or '' = none (the emoji / icon tile). Always the owner's. */
  cover: CoverKey | "";
  description: string;
  /** When the owner pinned the deck (null = not pinned; always null for non-owners). */
  pinnedAt: string | null;
  /** When the owner archived the deck (null = visible; always null for non-owners). */
  archivedAt: string | null;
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
  audioUrlEs: string;
  audioCredit: string;
  audioCreditEs: string;
  audioCheckedAt: string;
  exampleFr: string;
  exampleEs: string;
  falseFriend: boolean;
  note: string;
  /** Verification rules the card was last checked with (VERIFY_VERSION in articles.ts); 0 = never. */
  verifiedVersion: number;
  hAspire: boolean;
  pluralOnly: boolean;
  epicene: boolean;
  /** The word on the other side is only used in the plural (las gafas), has one form for both genders (el/la turista). */
  otherPlural: boolean;
  otherEpicene: boolean;
  /** When its word data was last completed or checked (ISO), "" while that is still to do. */
  enrichedAt: string;
  /** A better translation than `answer`, offered to those who may edit the deck; "" = none. */
  better: string;
}

/** A card whose verification failed is tried again after this long. */
export const VERIFY_RETRY_MS = 60 * 60 * 1000;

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
  audioUrlEs?: string;
  audioCredit?: string;
  audioCreditEs?: string;
  audioCheckedAt?: string;
  exampleFr?: string;
  exampleEs?: string;
  falseFriend?: boolean;
  note?: string;
  verifiedVersion?: number;
  hAspire?: boolean;
  pluralOnly?: boolean;
  epicene?: boolean;
  otherPlural?: boolean;
  otherEpicene?: boolean;
  /** For cards that come complete (kiosk.ts): when their word data was put together. Others are completed later. */
  enrichedAt?: string;
}

export interface DeckPatch {
  name?: string;
  emoji?: string;
  color?: string;
  /** A cover key, or "random" (least-used pick, this deck not counted). Anything else is ignored. */
  cover?: string;
  description?: string;
  articleMode?: ArticleMode;
  newPerDay?: number;
  reviewsPerDay?: number;
  typingMode?: boolean;
  /** The deck's direction turned around. Only the flip of the current one does anything. */
  mode?: Mode;
}

export interface CardPatch {
  text?: string;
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
  audioUrlEs?: string;
  audioCredit?: string;
  audioCreditEs?: string;
  audioCheckedAt?: string;
  exampleFr?: string;
  exampleEs?: string;
  falseFriend?: boolean;
  note?: string;
  verifiedVersion?: number;
  hAspire?: boolean;
  pluralOnly?: boolean;
  epicene?: boolean;
  otherPlural?: boolean;
  otherEpicene?: boolean;
  better?: string;
}

export interface Mnemonic {
  userId: string;
  displayName: string;
  avatar: string;
  mnemonic: string;
}

/** Does a sentence say this, whole words, with or without the accents? */
function says(sentence: string, words: string): boolean {
  const plain = (text: string) => ` ${foldForSearch(text).replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
  return plain(words).trim() !== "" && plain(sentence).includes(plain(words));
}

function toGender(value: unknown): Gender {
  return value === "m" || value === "f" ? value : "";
}

function toAccess(value: unknown): DeckAccess {
  return value === "owner" || value === "edit" || value === "add" ? value : "view";
}

const ofLang = <T extends { mode: Mode }>(decks: T[], lang?: LearntLang): T[] => (lang ? decks.filter((deck) => learntLang(deck.mode) === lang) : decks);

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
    emoji: String(row.emoji ?? ""),
    color: isDeckColor(row.color) ? row.color : "",
    cover: isCoverKey(row.cover) ? row.cover : "",
    description: String(row.description ?? ""),
    // Pin and archive are the owner's own organisation: they never leak to
    // the people a deck is shared with.
    pinnedAt: own && row.pinned_at ? String(row.pinned_at) : null,
    archivedAt: own && row.archived_at ? String(row.archived_at) : null,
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
    audioUrlEs: String(row.audio_url_es ?? ""),
    audioCredit: String(row.audio_credit ?? ""),
    audioCreditEs: String(row.audio_credit_es ?? ""),
    audioCheckedAt: String(row.audio_checked_at ?? ""),
    exampleFr: String(row.example_fr ?? ""),
    exampleEs: String(row.example_es ?? ""),
    falseFriend: Number(row.false_friend ?? 0) !== 0,
    note: String(row.note ?? ""),
    verifiedVersion: Number(row.verified_version ?? 0),
    hAspire: Number(row.h_aspire ?? 0) !== 0,
    pluralOnly: Number(row.plural_only ?? 0) !== 0,
    epicene: Number(row.epicene ?? 0) !== 0,
    otherPlural: Number(row.other_plural ?? 0) !== 0,
    otherEpicene: Number(row.other_epicene ?? 0) !== 0,
    enrichedAt: String(row.enriched_at ?? ""),
    better: String(row.better ?? ""),
  };
}

/** SQL expression: the access level of user `?` to deck `d` (NULL = none). */
const ACCESS_SQL = `CASE
    WHEN d.user_id = ? THEN 'owner'
    ELSE (SELECT CASE WHEN MAX(s.permission = 'edit' AND NOT (g.kind = 'class' AND m.role = 'member')) = 1 THEN 'edit'
                      WHEN MAX(s.permission = 'edit') = 1 THEN 'add' ELSE 'view' END
          FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id JOIN groups g ON g.id = s.group_id
          WHERE s.deck_id = d.id AND m.user_id = ?)
  END`;

/** SQL condition: user `?` can see deck `d`. */
const VISIBLE_SQL = `(d.user_id = ? OR EXISTS (
    SELECT 1 FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id
    WHERE s.deck_id = d.id AND m.user_id = ?))`;

/** Takes the person's email once (for `studying`). */
const DECK_SELECT = `d.id, d.user_id, d.name, d.mode, d.article_mode, d.new_per_day,
  d.reviews_per_day, d.typing_mode, d.emoji, d.color, d.cover, d.description, d.pinned_at,
  d.archived_at, d.created_at, d.updated_at,
  ud.new_per_day AS my_new_per_day, ud.reviews_per_day AS my_reviews_per_day,
  ud.typing_mode AS my_typing_mode, ${STUDYING_SQL} AS studying`;

const CARD_SELECT = `c.id, c.deck_id, c.user_id, c.text, c.answer, c.source_gender,
  c.target_gender, c.ipa, c.created_at, c.updated_at, c.pos, c.lemma, c.family,
  c.fem_form, c.plural, c.audio_url, c.audio_url_es, c.audio_credit, c.audio_credit_es, c.audio_checked_at, c.example_fr, c.example_es, c.false_friend, c.note,
  c.verified_version, c.h_aspire, c.plural_only, c.epicene, c.other_plural, c.other_epicene, c.enriched_at, c.better,
  p.fsrs AS p_fsrs, p.due AS p_due`;

const CARD_FIELDS: [keyof NewCard, string][] = [
  ["pos", "pos"],
  ["lemma", "lemma"],
  ["family", "family"],
  ["femForm", "fem_form"],
  ["plural", "plural"],
  ["audioUrl", "audio_url"],
  ["audioUrlEs", "audio_url_es"],
  ["audioCredit", "audio_credit"],
  ["audioCreditEs", "audio_credit_es"],
  ["audioCheckedAt", "audio_checked_at"],
  ["exampleFr", "example_fr"],
  ["exampleEs", "example_es"],
  ["note", "note"],
];

/**
 * Turn a deck around: the two sides of every card change places, with their genders. Audio, examples and
 * grammar are stored by language, and progress by card, so they stay as they are.
 * Every step only works while the deck still has the direction it was read with, so saving twice does not
 * swap twice. The swap goes through a marked value (char(1)) because (deck, text, answer) is unique and a
 * deck may hold both "a → b" and "b → a".
 */
function flipStatements(userId: string, deckId: string, from: Mode, now: string): InStatement[] {
  return [
    {
      sql: `UPDATE cards SET text = char(1) || answer, answer = text, better = '',
                   source_gender = target_gender, target_gender = source_gender, updated_at = ?
            WHERE deck_id = ? AND EXISTS (SELECT 1 FROM decks d WHERE d.id = ? AND d.user_id = ? AND d.mode = ?)`,
      args: [now, deckId, deckId, userId, from],
    },
    { sql: "UPDATE cards SET text = substr(text, 2) WHERE deck_id = ? AND substr(text, 1, 1) = char(1)", args: [deckId] },
    { sql: "UPDATE decks SET mode = ? WHERE id = ? AND user_id = ? AND mode = ?", args: [flipMode(from), deckId, userId, from] },
  ];
}

export class DeckRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  // -- decks -------------------------------------------------------------

  /**
   * The user's own decks: pinned first (most recently pinned on top), then
   * newest first. Archived decks are left out unless `includeArchived`.
   * A deck from before covers (`cover = ''`) is given one here, least-used first
   * (see `backfillCovers`); lists with no such deck cost nothing extra.
   */
  async listDecks(
    userId: string,
    options: { includeArchived?: boolean; rng?: () => number; /** Only the decks of this language. */ lang?: LearntLang } = {},
  ): Promise<DeckSummary[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, 'owner' AS access,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE d.user_id = ?${options.includeArchived ? "" : " AND d.archived_at IS NULL"}
            ORDER BY d.pinned_at IS NULL, d.pinned_at DESC, d.created_at DESC`,
      args: [userId, userId, userId],
    });
    const decks = result.rows.map((row) => ({ ...toDeck(row), cardCount: Number(row.card_count ?? 0) }));
    if (decks.some((deck) => deck.cover === "")) await this.backfillCovers(userId, decks, options.rng);
    return ofLang(decks, options.lang);
  }

  /**
   * Give every cover-less deck of the owner a cover, one UPDATE each (only while it still has none).
   * Covers go to the least-used scene first, counting the owner's decks in `decks` that are not archived.
   * Mutates `decks`; a failed write leaves that deck without a cover (the next list tries again).
   */
  private async backfillCovers(userId: string, decks: DeckSummary[], rng: () => number = Math.random): Promise<void> {
    const inUse = decks.filter((deck) => deck.cover !== "" && !deck.archivedAt).map((deck) => deck.cover);
    const assigned: { deck: DeckSummary; cover: CoverKey }[] = [];
    // Oldest first, so the order is stable and the newest decks get the leftovers.
    for (const deck of decks.filter((d) => d.cover === "").sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      const cover = pickLeastUsedCover(inUse, rng, learntLang(deck.mode));
      if (!deck.archivedAt) inUse.push(cover);
      assigned.push({ deck, cover });
    }
    try {
      await this.client.batch(
        assigned.map(({ deck, cover }) => ({
          sql: "UPDATE decks SET cover = ? WHERE id = ? AND user_id = ? AND cover = ''",
          args: [cover, deck.id, userId],
        })),
        "write",
      );
      for (const { deck, cover } of assigned) deck.cover = cover;
    } catch {
      // Cosmetic: show the list as it is.
    }
  }

  /** Decks other people shared with the user's groups. */
  async listSharedDecks(userId: string, lang?: LearntLang): Promise<SharedDeckSummary[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS card_count,
                   COALESCE(u.display_name, '') AS owner_name,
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
      args: [userId, userId, userId, userId, userId, userId, userId],
    });
    const decks = result.rows.map((row) => {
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
    return ofLang(decks, lang);
  }

  /**
   * Decks the user studies: those of their classes first (class-decks.ts), then
   * their own (not archived) and the shared decks they chose to study. The owner
   * archiving a deck does not stop the people it is shared with from studying it.
   * With `lang` only those of that language.
   */
  async listStudyDecks(userId: string, lang?: LearntLang): Promise<Deck[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE (d.user_id = ? AND d.archived_at IS NULL)
               OR (${STUDYING_SQL} AND ${VISIBLE_SQL})
            ORDER BY ${CLASS_DECK_SQL} DESC, d.created_at DESC`,
      args: Array.from({ length: 9 }, () => userId),
    });
    return ofLang(result.rows.map(toDeck), lang);
  }

  /** A deck the user can see (own or shared with one of their groups). */
  async getDeck(userId: string, deckId: string): Promise<Deck | null> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE d.id = ? AND ${VISIBLE_SQL}`,
      args: [userId, userId, userId, userId, deckId, userId, userId],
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
      emoji?: string;
      color?: string;
      /** A cover key, "random" (the user's least-used one) or ''/unknown = none. */
      cover?: string;
      /** With "random": covers that suit this deck. The first one that the user has on no other deck is taken. */
      fitting?: readonly CoverKey[];
      description?: string;
      /** The deck of the kiosk this one comes from (kiosk.ts). */
      kiosk?: string;
    },
    rng: () => number = Math.random,
  ): Promise<Deck> {
    await this.schema;
    const now = new Date().toISOString();
    const identity = normalizeDeckIdentity(input).value;
    const cover = input.cover === RANDOM_COVER ? await this.pickCover(userId, input.mode, rng, "", input.fitting) : isCoverKey(input.cover) ? input.cover : "";
    const deck: Deck = {
      id: crypto.randomUUID(),
      userId,
      name: input.name,
      mode: input.mode,
      articleMode: input.articleMode,
      newPerDay: input.newPerDay ?? 20,
      reviewsPerDay: input.reviewsPerDay ?? 200,
      typingMode: input.typingMode ?? false,
      emoji: identity.emoji ?? "",
      color: identity.color ?? "",
      cover,
      description: identity.description ?? "",
      pinnedAt: null,
      archivedAt: null,
      createdAt: now,
      updatedAt: now,
      access: "owner",
      studying: true,
    };
    await this.client.execute({
      sql: `INSERT INTO decks (id, user_id, name, mode, article_mode, new_per_day,
              reviews_per_day, typing_mode, emoji, color, cover, description, kiosk, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        deck.id,
        deck.userId,
        deck.name,
        deck.mode,
        deck.articleMode,
        deck.newPerDay,
        deck.reviewsPerDay,
        deck.typingMode ? 1 : 0,
        deck.emoji,
        deck.color,
        deck.cover,
        deck.description,
        input.kiosk ?? "",
        now,
        now,
      ],
    });
    return deck;
  }

  /** The user's own decks that come from the kiosk (kiosk.ts), the oldest last: of two of the same, the first one counts. */
  async kioskDecks(userId: string): Promise<{ id: string; kiosk: string; mode: Mode }[]> {
    await this.schema;
    const result = await this.client.execute({ sql: "SELECT id, kiosk, mode FROM decks WHERE user_id = ? AND kiosk != '' ORDER BY created_at DESC", args: [userId] });
    return result.rows.flatMap((row) => (isMode(row.mode) ? [{ id: String(row.id), kiosk: String(row.kiosk), mode: row.mode }] : []));
  }

  /**
   * The cover for a new (or re-rolled) deck: uniformly among the covers the user's own
   * non-archived decks use least, so every cover is used once before any repeats.
   * `excludeDeckId` leaves one deck out of the count (the one being re-rolled). A `fitting` one that is
   * on no other deck comes before all others.
   */
  async pickCover(userId: string, mode: Mode, rng: () => number = Math.random, excludeDeckId = "", fitting: readonly CoverKey[] = []): Promise<CoverKey> {
    await this.schema;
    const result = await this.client.execute({
      sql: "SELECT cover FROM decks WHERE user_id = ? AND archived_at IS NULL AND cover != '' AND id != ?",
      args: [userId, excludeDeckId],
    });
    const inUse = result.rows.map((row) => String(row.cover));
    return fitting.find((cover) => !inUse.includes(cover)) ?? pickLeastUsedCover(inUse, rng, learntLang(mode));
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
    // Identity fields are validated here too; an invalid emoji keeps the current one.
    const identity = normalizeDeckIdentity(patch).value;
    const cover = patch.cover === RANDOM_COVER ? await this.pickCover(userId, deck.mode, Math.random, deckId) : isCoverKey(patch.cover) ? patch.cover : deck.cover;
    const update = {
      sql: `UPDATE decks
            SET name = ?, article_mode = ?, new_per_day = ?, reviews_per_day = ?,
                typing_mode = ?, emoji = ?, color = ?, cover = ?, description = ?, updated_at = ?
            WHERE id = ? AND user_id = ?`,
      args: [
        patch.name ?? deck.name,
        patch.articleMode ?? deck.articleMode,
        newPerDay,
        reviewsPerDay,
        typingMode ? 1 : 0,
        identity.emoji ?? deck.emoji,
        identity.color ?? deck.color,
        cover,
        identity.description ?? deck.description,
        now,
        deckId,
        userId,
      ],
    };
    const flip = patch.mode !== undefined && patch.mode === flipMode(deck.mode);
    await this.client.batch(flip ? [update, ...flipStatements(userId, deckId, deck.mode, now)] : [update], "write");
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
        { sql: "DELETE FROM group_activity WHERE ref_id = ?", args: [deckId] },
        { sql: "DELETE FROM user_decks WHERE deck_id = ?", args: [deckId] },
        { sql: "DELETE FROM decks WHERE id = ? AND user_id = ?", args: [deckId, userId] },
      ],
      "write",
    );
    return true;
  }

  /** Pin or unpin one of the user's own decks (pinned decks are listed first). Owner only. */
  async setPinned(userId: string, deckId: string, pinned: boolean): Promise<boolean> {
    await this.schema;
    const result = await this.client.execute({
      sql: pinned
        ? "UPDATE decks SET pinned_at = COALESCE(pinned_at, ?) WHERE id = ? AND user_id = ?"
        : "UPDATE decks SET pinned_at = NULL WHERE id = ? AND user_id = ?",
      args: pinned ? [new Date().toISOString(), deckId, userId] : [deckId, userId],
    });
    return Number(result.rowsAffected ?? 0) > 0;
  }

  /**
   * Archive or restore one of the user's own decks. An archived deck is hidden
   * from the deck list and from "study everything", but keeps its cards,
   * progress and shares (the people it is shared with are not affected). Owner only.
   */
  async setArchived(userId: string, deckId: string, archived: boolean): Promise<boolean> {
    await this.schema;
    const result = await this.client.execute({
      sql: archived
        ? "UPDATE decks SET archived_at = COALESCE(archived_at, ?) WHERE id = ? AND user_id = ?"
        : "UPDATE decks SET archived_at = NULL WHERE id = ? AND user_id = ?",
      args: archived ? [new Date().toISOString(), deckId, userId] : [deckId, userId],
    });
    return Number(result.rowsAffected ?? 0) > 0;
  }

  /** The user's access level to each of the given decks; decks they cannot see are absent. */
  async deckAccessMap(userId: string, deckIds: string[]): Promise<Map<string, DeckAccess>> {
    await this.schema;
    const out = new Map<string, DeckAccess>();
    if (deckIds.length === 0) return out;
    const result = await this.client.execute({
      sql: `SELECT d.id, ${ACCESS_SQL} AS access
            FROM decks d
            WHERE d.id IN (${deckIds.map(() => "?").join(", ")}) AND ${VISIBLE_SQL}`,
      args: [userId, userId, ...deckIds, userId, userId],
    });
    for (const row of result.rows) out.set(String(row.id), toAccess(row.access));
    return out;
  }

  /** Start or stop studying a deck shared with the user. A class deck they drop is remembered: it would come back by itself. */
  async setStudying(userId: string, deckId: string, studying: boolean): Promise<boolean> {
    await this.schema;
    const deck = await this.getDeck(userId, deckId);
    if (!deck || deck.access === "owner") return false;
    if (studying) {
      await this.client.execute({
        sql: `INSERT INTO user_decks (user_id, deck_id, added_at) VALUES (?, ?, ?)
              ON CONFLICT (user_id, deck_id) DO UPDATE SET stopped_at = ''`,
        args: [userId, deckId, new Date().toISOString()],
      });
    } else {
      const now = new Date().toISOString();
      await this.client.batch(
        [
          { sql: "DELETE FROM user_decks WHERE user_id = ? AND deck_id = ?", args: [userId, deckId] },
          {
            sql: `INSERT INTO user_decks (user_id, deck_id, added_at, stopped_at)
                  SELECT ?, d.id, ?, ? FROM decks d WHERE d.id = ? AND ${CLASS_DECK_SQL}`,
            args: [userId, now, now, deckId, userId],
          },
        ],
        "write",
      );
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
      emoji: source.emoji,
      color: source.color,
      cover: source.cover,
      description: source.description,
    });
    // `source` was just read with access checked: its cards need no second check.
    const cards = (await this.listCardsForDecks(userId, [deckId])).get(deckId) ?? [];
    await this.addCards(userId, copy.id, cards.map((card) => ({ ...card })), { inOrder: true });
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

  /**
   * Cards of several decks in one query, grouped by deck, same order as
   * `listCards`. The caller passes ids it already got from a visibility-checked
   * deck query (`getDeck`, `listStudyDecks`, `getDecks`), so no access check here.
   */
  async listCardsForDecks(userId: string, deckIds: string[], direction = "fwd"): Promise<Map<string, Card[]>> {
    await this.schema;
    const out = new Map<string, Card[]>();
    const ids = [...new Set(deckIds)];
    for (const id of ids) out.set(id, []);
    if (ids.length === 0) return out;
    const result = await this.client.execute({
      sql: `SELECT ${CARD_SELECT}
            FROM cards c
            LEFT JOIN card_progress p
              ON p.card_id = c.id AND p.user_id = ? AND p.direction = ?
            WHERE c.deck_id IN (${ids.map(() => "?").join(", ")})
            ORDER BY c.created_at DESC, c.text COLLATE NOCASE ASC`,
      args: [userId, direction, ...ids],
    });
    for (const row of result.rows) {
      const card = toCard(row);
      out.get(card.deckId)?.push(card);
    }
    return out;
  }

  /**
   * The two sides of every card of several decks in one query (no progress, no access check:
   * pass ids from a visibility-checked deck query). Used for word lists, not for study.
   */
  async cardWordsForDecks(deckIds: string[]): Promise<Map<string, { text: string; answer: string }[]>> {
    await this.schema;
    const out = new Map<string, { text: string; answer: string }[]>();
    const ids = [...new Set(deckIds)];
    for (const id of ids) out.set(id, []);
    if (ids.length === 0) return out;
    const result = await this.client.execute({
      sql: `SELECT deck_id, text, answer FROM cards WHERE deck_id IN (${ids.map(() => "?").join(", ")})`,
      args: ids,
    });
    for (const row of result.rows) {
      out.get(String(row.deck_id))?.push({ text: String(row.text), answer: String(row.answer) });
    }
    return out;
  }

  /** The decks among `deckIds` that the user can see, in one query. */
  async getDecks(userId: string, deckIds: string[]): Promise<Deck[]> {
    await this.schema;
    const ids = [...new Set(deckIds)];
    if (ids.length === 0) return [];
    const result = await this.client.execute({
      sql: `SELECT ${DECK_SELECT}, ${ACCESS_SQL} AS access
            FROM decks d
            LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
            WHERE d.id IN (${ids.map(() => "?").join(", ")}) AND ${VISIBLE_SQL}`,
      args: [userId, userId, userId, userId, ...ids, userId, userId],
    });
    return result.rows.map(toDeck);
  }

  /** Visible cards among `cardIds` (with the user's progress), in one query. */
  async getCards(userId: string, cardIds: string[], direction = "fwd"): Promise<Card[]> {
    await this.schema;
    const ids = [...new Set(cardIds)];
    if (ids.length === 0) return [];
    const result = await this.client.execute({
      sql: `SELECT ${CARD_SELECT}
            FROM cards c
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN card_progress p
              ON p.card_id = c.id AND p.user_id = ? AND p.direction = ?
            WHERE c.id IN (${ids.map(() => "?").join(", ")}) AND ${VISIBLE_SQL}`,
      args: [userId, direction, ...ids, userId, userId],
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
   * Requires the right to add; returns zeros otherwise. `results` has one
   * entry per input: the new card id, or null when it was skipped.
   */
  async addCards(
    userId: string,
    deckId: string,
    inputs: NewCard[],
    /** Keep the order of the list (days of the week). Otherwise words added together are listed from A to Z. */
    { inOrder = false }: { inOrder?: boolean } = {},
  ): Promise<{ added: number; skipped: number; ids: string[]; results: (string | null)[] }> {
    await this.schema;
    if (inputs.length === 0) return { added: 0, skipped: 0, ids: [], results: [] };
    const deck = await this.getDeck(userId, deckId);
    if (!deck || !mayAdd(deck.access)) {
      return { added: 0, skipped: inputs.length, ids: [], results: inputs.map(() => null) };
    }
    const time = Date.now();
    const now = new Date(time).toISOString();
    // A deck lists its newest card first: each word is a moment older than the one before it.
    const createdAt = (index: number) => (inOrder ? new Date(time - index).toISOString() : now);
    const ids = inputs.map(() => crypto.randomUUID());
    // Whatever the way in (quick add, lookup, chat, import, copy), the stored word has no article:
    // a leading one only becomes the gender hint that the dictionary check confirms later.
    inputs = inputs.map((input) => normalizeEntry(input, deck.mode));
    const statements: InStatement[] = inputs.map((input, index) => ({
      sql: `INSERT OR IGNORE INTO cards
              (id, deck_id, user_id, text, answer, source_gender, target_gender, ipa,
               pos, lemma, family, fem_form, plural, audio_url, audio_url_es, audio_credit, audio_credit_es,
               audio_checked_at, example_fr, example_es, false_friend, note, verified_version, h_aspire, plural_only, epicene,
               other_plural, other_epicene, enriched_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        input.audioUrlEs ?? "",
        input.audioCredit ?? "",
        input.audioCreditEs ?? "",
        input.audioCheckedAt ?? "",
        input.exampleFr ?? "",
        input.exampleEs ?? "",
        input.falseFriend ? 1 : 0,
        input.note ?? "",
        input.verifiedVersion ?? 0,
        input.hAspire ? 1 : 0,
        input.pluralOnly ? 1 : 0,
        input.epicene ? 1 : 0,
        input.otherPlural ? 1 : 0,
        input.otherEpicene ? 1 : 0,
        input.enrichedAt ?? "",
        createdAt(index),
        now,
      ],
    }));
    statements.push({ sql: "UPDATE decks SET updated_at = ? WHERE id = ?", args: [now, deckId] });
    const results = await this.client.batch(statements, "write");
    let added = 0;
    const addedIds: string[] = [];
    const perInput: (string | null)[] = [];
    results.slice(0, inputs.length).forEach((result, index) => {
      if (Number(result.rowsAffected ?? 0) > 0) {
        added++;
        addedIds.push(ids[index]);
        perInput.push(ids[index]);
      } else {
        perInput.push(null);
      }
    });
    return { added, skipped: inputs.length - added, ids: addedIds, results: perInput };
  }

  /** Edit a card's content. Requires the right to change it (`mayEditCard`). */
  async updateCard(userId: string, cardId: string, patch: CardPatch): Promise<Card | null> {
    await this.schema;
    const existing = await this.getCard(userId, cardId);
    if (!existing) return null;
    const deck = await this.getDeck(userId, existing.deckId);
    if (!deck || !mayEditCard(deck.access, existing.userId, userId)) return null;
    const asWritten = patch;
    // Edits follow the same rule as new cards: no article in the stored word.
    patch = normalizeEntry({ ...patch, text: patch.text ?? existing.text, answer: patch.answer ?? existing.answer }, deck.mode);
    const updated: Card = {
      ...existing,
      text: patch.text ?? existing.text,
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
      audioUrlEs: patch.audioUrlEs ?? existing.audioUrlEs,
      audioCredit: patch.audioCredit ?? existing.audioCredit,
      audioCreditEs: patch.audioCreditEs ?? existing.audioCreditEs,
      audioCheckedAt: patch.audioCheckedAt ?? existing.audioCheckedAt,
      exampleFr: patch.exampleFr ?? existing.exampleFr,
      exampleEs: patch.exampleEs ?? existing.exampleEs,
      falseFriend: patch.falseFriend ?? existing.falseFriend,
      note: patch.note ?? existing.note,
      updatedAt: new Date().toISOString(),
    };
    const textChanged = patch.text !== undefined && patch.text !== existing.text;
    const answerChanged = patch.answer !== undefined && patch.answer !== existing.answer;
    // The audio and word data of the word being learnt no longer describe the new spelling.
    const frenchChanged = learntIsSource(deck.mode) ? textChanged : answerChanged;
    if (frenchChanged) {
      // The word changed: everything the dictionary said about the old one is void.
      updated.verifiedVersion = 0;
      updated.hAspire = false;
      updated.pluralOnly = false;
      updated.epicene = false;
      // The edit form re-submits every derived field with its OLD value, so only a value that really
      // differs from the stored one counts as typed by the user; everything else is reset and re-enriched.
      const typed = (value: string | undefined, old: string) => (value !== undefined && value !== old ? value : "");
      updated.audioUrl = typed(patch.audioUrl, existing.audioUrl);
      updated.audioCredit = typed(patch.audioCredit, existing.audioCredit);
      updated.audioCheckedAt = "";
      updated.ipa = typed(patch.ipa, existing.ipa);
      updated.plural = typed(patch.plural, existing.plural);
      updated.femForm = typed(patch.femForm, existing.femForm);
      updated.exampleFr = typed(patch.exampleFr, existing.exampleFr);
      updated.exampleEs = typed(patch.exampleEs, existing.exampleEs);
      updated.pos = typed(patch.pos, existing.pos);
      updated.lemma = typed(patch.lemma, existing.lemma);
      updated.family = typed(patch.family, existing.family);
      // The warning of a false friend was about the old word.
      if (updated.note !== "" && updated.note === falseFriend(learntIsSource(deck.mode) ? existing.text : existing.answer, learntLang(deck.mode), otherLang(deck.mode))) {
        updated.note = "";
        updated.falseFriend = false;
      }
      // The French word's own gender (front gender in fr→es decks, answer gender otherwise).
      if (learntIsSource(deck.mode)) {
        updated.sourceGender = patch.sourceGender !== undefined && patch.sourceGender !== existing.sourceGender ? patch.sourceGender : "";
      } else {
        updated.targetGender = patch.targetGender !== undefined && patch.targetGender !== existing.targetGender ? patch.targetGender : "";
      }
    }
    // The Spanish word was edited: its recording belongs to the old spelling (the background retry finds a new one).
    const spanishChanged = learntIsSource(deck.mode) ? answerChanged : textChanged;
    if (spanishChanged) {
      updated.audioUrlEs = patch.audioUrlEs ?? "";
      updated.audioCreditEs = patch.audioCreditEs ?? "";
      updated.audioCheckedAt = "";
    }
    // Another translation is another meaning (la livre = la libra, le livre = el libro): the card is checked
    // again, and until then only what this very edit says about the genders counts. A second translation
    // written behind the first one changes nothing.
    const { source, target } = MODE_LANGS[deck.mode];
    const main = (card: Card) => (learntIsSource(deck.mode) ? mainWord(card.answer, target) : mainWord(card.text, source)).toLowerCase();
    const meaningChanged = main(updated) !== main(existing);
    if (meaningChanged) {
      const said = (side: "text" | "answer", key: "sourceGender" | "targetGender", lang: Lang): Gender =>
        asWritten[key] !== undefined && asWritten[key] !== existing[key] ? asWritten[key]! : stripLeadingArticle(asWritten[side] ?? "", lang).gender;
      updated.sourceGender = said("text", "sourceGender", source);
      updated.targetGender = said("answer", "targetGender", target);
      updated.verifiedVersion = 0;
      updated.otherPlural = false;
      updated.otherEpicene = false;
      // "Une livre fait 500 grammes = Una libra…" is no example of el libro: the sentence goes with its meaning.
      const untouched = updated.exampleFr === existing.exampleFr && updated.exampleEs === existing.exampleEs;
      if (untouched && says(existing.exampleEs, main(existing)) && !says(existing.exampleEs, main(updated))) {
        updated.exampleFr = "";
        updated.exampleEs = "";
      }
    }
    const sets = ["text = ?", "answer = ?", "source_gender = ?", "target_gender = ?", "ipa = ?"];
    const args: (string | number)[] = [
      updated.text,
      updated.answer,
      updated.sourceGender,
      updated.targetGender,
      updated.ipa,
    ];
    for (const [key, column] of CARD_FIELDS) {
      sets.push(`${column} = ?`);
      args.push(String(updated[key as keyof Card] ?? ""));
    }
    if (frenchChanged || meaningChanged) sets.push("enriched_at = ''", "verified_version = 0", "better = ''");
    if (frenchChanged) sets.push("h_aspire = 0", "plural_only = 0", "epicene = 0");
    if (meaningChanged) sets.push("other_plural = 0", "other_epicene = 0");
    sets.push("false_friend = ?", "updated_at = ?");
    args.push(updated.falseFriend ? 1 : 0, updated.updatedAt, cardId);
    try {
      await this.client.execute({
        sql: `UPDATE cards SET ${sets.join(", ")} WHERE id = ?`,
        args,
      });
    } catch (error) {
      if (/unique|constraint/i.test(String(error))) throw new DuplicateCardError();
      throw error;
    }
    return updated;
  }

  /**
   * Gives the `chosen` cards of a deck the better translation they were offered; the offers of all its cards are over
   * then. Requires owner or edit access. Returns how many cards changed.
   */
  async takeBetter(userId: string, deckId: string, chosen: ReadonlySet<string>): Promise<number> {
    await this.schema;
    const access = (await this.getDeck(userId, deckId))?.access;
    if (!access || !mayEdit(access)) return 0;
    const offers = await this.client.execute({ sql: "SELECT id, better FROM cards WHERE deck_id = ? AND better <> ''", args: [deckId] });
    let changed = 0;
    for (const row of offers.rows.filter((row) => chosen.has(String(row.id)))) {
      try {
        if (await this.updateCard(userId, String(row.id), { answer: String(row.better) })) changed++;
      } catch (error) {
        // The deck already has a card with that translation.
        if (!(error instanceof DuplicateCardError)) throw error;
      }
    }
    await this.client.execute({ sql: "UPDATE cards SET better = '' WHERE deck_id = ? AND better <> ''", args: [deckId] });
    return changed;
  }

  /** Delete a card (and everyone's progress on it). Requires the right to change it (`mayEditCard`). */
  async deleteCard(userId: string, cardId: string): Promise<Card | null> {
    await this.schema;
    const card = await this.getCard(userId, cardId);
    if (!card) return null;
    const access = (await this.getDeck(userId, card.deckId))?.access;
    if (!access || !mayEditCard(access, card.userId, userId)) return null;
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

  // -- bulk card operations ---------------------------------------------------
  // Each id is checked on its own with the rules of the single-item routes:
  // delete / move need the right to change the card, copy and
  // reset-progress only need to see it. Items that do not pass are reported
  // as skipped, never as errors.

  /** The visible cards among `ids`, with the user's access to their deck and the deck's direction. */
  private async visibleCards(
    userId: string,
    ids: string[],
  ): Promise<Map<string, { card: Card; access: DeckAccess; mode: Mode }>> {
    const out = new Map<string, { card: Card; access: DeckAccess; mode: Mode }>();
    if (ids.length === 0) return out;
    const result = await this.client.execute({
      sql: `SELECT ${CARD_SELECT}, d.mode AS deck_mode, ${ACCESS_SQL} AS access
            FROM cards c
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN card_progress p ON 0
            WHERE c.id IN (${ids.map(() => "?").join(", ")}) AND ${VISIBLE_SQL}`,
      args: [userId, userId, ...ids, userId, userId],
    });
    for (const row of result.rows) {
      const card = toCard(row);
      out.set(card.id, {
        card,
        access: toAccess(row.access),
        mode: isMode(row.deck_mode) ? row.deck_mode : "esfr",
      });
    }
    return out;
  }

  /** Delete cards (and everyone's progress on them), exactly like `deleteCard`. */
  async deleteCards(userId: string, ids: string[]): Promise<BulkResult> {
    await this.schema;
    const unique = [...new Set(ids)];
    const visible = await this.visibleCards(userId, unique);
    const result: BulkResult = { done: [], skipped: [] };
    for (const id of unique) {
      const found = visible.get(id);
      if (!found) result.skipped.push({ id, reason: "not-found" });
      else if (!mayEditCard(found.access, found.card.userId, userId)) result.skipped.push({ id, reason: "forbidden" });
      else result.done.push(id);
    }
    if (result.done.length > 0) {
      const marks = result.done.map(() => "?").join(", ");
      await this.client.batch(
        [
          { sql: `DELETE FROM card_progress WHERE card_id IN (${marks})`, args: result.done },
          { sql: `DELETE FROM user_card_extras WHERE card_id IN (${marks})`, args: result.done },
          { sql: `DELETE FROM cards WHERE id IN (${marks})`, args: result.done },
        ],
        "write",
      );
    }
    return result;
  }

  /** Check the target of a move / copy: a deck the user can add to. Returns skip reasons for every id otherwise. */
  private async editableTarget(
    userId: string,
    targetDeckId: string,
  ): Promise<{ deck: Deck } | { reason: "not-found" | "forbidden" }> {
    const deck = await this.getDeck(userId, targetDeckId);
    if (!deck) return { reason: "not-found" };
    if (!mayAdd(deck.access)) return { reason: "forbidden" };
    return { deck };
  }

  /**
   * Move cards to another deck, keeping every user's progress (it hangs on the
   * card id). Needs the right to change the card and to add to the target; cards that already exist in the
   * target (same text and answer) stay where they are and are reported as
   * duplicates. Decks with a different direction are refused.
   */
  async moveCards(userId: string, ids: string[], targetDeckId: string): Promise<BulkResult> {
    await this.schema;
    const unique = [...new Set(ids)];
    const result: BulkResult = { done: [], skipped: [] };
    const target = await this.editableTarget(userId, targetDeckId);
    if ("reason" in target) {
      result.skipped = unique.map((id) => ({ id, reason: target.reason }));
      return result;
    }
    const visible = await this.visibleCards(userId, unique);
    const candidates: { id: string; fromDeck: string }[] = [];
    for (const id of unique) {
      const found = visible.get(id);
      if (!found) result.skipped.push({ id, reason: "not-found" });
      else if (!mayEditCard(found.access, found.card.userId, userId)) result.skipped.push({ id, reason: "forbidden" });
      else if (found.card.deckId === targetDeckId) result.skipped.push({ id, reason: "same-deck" });
      else if (found.mode !== target.deck.mode) result.skipped.push({ id, reason: "mode-mismatch" });
      else candidates.push({ id, fromDeck: found.card.deckId });
    }
    if (candidates.length === 0) return result;

    const now = new Date().toISOString();
    const touched = [...new Set([targetDeckId, ...candidates.map((c) => c.fromDeck)])];
    const results = await this.client.batch(
      [
        ...candidates.map((c) => ({
          sql: "UPDATE OR IGNORE cards SET deck_id = ? WHERE id = ?",
          args: [targetDeckId, c.id],
        })),
        {
          sql: `UPDATE decks SET updated_at = ? WHERE id IN (${touched.map(() => "?").join(", ")})`,
          args: [now, ...touched],
        },
      ],
      "write",
    );
    candidates.forEach((c, index) => {
      if (Number(results[index].rowsAffected ?? 0) > 0) result.done.push(c.id);
      else result.skipped.push({ id: c.id, reason: "duplicate" });
    });
    return result;
  }

  /**
   * Copy cards (content only, no progress) into a deck the user can add to.
   * The source cards only need to be visible. Duplicates are reported as skipped.
   */
  async copyCards(userId: string, ids: string[], targetDeckId: string): Promise<BulkResult> {
    await this.schema;
    const unique = [...new Set(ids)];
    const result: BulkResult = { done: [], skipped: [] };
    const target = await this.editableTarget(userId, targetDeckId);
    if ("reason" in target) {
      result.skipped = unique.map((id) => ({ id, reason: target.reason }));
      return result;
    }
    const visible = await this.visibleCards(userId, unique);
    const sources: Card[] = [];
    for (const id of unique) {
      const found = visible.get(id);
      if (!found) result.skipped.push({ id, reason: "not-found" });
      else if (found.mode !== target.deck.mode) result.skipped.push({ id, reason: "mode-mismatch" });
      else sources.push(found.card);
    }
    if (sources.length === 0) return result;

    const added = await this.addCards(
      userId,
      targetDeckId,
      sources.map((card) => ({ ...card })),
    );
    const created: { from: string; id: string }[] = [];
    sources.forEach((card, index) => {
      const newId = added.results[index];
      if (newId) {
        result.done.push(card.id);
        created.push({ from: card.id, id: newId });
      } else {
        result.skipped.push({ id: card.id, reason: "duplicate" });
      }
    });
    if (created.length > 0) result.created = created;
    return result;
  }

  /** Forget the user's own progress on cards they can see (other people's progress is untouched). */
  async resetMyProgress(userId: string, ids: string[]): Promise<BulkResult> {
    await this.schema;
    const unique = [...new Set(ids)];
    const visible = await this.visibleCards(userId, unique);
    const result: BulkResult = { done: [], skipped: [] };
    for (const id of unique) {
      if (visible.has(id)) result.done.push(id);
      else result.skipped.push({ id, reason: "not-found" });
    }
    if (result.done.length > 0) {
      await this.client.execute({
        sql: `DELETE FROM card_progress WHERE user_id = ? AND card_id IN (${result.done.map(() => "?").join(", ")})`,
        args: [userId, ...result.done],
      });
    }
    return result;
  }

  /**
   * What deleting would cost other people, for the confirm sheet. With
   * `deckIds`: the user's own decks among them (only owners can delete a deck);
   * with `cardIds`: the cards among them the user may delete. Returns how many
   * decks and cards that is and how many *other* users have progress on them.
   */
  async learnersAffected(
    userId: string,
    scope: { deckIds?: string[]; cardIds?: string[] },
  ): Promise<{ decks: number; cards: number; learners: number }> {
    await this.schema;
    const empty = { decks: 0, cards: 0, learners: 0 };
    if (scope.deckIds) {
      const wanted = [...new Set(scope.deckIds)];
      if (wanted.length === 0) return empty;
      const marks = wanted.map(() => "?").join(", ");
      const owned = await this.client.execute({
        sql: `SELECT id FROM decks WHERE user_id = ? AND id IN (${marks})`,
        args: [userId, ...wanted],
      });
      const deckIds = owned.rows.map((row) => String(row.id));
      if (deckIds.length === 0) return empty;
      const inDecks = deckIds.map(() => "?").join(", ");
      const counts = await this.client.execute({
        sql: `SELECT (SELECT COUNT(*) FROM cards WHERE deck_id IN (${inDecks})) AS cards,
                     (SELECT COUNT(DISTINCT p.user_id) FROM card_progress p
                        JOIN cards c ON c.id = p.card_id
                       WHERE c.deck_id IN (${inDecks}) AND p.user_id != ?) AS learners`,
        args: [...deckIds, ...deckIds, userId],
      });
      return {
        decks: deckIds.length,
        cards: Number(counts.rows[0]?.cards ?? 0),
        learners: Number(counts.rows[0]?.learners ?? 0),
      };
    }
    const wanted = [...new Set(scope.cardIds ?? [])];
    const visible = await this.visibleCards(userId, wanted);
    const editable = [...visible.values()].filter((entry) => mayEditCard(entry.access, entry.card.userId, userId));
    if (editable.length === 0) return empty;
    const cardIds = editable.map((entry) => entry.card.id);
    const learners = await this.client.execute({
      sql: `SELECT COUNT(DISTINCT user_id) AS n FROM card_progress
            WHERE user_id != ? AND card_id IN (${cardIds.map(() => "?").join(", ")})`,
      args: [userId, ...cardIds],
    });
    return {
      decks: new Set(editable.map((entry) => entry.card.deckId)).size,
      cards: cardIds.length,
      learners: Number(learners.rows[0]?.n ?? 0),
    };
  }

  // -- enrichment (system writes, no access check: callers check access) ----

  /** Cards of a deck whose word data has not been completed yet. */
  async cardsToEnrich(
    deckId: string,
    limit: number,
    opts: { verifyOnly?: boolean; now?: Date } = {},
  ): Promise<{ cards: Card[]; remaining: number }> {
    await this.schema;
    // Cards checked with older rules are verified again (at most once per VERIFY_RETRY_MS, so a
    // dictionary outage never makes the background loop spin).
    const retryBefore = new Date((opts.now ?? new Date()).getTime() - VERIFY_RETRY_MS).toISOString();
    const pending = opts.verifyOnly
      ? "c.verified_version < ? AND c.enriched_at <> '' AND c.enriched_at < ?"
      : "(c.enriched_at = '' OR (c.verified_version < ? AND c.enriched_at < ?))";
    const args = [deckId, VERIFY_VERSION, retryBefore];
    // limit 0 is "just count": no need to read cards.
    const result =
      limit > 0
        ? await this.client.execute({
            sql: `SELECT ${CARD_SELECT} FROM cards c
                  LEFT JOIN card_progress p ON 0
                  WHERE c.deck_id = ? AND ${pending}
                  ORDER BY c.created_at ASC LIMIT ?`,
            args: [...args, limit],
          })
        : { rows: [] };
    const count = await this.client.execute({
      sql: `SELECT COUNT(*) AS n FROM cards c WHERE c.deck_id = ? AND ${pending}`,
      args,
    });
    return { cards: result.rows.map(toCard), remaining: Number(count.rows[0]?.n ?? 0) };
  }

  /**
   * Enriched cards still without a recording (either language) that were last looked up before
   * `cutoff` (an ISO time; never looked up counts as before). `remaining` counts all of them.
   */
  async cardsToRetryAudio(deckId: string, limit: number, cutoff: string): Promise<{ cards: Card[]; remaining: number }> {
    await this.schema;
    const where = `c.deck_id = ? AND c.enriched_at <> '' AND (c.audio_url = '' OR c.audio_url_es = '')
                   AND (c.audio_checked_at = '' OR c.audio_checked_at < ?)`;
    const result =
      limit > 0
        ? await this.client.execute({
            sql: `SELECT ${CARD_SELECT} FROM cards c LEFT JOIN card_progress p ON 0
                  WHERE ${where} ORDER BY c.audio_checked_at ASC, c.created_at ASC LIMIT ?`,
            args: [deckId, cutoff, limit],
          })
        : { rows: [] };
    const count = await this.client.execute({ sql: `SELECT COUNT(*) AS n FROM cards c WHERE ${where}`, args: [deckId, cutoff] });
    return { cards: result.rows.map(toCard), remaining: Number(count.rows[0]?.n ?? 0) };
  }

  /** How many cards of a deck have a native recording of the French word. */
  async audioCoverage(deckId: string): Promise<{ total: number; withRecording: number; retryable: number }> {
    await this.schema;
    const cutoff = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const result = await this.client.execute({
      sql: `SELECT COUNT(*) AS total, SUM(audio_url <> '') AS rec,
                   SUM(enriched_at <> '' AND (audio_url = '' OR audio_url_es = '')
                       AND (audio_checked_at = '' OR audio_checked_at < ?)) AS retry
            FROM cards WHERE deck_id = ?`,
      args: [cutoff, deckId],
    });
    const row = result.rows[0];
    return { total: Number(row?.total ?? 0), withRecording: Number(row?.rec ?? 0), retryable: Number(row?.retry ?? 0) };
  }

  /**
   * Write automatically found word data; only empty fields are filled unless `overwrite`. `checkedAt` is when the words
   * of the card were looked up: now, or "" for a card that the page of its deck completes, like a new one.
   */
  async applyEnrichment(cardId: string, patch: CardPatch, overwrite: (keyof CardPatch)[] = [], checkedAt = new Date().toISOString()): Promise<void> {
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
      if (value === undefined) return;
      // An empty value only counts as "clear it" for a field the caller asked to overwrite.
      const clearable: (keyof CardPatch)[] = ["sourceGender", "targetGender", "ipa", "pos", "exampleFr", "exampleEs"];
      if (value === "" && !(overwrite.includes(key) && clearable.includes(key))) return;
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
    // Dictionary-verified facts replace whatever was stored before.
    const facts = [["hAspire", "h_aspire"], ["pluralOnly", "plural_only"], ["epicene", "epicene"], ["otherPlural", "other_plural"], ["otherEpicene", "other_epicene"]] as const;
    for (const [key, column] of facts) {
      if (patch[key] !== undefined) {
        sets.push(`${column} = ?`);
        args.push(patch[key] ? 1 : 0);
      }
    }
    if (patch.verifiedVersion !== undefined) {
      sets.push("verified_version = ?");
      args.push(patch.verifiedVersion);
    }
    if (patch.better !== undefined) {
      sets.push("better = ?");
      args.push(patch.better);
    }
    // Cleaned-up words (article stripped, concise answer). The unique index may refuse a duplicate: then it stays.
    const words = [patch.text !== undefined && patch.text !== card.text ? ["text", patch.text] : null, patch.answer !== undefined && patch.answer !== card.answer ? ["answer", patch.answer] : null];
    const setWords = words.filter((w): w is string[] => w !== null);
    sets.push("enriched_at = ?");
    args.push(checkedAt, cardId);
    const update = (extra: string[][]) =>
      this.client.execute({
        sql: `UPDATE cards SET ${[...extra.map(([column]) => `${column} = ?`), ...sets].join(", ")} WHERE id = ?`,
        args: [...extra.map(([, value]) => value), ...args],
      });
    try {
      await update(setWords);
    } catch (error) {
      if (setWords.length === 0 || !/unique|constraint/i.test(String(error))) throw error;
      await update([]); // the cleaned-up text duplicates another card of the deck: keep the old words
    }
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
    if (!(await this.getDeck(userId, deckId))) return new Map<string, Mnemonic[]>();
    return this.mnemonicsForDecks(userId, [deckId]);
  }

  /** Same as `listMnemonics` for decks the caller already checked access to, in one query. */
  async mnemonicsForDecks(userId: string, deckIds: string[]): Promise<Map<string, Mnemonic[]>> {
    await this.schema;
    const out = new Map<string, Mnemonic[]>();
    const ids = [...new Set(deckIds)];
    if (ids.length === 0) return out;
    const result = await this.client.execute({
      sql: `SELECT e.card_id, e.user_id, e.mnemonic,
                   COALESCE(u.display_name, '') AS display_name,
                   COALESCE(u.avatar, '') AS avatar
            FROM user_card_extras e
            JOIN cards c ON c.id = e.card_id AND c.deck_id IN (${ids.map(() => "?").join(", ")})
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN users u ON u.email = e.user_id
            WHERE e.mnemonic != '' AND (
              e.user_id = ? OR e.user_id = d.user_id OR EXISTS (
                SELECT 1 FROM deck_shares s
                JOIN group_members m1 ON m1.group_id = s.group_id AND m1.user_id = ?
                JOIN group_members m2 ON m2.group_id = s.group_id AND m2.user_id = e.user_id
                WHERE s.deck_id = d.id))
            ORDER BY CASE WHEN e.user_id = ? THEN 0 ELSE 1 END, e.updated_at DESC`,
      args: [...ids, userId, userId, userId],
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
