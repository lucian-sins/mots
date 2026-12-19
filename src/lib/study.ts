/**
 * Spaced repetition study engine.
 *
 * Scheduling uses FSRS-7 through ts-fsrs v6 (`DefaultScheduler`). The full
 * scheduler state is stored as JSON in cards.fsrs (Dates are serialized to ISO
 * strings and revived on load); cards.due mirrors the due date for cheap
 * queue filtering. Every review is appended to review_logs for stats.
 */

import type { Client } from "@libsql/client";
import { DefaultScheduler } from "ts-fsrs";
import { ensureSchema, getDb } from "./db";
import { DeckRepo, type Card, type Deck } from "./decks";
import { type Gender, type Lang, type Mode, MODE_LANGS } from "./lang";

export interface Intervals {
  again: string;
  hard: string;
  good: string;
  easy: string;
}

export interface StudyCard {
  id: string;
  deckId: string;
  deckName: string;
  mode: Mode;
  articleMode: Deck["articleMode"];
  typingMode: boolean;
  sourceLang: Lang;
  targetLang: Lang;
  text: string;
  answer: string;
  sourceGender: Gender;
  targetGender: Gender;
  ipa: string;
  isNew: boolean;
  intervals: Intervals;
}

export type ReviewOutcome =
  | { ok: true; due: string; scheduledDays: number; state: number }
  | { ok: false; status: number; error: string };

export interface ActivityDay {
  day: string; // YYYY-MM-DD (UTC)
  count: number;
}

export interface StudyStats {
  totalCards: number;
  dueNow: number;
  newCards: number;
  reviewsToday: number;
  totalReviews: number;
  streakDays: number;
  retentionLast30: number; // % of reviews not rated Again, last 30 days
  ratingsLast30: { again: number; hard: number; good: number; easy: number };
  activity: ActivityDay[];
}

/** Structural view of the ts-fsrs v6 scheduler (FSRS-7 card shape). */
export interface FsrsCard {
  dueAt: Date;
  lastReviewAt: Date | null;
  state: number;
  scheduledDays: number;
  [key: string]: unknown;
}

interface Scheduler {
  newCard(input: { now: Date }): FsrsCard;
  preview(input: { card: FsrsCard; now: Date }): Iterable<{ grade: number; card: FsrsCard }>;
  review(input: { card: FsrsCard; grade: number; now: Date }): {
    card: FsrsCard;
    revlog: unknown;
  };
}

let schedulerPromise: Promise<Scheduler> | null = null;

/** Shared FSRS scheduler (FSRS-7, desired retention 0.9, fuzzing on). */
export function getScheduler(): Promise<Scheduler> {
  if (!schedulerPromise) {
    schedulerPromise = DefaultScheduler({
      desiredRetention: 0.9,
      enableFuzz: true,
    }) as unknown as Promise<Scheduler>;
  }
  return schedulerPromise;
}

/** FSRS card state from JSON, reviving ISO date strings back to Date objects. */
export function reviveFsrsCard(json: string): FsrsCard | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    if (!raw || typeof raw !== "object") return null;
    for (const key of ["dueAt", "lastReviewAt"]) {
      const value = raw[key];
      if (typeof value === "string") raw[key] = new Date(value);
    }
    return raw as unknown as FsrsCard;
  } catch {
    return null;
  }
}

const MINUTE = 60_000;

export function formatInterval(dueAt: Date, now: Date): string {
  const ms = dueAt.getTime() - now.getTime();
  if (ms <= 0) return "<1m";
  const minutes = ms / MINUTE;
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)}h`;
  const days = hours / 24;
  if (days < 30) return `${Math.max(1, Math.round(days))}d`;
  const months = days / 30.44;
  if (months < 12) return `${Math.round(months)}mo`;
  return `${(days / 365.25).toFixed(1)}y`;
}

async function previewIntervals(
  scheduler: Scheduler,
  card: FsrsCard,
  now: Date,
): Promise<Intervals> {
  const out: Intervals = { again: "", hard: "", good: "", easy: "" };
  const items = [...scheduler.preview({ card, now })];
  for (const item of items) {
    const label = formatInterval(item.card.dueAt, now);
    if (item.grade === 1) out.again = label;
    else if (item.grade === 2) out.hard = label;
    else if (item.grade === 3) out.good = label;
    else if (item.grade === 4) out.easy = label;
  }
  return out;
}

function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

const DAY_MS = 86_400_000;

export class StudyService {
  private readonly repo: DeckRepo;
  private readonly schema: Promise<void>;

  constructor(
    private readonly client: Client = getDb(),
    repo?: DeckRepo,
  ) {
    this.repo = repo ?? new DeckRepo(client);
    this.schema = ensureSchema(client);
  }

  /**
   * Build the review queue for one deck or all decks (deckId = null).
   * Due reviews come first (ordered by due date), then new cards within each
   * deck's daily new-card allowance.
   */
  async buildQueue(
    userId: string,
    deckId: string | null,
    now: Date = new Date(),
  ): Promise<{ cards: StudyCard[]; deck: Deck | null }> {
    await this.schema;
    const scheduler = await getScheduler();
    const nowMs = now.getTime();

    let decks: Deck[];
    let selectedDeck: Deck | null = null;
    if (deckId) {
      selectedDeck = await this.repo.getDeck(userId, deckId);
      decks = selectedDeck ? [selectedDeck] : [];
    } else {
      decks = await this.repo.listDecks(userId);
    }
    if (decks.length === 0) return { cards: [], deck: selectedDeck };

    const todayStart = utcDayStart(now).toISOString();
    const introducedResult = await this.client.execute({
      sql: `SELECT deck_id, COUNT(*) AS n FROM review_logs
            WHERE user_id = ? AND was_new = 1 AND reviewed_at >= ?
            GROUP BY deck_id`,
      args: [userId, todayStart],
    });
    const introduced = new Map<string, number>();
    for (const row of introducedResult.rows) {
      introduced.set(String(row.deck_id), Number(row.n ?? 0));
    }

    const duePool: { deck: Deck; card: Card; dueMs: number }[] = [];
    const newPools: { deck: Deck; cards: Card[] }[] = [];

    for (const deck of decks) {
      const cards = await this.repo.listCards(userId, deck.id);
      const due: { card: Card; dueMs: number }[] = [];
      const fresh: Card[] = [];
      for (const card of cards) {
        if (card.fsrs) {
          const state = reviveFsrsCard(card.fsrs);
          if (!state) {
            fresh.push(card);
            continue;
          }
          const dueMs = Date.parse(card.due || state.dueAt.toISOString());
          if (!Number.isFinite(dueMs) || dueMs <= nowMs) due.push({ card, dueMs: Number.isFinite(dueMs) ? dueMs : 0 });
        } else {
          fresh.push(card);
        }
      }
      due.sort((a, b) => a.dueMs - b.dueMs);
      const reviewCap = deck.reviewsPerDay > 0 ? deck.reviewsPerDay : due.length;
      for (const item of due.slice(0, reviewCap)) {
        duePool.push({ deck, card: item.card, dueMs: item.dueMs });
      }
      const remainingNew = Math.max(0, deck.newPerDay - (introduced.get(deck.id) ?? 0));
      if (remainingNew > 0 && fresh.length > 0) {
        newPools.push({ deck, cards: fresh.slice(0, remainingNew) });
      }
    }

    duePool.sort((a, b) => a.dueMs - b.dueMs);

    // Round-robin new cards across decks.
    const newPool: { deck: Deck; card: Card }[] = [];
    let addedAny = true;
    while (addedAny) {
      addedAny = false;
      for (const pool of newPools) {
        const next = pool.cards.shift();
        if (next) {
          newPool.push({ deck: pool.deck, card: next });
          addedAny = true;
        }
      }
    }

    const selected = [
      ...duePool.map((item) => ({ deck: item.deck, card: item.card, isNew: false })),
      ...newPool.map((item) => ({ deck: item.deck, card: item.card, isNew: true })),
    ];

    const queue: StudyCard[] = [];
    for (const item of selected) {
      const existing = item.isNew ? null : reviveFsrsCard(item.card.fsrs);
      const state: FsrsCard = existing ?? scheduler.newCard({ now });
      const intervals = await previewIntervals(scheduler, state, now);
      const { source, target } = MODE_LANGS[item.deck.mode];
      queue.push({
        id: item.card.id,
        deckId: item.deck.id,
        deckName: item.deck.name,
        mode: item.deck.mode,
        articleMode: item.deck.articleMode,
        typingMode: item.deck.typingMode,
        sourceLang: source,
        targetLang: target,
        text: item.card.text,
        answer: item.card.answer,
        sourceGender: item.card.sourceGender,
        targetGender: item.card.targetGender,
        ipa: item.card.ipa,
        isNew: item.isNew,
        intervals,
      });
    }
    return { cards: queue, deck: selectedDeck };
  }

  /** Record a review: apply FSRS scheduling to the card and log the review. */
  async submitReview(
    userId: string,
    cardId: string,
    rating: number,
    durationMs: number,
    now: Date = new Date(),
  ): Promise<ReviewOutcome> {
    await this.schema;
    if (![1, 2, 3, 4].includes(rating)) {
      return { ok: false, status: 400, error: "Rating must be 1 (again), 2 (hard), 3 (good) or 4 (easy)." };
    }
    const card = await this.repo.getCard(userId, cardId);
    if (!card) return { ok: false, status: 404, error: "Card not found." };
    const deck = await this.repo.getDeck(userId, card.deckId);
    if (!deck) return { ok: false, status: 404, error: "Deck not found." };

    const scheduler = await getScheduler();
    const wasNew = !card.fsrs;
    const current =
      (card.fsrs ? reviveFsrsCard(card.fsrs) : null) ?? scheduler.newCard({ now });
    const result = scheduler.review({ card: current, grade: rating, now });

    const dueIso = result.card.dueAt.toISOString();
    const nowIso = now.toISOString();
    const fsrsJson = JSON.stringify(result.card);
    const duration = Math.max(0, Math.min(3_600_000, Math.round(Number(durationMs) || 0)));

    await this.client.batch(
      [
        {
          sql: "UPDATE cards SET fsrs = ?, due = ?, updated_at = ? WHERE id = ? AND user_id = ?",
          args: [fsrsJson, dueIso, nowIso, cardId, userId],
        },
        {
          sql: `INSERT INTO review_logs
                  (id, card_id, user_id, deck_id, rating, state, was_new, reviewed_at, duration_ms)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [
            crypto.randomUUID(),
            cardId,
            userId,
            card.deckId,
            rating,
            Number(result.card.state ?? 0),
            wasNew ? 1 : 0,
            nowIso,
            duration,
          ],
        },
      ],
      "write",
    );

    return {
      ok: true,
      due: dueIso,
      scheduledDays: Number(result.card.scheduledDays ?? 0),
      state: Number(result.card.state ?? 0),
    };
  }

  /** Due and new card counts per deck (for dashboard / deck page badges). */
  async deckCounts(
    userId: string,
    now: Date = new Date(),
  ): Promise<Map<string, { due: number; fresh: number }>> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT deck_id,
                   SUM(CASE WHEN fsrs != '' AND due != '' AND due <= ? THEN 1 ELSE 0 END) AS due,
                   SUM(CASE WHEN fsrs = '' THEN 1 ELSE 0 END) AS fresh
            FROM cards
            WHERE user_id = ?
            GROUP BY deck_id`,
      args: [now.toISOString(), userId],
    });
    const counts = new Map<string, { due: number; fresh: number }>();
    for (const row of result.rows) {
      counts.set(String(row.deck_id), {
        due: Number(row.due ?? 0),
        fresh: Number(row.fresh ?? 0),
      });
    }
    return counts;
  }

  /** Aggregate study statistics for the stats page. */
  async getStats(userId: string, now: Date = new Date()): Promise<StudyStats> {
    await this.schema;
    const nowIso = now.toISOString();
    const todayStart = utcDayStart(now).toISOString();
    const thirtyDaysAgo = new Date(utcDayStart(now).getTime() - 29 * DAY_MS).toISOString();

    const count = async (sql: string, args: (string | number)[]): Promise<number> => {
      const result = await this.client.execute({ sql, args });
      return Number(result.rows[0]?.n ?? 0);
    };

    const totalCards = await count("SELECT COUNT(*) AS n FROM cards WHERE user_id = ?", [userId]);
    const dueNow = await count(
      "SELECT COUNT(*) AS n FROM cards WHERE user_id = ? AND fsrs != '' AND due != '' AND due <= ?",
      [userId, nowIso],
    );
    const newCards = await count(
      "SELECT COUNT(*) AS n FROM cards WHERE user_id = ? AND fsrs = ''",
      [userId],
    );
    const reviewsToday = await count(
      "SELECT COUNT(*) AS n FROM review_logs WHERE user_id = ? AND reviewed_at >= ?",
      [userId, todayStart],
    );
    const totalReviews = await count(
      "SELECT COUNT(*) AS n FROM review_logs WHERE user_id = ?",
      [userId],
    );

    const ratingsResult = await this.client.execute({
      sql: "SELECT rating, COUNT(*) AS n FROM review_logs WHERE user_id = ? AND reviewed_at >= ? GROUP BY rating",
      args: [userId, thirtyDaysAgo],
    });
    const ratingsLast30 = { again: 0, hard: 0, good: 0, easy: 0 };
    for (const row of ratingsResult.rows) {
      const n = Number(row.n ?? 0);
      if (Number(row.rating) === 1) ratingsLast30.again = n;
      else if (Number(row.rating) === 2) ratingsLast30.hard = n;
      else if (Number(row.rating) === 3) ratingsLast30.good = n;
      else if (Number(row.rating) === 4) ratingsLast30.easy = n;
    }
    const total30 =
      ratingsLast30.again + ratingsLast30.hard + ratingsLast30.good + ratingsLast30.easy;
    const retentionLast30 =
      total30 > 0 ? Math.round(((total30 - ratingsLast30.again) / total30) * 100) : 0;

    // 14-day activity (UTC days, oldest first)
    const startDay = new Date(utcDayStart(now).getTime() - 13 * DAY_MS);
    const activityResult = await this.client.execute({
      sql: `SELECT substr(reviewed_at, 1, 10) AS day, COUNT(*) AS n
            FROM review_logs WHERE user_id = ? AND reviewed_at >= ? GROUP BY day`,
      args: [userId, startDay.toISOString()],
    });
    const countsByDay = new Map<string, number>();
    for (const row of activityResult.rows) {
      countsByDay.set(String(row.day), Number(row.n ?? 0));
    }
    const activity: ActivityDay[] = [];
    for (let i = 0; i < 14; i++) {
      const day = dayKey(new Date(startDay.getTime() + i * DAY_MS));
      activity.push({ day, count: countsByDay.get(day) ?? 0 });
    }

    // Streak: consecutive days with at least one review (today or yesterday counts as start)
    const daysResult = await this.client.execute({
      sql: `SELECT DISTINCT substr(reviewed_at, 1, 10) AS day
            FROM review_logs WHERE user_id = ? ORDER BY day DESC LIMIT 400`,
      args: [userId],
    });
    const reviewDays = new Set(daysResult.rows.map((row) => String(row.day)));
    let cursor = utcDayStart(now);
    if (!reviewDays.has(dayKey(cursor))) cursor = new Date(cursor.getTime() - DAY_MS);
    let streakDays = 0;
    while (reviewDays.has(dayKey(cursor))) {
      streakDays++;
      cursor = new Date(cursor.getTime() - DAY_MS);
    }

    return {
      totalCards,
      dueNow,
      newCards,
      reviewsToday,
      totalReviews,
      streakDays,
      retentionLast30,
      ratingsLast30,
      activity,
    };
  }
}

let singleton: StudyService | null = null;

export function getStudy(): StudyService {
  singleton ??= new StudyService();
  return singleton;
}
