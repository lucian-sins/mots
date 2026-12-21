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
import { QUARTER_HOUR_BUCKET_SQL, addDaysToKey, quarterHourBucketStart, startOfZonedDay, zonedDayKey } from "./time";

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
  /** FSRS stability in days (0 for new cards). */
  stability: number;
  pos: string;
  plural: string;
  femForm: string;
  exampleFr: string;
  exampleEs: string;
  audioUrl: string;
  audioUrlEs: string;
  falseFriend: boolean;
  note: string;
  /** The learner's own memory trick. */
  mnemonic: string;
  /** Wrong options for the choice game (answers of other cards). */
  distractors: string[];
  /** Wrong options for reverse questions (fronts of other cards). */
  distractorsRev: string[];
}

export interface ReviewOptions {
  gameMode?: string;
  roundId?: string;
  correct?: boolean;
  errorKind?: string;
  xp?: number;
  /** Replay key: the same key from the same user is stored once (offline queue). */
  idemKey?: string;
}

export interface RoundInput {
  id: string;
  deckId: string;
  gameMode: string;
  challengeId: string;
  startedAt: string;
  cards: number;
  correct: number;
  bestCombo: number;
  newLearned: number;
  genderErrors: number;
}

export type ReviewOutcome =
  | { ok: true; due: string; scheduledDays: number; state: number; counted: boolean; duplicate?: true }
  | { ok: false; status: number; error: string };

export interface ActivityDay {
  day: string; // YYYY-MM-DD in the user's time zone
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
    timeZone = "UTC",
  ): Promise<{ cards: StudyCard[]; deck: Deck | null }> {
    await this.schema;
    const nowMs = now.getTime();

    let decks: Deck[];
    let selectedDeck: Deck | null = null;
    if (deckId) {
      selectedDeck = await this.repo.getDeck(userId, deckId);
      decks = selectedDeck ? [selectedDeck] : [];
    } else {
      decks = await this.repo.listStudyDecks(userId);
    }
    if (decks.length === 0) return { cards: [], deck: selectedDeck };

    const todayStart = startOfZonedDay(now, timeZone).toISOString();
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

    const queue = await this.toStudyCards(userId, selected, now);
    return { cards: queue, deck: selectedDeck };
  }

  /** Turn cards into StudyCards: intervals, stability, mnemonic and distractors. */
  async toStudyCards(
    userId: string,
    selected: { deck: Deck; card: Card; isNew: boolean }[],
    now: Date = new Date(),
  ): Promise<StudyCard[]> {
    const scheduler = await getScheduler();
    const deckIds = [...new Set(selected.map((item) => item.deck.id))];
    const pools = new Map<string, Card[]>();
    const tricks = new Map<string, string>();
    for (const deckId of deckIds) {
      pools.set(deckId, await this.repo.listCards(userId, deckId));
      for (const [cardId, list] of await this.repo.listMnemonics(userId, deckId)) {
        const mine = list.find((m) => m.userId === userId);
        if (mine) tricks.set(cardId, mine.mnemonic);
      }
    }
    const allCards = [...pools.values()].flat();
    const pick = (card: Card, field: "answer" | "text"): string[] => {
      const own = (pools.get(card.deckId) ?? []).filter((c) => c.id !== card.id);
      const pool = own.length >= 3 ? own : allCards.filter((c) => c.id !== card.id);
      const samePos = pool.filter((c) => c.pos && c.pos === card.pos);
      const source = samePos.length >= 3 ? samePos : pool;
      const values = [...new Set(source.map((c) => c[field]).filter((v) => v && v !== card[field]))];
      for (let i = values.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [values[i], values[j]] = [values[j], values[i]];
      }
      return values.slice(0, 3);
    };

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
        stability: Number((existing as { stability?: unknown } | null)?.stability ?? 0) || 0,
        pos: item.card.pos,
        plural: item.card.plural,
        femForm: item.card.femForm,
        exampleFr: item.card.exampleFr,
        exampleEs: item.card.exampleEs,
        audioUrl: item.card.audioUrl,
        audioUrlEs: item.card.audioUrlEs,
        falseFriend: item.card.falseFriend,
        note: item.card.note,
        mnemonic: tricks.get(item.card.id) ?? "",
        distractors: pick(item.card, "answer"),
        distractorsRev: pick(item.card, "text"),
      });
    }
    return queue;
  }

  /**
   * Cards to practise outside the schedule (single-game rounds, challenges,
   * "repeat my mistakes"). Practice answers are logged but only change the
   * FSRS schedule for cards that are actually due.
   */
  async practiceQueue(
    userId: string,
    input: { deckId?: string | null; cardIds?: string[]; size?: number; filter?: (card: Card) => boolean },
    now: Date = new Date(),
  ): Promise<StudyCard[]> {
    await this.schema;
    const decks = input.deckId
      ? [await this.repo.getDeck(userId, input.deckId)].filter((d): d is Deck => d !== null)
      : await this.repo.listStudyDecks(userId);
    const selected: { deck: Deck; card: Card; isNew: boolean }[] = [];
    const wanted = input.cardIds ? new Set(input.cardIds) : null;
    for (const deck of decks) {
      for (const card of await this.repo.listCards(userId, deck.id)) {
        if (wanted && !wanted.has(card.id)) continue;
        if (input.filter && !input.filter(card)) continue;
        selected.push({ deck, card, isNew: !card.fsrs });
      }
    }
    if (wanted && input.cardIds) {
      // Cards from decks the user can see but does not study (challenges, shared decks)
      for (const id of input.cardIds) {
        if (selected.some((s) => s.card.id === id)) continue;
        const card = await this.repo.getCard(userId, id);
        const deck = card ? await this.repo.getDeck(userId, card.deckId) : null;
        if (card && deck && (!input.filter || input.filter(card))) selected.push({ deck, card, isNew: !card.fsrs });
      }
    } else {
      // Learned cards first, then new ones; random within each group.
      selected.sort((a, b) => Number(a.isNew) - Number(b.isNew) || Math.random() - 0.5);
    }
    return this.toStudyCards(userId, selected.slice(0, input.size ?? 10), now);
  }

  /** Record a review: apply FSRS scheduling to the card and log the review. */
  async submitReview(
    userId: string,
    cardId: string,
    rating: number,
    durationMs: number,
    now: Date = new Date(),
    options: ReviewOptions = {},
  ): Promise<ReviewOutcome> {
    await this.schema;
    if (![1, 2, 3, 4].includes(rating)) {
      return { ok: false, status: 400, error: "Rating must be 1 (again), 2 (hard), 3 (good) or 4 (easy)." };
    }
    const card = await this.repo.getCard(userId, cardId);
    if (!card) return { ok: false, status: 404, error: "Card not found." };
    const deck = await this.repo.getDeck(userId, card.deckId);
    if (!deck) return { ok: false, status: 404, error: "Deck not found." };
    const idemKey = (options.idemKey ?? "").slice(0, 64);
    const repeated = (): ReviewOutcome => ({
      ok: true,
      due: card.due || now.toISOString(),
      scheduledDays: 0,
      state: 0,
      counted: false,
      duplicate: true,
    });
    if (idemKey && (await this.hasReviewKey(userId, idemKey))) return repeated();

    const scheduler = await getScheduler();
    const wasNew = !card.fsrs;
    const previous = card.fsrs ? reviveFsrsCard(card.fsrs) : null;
    const current = previous ?? scheduler.newCard({ now });
    // Practice on a card that is not due yet is logged, but does not move the schedule.
    const counted = wasNew || !card.due || Date.parse(card.due) <= now.getTime();
    const result = counted
      ? scheduler.review({ card: current, grade: rating, now })
      : { card: current, revlog: null };

    const dueIso = (result.card.dueAt instanceof Date ? result.card.dueAt : new Date(String(result.card.dueAt))).toISOString();
    const nowIso = now.toISOString();
    const fsrsJson = JSON.stringify(result.card);
    const duration = Math.max(0, Math.min(3_600_000, Math.round(Number(durationMs) || 0)));
    const log = {
      sql: `INSERT INTO review_logs
              (id, card_id, user_id, deck_id, rating, state, was_new, reviewed_at, duration_ms,
               game_mode, round_id, correct, xp, counted, error_kind, idem_key)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        crypto.randomUUID(),
        cardId,
        userId,
        card.deckId,
        rating,
        Number(result.card.state ?? 0),
        wasNew && counted ? 1 : 0,
        nowIso,
        duration,
        (options.gameMode ?? "flip").slice(0, 20),
        (options.roundId ?? "").slice(0, 64),
        options.correct === undefined ? (rating > 1 ? 1 : 0) : options.correct ? 1 : 0,
        Math.max(0, Math.min(100, Math.round(options.xp ?? 0))),
        counted ? 1 : 0,
        (options.errorKind ?? "").slice(0, 20),
        idemKey,
      ],
    };
    try {
      if (!counted) {
        await this.client.execute(log);
        return { ok: true, due: dueIso, scheduledDays: Number(result.card.scheduledDays ?? 0), state: Number(result.card.state ?? 0), counted };
      }

      await this.client.batch(
        [
          {
            sql: `INSERT INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at)
                  VALUES (?, ?, 'fwd', ?, ?, ?)
                  ON CONFLICT (user_id, card_id, direction) DO UPDATE SET
                    fsrs = excluded.fsrs, due = excluded.due, updated_at = excluded.updated_at`,
            args: [userId, cardId, fsrsJson, dueIso, nowIso],
          },
          log,
        ],
        "write",
      );

      return {
        ok: true,
        due: dueIso,
        scheduledDays: Number(result.card.scheduledDays ?? 0),
        state: Number(result.card.state ?? 0),
        counted,
      };
    } catch (error) {
      // Two copies of the same answer in flight: the unique index lets only one in.
      if (idemKey && (await this.hasReviewKey(userId, idemKey))) return repeated();
      throw error;
    }
  }

  private async hasReviewKey(userId: string, idemKey: string): Promise<boolean> {
    const found = await this.client.execute({
      sql: "SELECT 1 FROM review_logs WHERE user_id = ? AND idem_key = ?",
      args: [userId, idemKey],
    });
    return found.rows.length > 0;
  }

  /** Due and new card counts per deck the user studies (or can see, for deckIds). */
  async deckCounts(
    userId: string,
    now: Date = new Date(),
    deckIds?: string[],
  ): Promise<Map<string, { due: number; fresh: number }>> {
    await this.schema;
    const ids = deckIds ?? (await this.repo.listStudyDecks(userId)).map((deck) => deck.id);
    const counts = new Map<string, { due: number; fresh: number }>();
    if (ids.length === 0) return counts;
    const result = await this.client.execute({
      sql: `SELECT c.deck_id,
                   SUM(CASE WHEN p.card_id IS NOT NULL AND p.due <= ? THEN 1 ELSE 0 END) AS due,
                   SUM(CASE WHEN p.card_id IS NULL THEN 1 ELSE 0 END) AS fresh
            FROM cards c
            LEFT JOIN card_progress p
              ON p.card_id = c.id AND p.user_id = ? AND p.direction = 'fwd'
            WHERE c.deck_id IN (${ids.map(() => "?").join(", ")})
            GROUP BY c.deck_id`,
      args: [now.toISOString(), userId, ...ids],
    });
    for (const row of result.rows) {
      counts.set(String(row.deck_id), {
        due: Number(row.due ?? 0),
        fresh: Number(row.fresh ?? 0),
      });
    }
    return counts;
  }

  /** Aggregate study statistics for the stats page (days follow `timeZone`). */
  async getStats(userId: string, now: Date = new Date(), timeZone = "UTC"): Promise<StudyStats> {
    await this.schema;
    const todayKey = zonedDayKey(now, timeZone);
    const todayStart = startOfZonedDay(now, timeZone).toISOString();
    const thirtyDaysAgo = startOfZonedDay(
      new Date(now.getTime() - 29 * DAY_MS),
      timeZone,
    ).toISOString();

    const count = async (sql: string, args: (string | number)[]): Promise<number> => {
      const result = await this.client.execute({ sql, args });
      return Number(result.rows[0]?.n ?? 0);
    };

    const counts = await this.deckCounts(userId, now);
    let dueNow = 0;
    let newCards = 0;
    let totalCards = 0;
    for (const c of counts.values()) {
      dueNow += c.due;
      newCards += c.fresh;
    }
    if (counts.size > 0) {
      totalCards = await count(
        `SELECT COUNT(*) AS n FROM cards WHERE deck_id IN (${[...counts.keys()].map(() => "?").join(", ")})`,
        [...counts.keys()],
      );
    }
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

    // Reviews per UTC hour over the last ~400 days, re-bucketed into local days.
    // (Quarter-hour buckets keep the query small and are exact for every real UTC offset.)
    const since = new Date(now.getTime() - 400 * DAY_MS).toISOString();
    const hoursResult = await this.client.execute({
      sql: `SELECT ${QUARTER_HOUR_BUCKET_SQL} AS hour, COUNT(*) AS n
            FROM review_logs WHERE user_id = ? AND reviewed_at >= ? GROUP BY hour`,
      args: [userId, since],
    });
    const countsByDay = new Map<string, number>();
    for (const row of hoursResult.rows) {
      const hourStart = quarterHourBucketStart(String(row.hour));
      if (Number.isNaN(hourStart.getTime())) continue;
      const key = zonedDayKey(hourStart, timeZone);
      countsByDay.set(key, (countsByDay.get(key) ?? 0) + Number(row.n ?? 0));
    }

    // 14-day activity (local days, oldest first)
    const activity: ActivityDay[] = [];
    for (let i = 13; i >= 0; i--) {
      const day = addDaysToKey(todayKey, -i);
      activity.push({ day, count: countsByDay.get(day) ?? 0 });
    }

    // Streak: consecutive local days with at least one review (today or yesterday counts as start)
    let cursor = todayKey;
    if (!countsByDay.has(cursor)) cursor = addDaysToKey(cursor, -1);
    let streakDays = 0;
    while (countsByDay.has(cursor)) {
      streakDays++;
      cursor = addDaysToKey(cursor, -1);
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
