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
import { articleFacts } from "./articles";
import { DeckRepo, type Card, type Deck } from "./decks";
import { type Gender, type Lang, type LearntLang, type Mode, MODE_LANGS, learntLang } from "./lang";
import { LEARN_AHEAD_MS } from "./learn-again";
import { addDaysToKey, startOfZonedDay, zonedDayKey } from "./time";
import { loadActivityDays } from "./activity";
import { TYPED_GAMES, gradeTyped, isGradeable, lowerVerdict } from "./answer-check";
import { commonGrammar } from "./common-words";
import { PRODUCTION, RECOGNITION } from "./games";
import { type Grammar, isGrammarGame } from "./grammar";
import {
  MAX_ANSWER_XP,
  MAX_COMBO,
  MAX_DURATION_MS,
  MIN_PLAUSIBLE_MS,
  PRACTICE_XP_DAILY_CAP,
  type Verdict,
  gradeFor,
  xpFor,
} from "./xp";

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
  /** Article facts (articleFacts in articles.ts): verified, h aspiré, plural-only, épicène. */
  af: number;
  /** The rules the card was last checked with (VERIFY_VERSION in articles.ts). */
  verifiedVersion: number;
  plural: string;
  femForm: string;
  /** What the games on grammar can ask about the word being learnt; null when our word list does not have it. */
  grammar: Grammar | null;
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
  /** Time zone for the daily practice XP cap (default UTC). */
  timeZone?: string;
  /** Classic cards: one that is due within LEARN_AHEAD_MS counts already (it came back in the same session). */
  learnAhead?: boolean;
}

/** What a game client reports for one answer; the server decides rating and XP from it. */
export interface AnswerInput {
  cardId: string;
  game: string;
  /** The client's verdict (absent for the classic self-rated review). */
  verdict?: Verdict;
  /** What the learner typed, so the server can grade typed games itself. */
  typed?: string;
  /** The learner tapped "I was right" after a miss the grader did not accept (a synonym or variant). */
  override?: boolean;
  /** Classic 1–4 self rating. */
  rating?: number;
  durationMs?: number;
  combo?: number;
  roundId?: string;
  idemKey?: string;
  timeZone?: string;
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
  | { ok: true; due: string; scheduledDays: number; state: number; counted: boolean; duplicate?: true; xp?: number; intervals?: Intervals }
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
   * Build the review queue for one deck or all decks (deckId = null), those of `lang` when it is given.
   * Due reviews come first (ordered by due date), then new cards within each
   * deck's daily new-card allowance.
   */
  async buildQueue(
    userId: string,
    deckId: string | null,
    now: Date = new Date(),
    timeZone = "UTC",
    lang?: LearntLang,
  ): Promise<{ cards: StudyCard[]; deck: Deck | null }> {
    await this.schema;
    const nowMs = now.getTime();

    let decks: Deck[];
    let selectedDeck: Deck | null = null;
    if (deckId) {
      selectedDeck = await this.repo.getDeck(userId, deckId);
      decks = selectedDeck ? [selectedDeck] : [];
    } else {
      decks = await this.repo.listStudyDecks(userId, lang);
    }
    if (decks.length === 0) return { cards: [], deck: selectedDeck };

    const todayStart = startOfZonedDay(now, timeZone).toISOString();
    // One query for every deck's cards (the decks come from a visibility-checked query).
    const [introducedResult, cardsByDeck] = await Promise.all([
      this.client.execute({
        sql: `SELECT deck_id, COUNT(*) AS n FROM review_logs
              WHERE user_id = ? AND was_new = 1 AND reviewed_at >= ?
              GROUP BY deck_id`,
        args: [userId, todayStart],
      }),
      this.repo.listCardsForDecks(userId, decks.map((deck) => deck.id)),
    ]);
    const introduced = new Map<string, number>();
    for (const row of introducedResult.rows) {
      introduced.set(String(row.deck_id), Number(row.n ?? 0));
    }

    const duePool: { deck: Deck; card: Card; dueMs: number }[] = [];
    const newPools: { deck: Deck; cards: Card[] }[] = [];

    for (const deck of decks) {
      const cards = cardsByDeck.get(deck.id) ?? [];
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

    const queue = await this.toStudyCards(userId, selected, now, cardsByDeck);
    return { cards: queue, deck: selectedDeck };
  }

  /**
   * Turn cards into StudyCards: intervals, stability, mnemonic and distractors.
   * `loaded` holds the cards of decks the caller already read (all decks in
   * `selected` must come from visibility-checked deck queries).
   */
  async toStudyCards(
    userId: string,
    selected: { deck: Deck; card: Card; isNew: boolean }[],
    now: Date = new Date(),
    loaded: Map<string, Card[]> = new Map(),
  ): Promise<StudyCard[]> {
    const scheduler = await getScheduler();
    const deckIds = [...new Set(selected.map((item) => item.deck.id))];
    const missing = deckIds.filter((id) => !loaded.has(id));
    const [fetched, mnemonics] = await Promise.all([
      missing.length > 0 ? this.repo.listCardsForDecks(userId, missing) : Promise.resolve(new Map<string, Card[]>()),
      this.repo.mnemonicsForDecks(userId, deckIds),
    ]);
    const pools = new Map<string, Card[]>();
    for (const id of deckIds) pools.set(id, loaded.get(id) ?? fetched.get(id) ?? []);
    const tricks = new Map<string, string>();
    for (const [cardId, list] of mnemonics) {
      const mine = list.find((m) => m.userId === userId);
      if (mine) tricks.set(cardId, mine.mnemonic);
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
        af: articleFacts(item.card, item.deck.mode),
        verifiedVersion: item.card.verifiedVersion,
        plural: item.card.plural,
        femForm: item.card.femForm,
        grammar: commonGrammar(item.card, item.deck.mode),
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
    input: { deckId?: string | null; cardIds?: string[]; size?: number; filter?: (card: Card) => boolean; lang?: LearntLang },
    now: Date = new Date(),
  ): Promise<StudyCard[]> {
    await this.schema;
    const decks = input.deckId
      ? [await this.repo.getDeck(userId, input.deckId)].filter((d): d is Deck => d !== null)
      : await this.repo.listStudyDecks(userId, input.lang);
    const selected: { deck: Deck; card: Card; isNew: boolean }[] = [];
    const deckById = new Map(decks.map((deck) => [deck.id, deck]));
    let loaded: Map<string, Card[]> = new Map();
    if (input.cardIds) {
      // Only the requested cards are read (not whole decks); the pools for the
      // distractors are loaded afterwards for the decks actually used.
      const found = await this.repo.getCards(userId, input.cardIds);
      const byId = new Map(found.map((card) => [card.id, card]));
      const outside = [...new Set(found.map((card) => card.deckId))].filter((id) => !deckById.has(id));
      if (outside.length > 0) {
        for (const deck of await this.repo.getDecks(userId, outside)) deckById.set(deck.id, deck);
      }
      const ordered: Card[] = [];
      const seen = new Set<string>();
      // Study decks first (deck order, then card order), then the others in the order asked.
      for (const deck of decks) {
        for (const card of found) {
          if (card.deckId === deck.id && !seen.has(card.id)) {
            seen.add(card.id);
            ordered.push(card);
          }
        }
      }
      for (const id of input.cardIds) {
        const card = byId.get(id);
        if (card && !seen.has(id)) {
          seen.add(id);
          ordered.push(card);
        }
      }
      for (const card of ordered) {
        const deck = deckById.get(card.deckId);
        if (!deck || (input.filter && !input.filter(card))) continue;
        selected.push({ deck, card, isNew: !card.fsrs });
      }
    } else {
      loaded = await this.repo.listCardsForDecks(userId, decks.map((deck) => deck.id));
      for (const deck of decks) {
        for (const card of loaded.get(deck.id) ?? []) {
          if (input.filter && !input.filter(card)) continue;
          selected.push({ deck, card, isNew: !card.fsrs });
        }
      }
      // Learned cards first, then new ones; random within each group.
      selected.sort((a, b) => Number(a.isNew) - Number(b.isNew) || Math.random() - 0.5);
    }
    return this.toStudyCards(userId, selected.slice(0, input.size ?? 10), now, loaded);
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
    return this.recordReview(userId, card, learntLang(deck.mode), rating, durationMs, now, options);
  }

  /**
   * Record a game answer. The server grades typed games itself (same
   * `gradeAnswer` rules as the client) and never lets a claimed verdict, combo
   * or duration earn more than it can verify; self-rated answers keep
   * the client's verdict but with clamped XP. Replays keep working: the same
   * idempotency key is stored once.
   */
  async submitAnswer(
    userId: string,
    input: AnswerInput,
    now: Date = new Date(),
  ): Promise<ReviewOutcome & { rating?: number; verdict?: Verdict }> {
    await this.schema;
    const card = await this.repo.getCard(userId, input.cardId);
    if (!card) return { ok: false, status: 404, error: "Card not found." };
    const deck = await this.repo.getDeck(userId, card.deckId);
    if (!deck) return { ok: false, status: 404, error: "Deck not found." };
    const idemKey = (input.idemKey ?? "").slice(0, 64);
    const game = input.game || "flip";
    const roundId = (input.roundId ?? "").slice(0, 64);
    const recognitionClaim = RECOGNITION.has(game);

    // A duration below what a person can do counts as unknown, so it never earns Easy.
    const rawMs = Math.round(Number(input.durationMs) || 0);
    const durationMs = rawMs < MIN_PLAUSIBLE_MS ? 0 : Math.min(MAX_DURATION_MS, rawMs);

    let verdict = input.verdict;
    let rating = Number(input.rating);
    // Typed games the server can grade: `checked` once the typed text was graded here,
    // `unchecked` when the client sent no text (an old queued answer or a forged request).
    const grammar = isGrammarGame(game, learntLang(deck.mode)) ? commonGrammar(card, deck.mode) : null;
    const gradeable = TYPED_GAMES.has(game) && isGradeable(card, deck, game, grammar);
    let checked = false;
    let overridden = false;
    if (verdict && gradeable && typeof input.typed === "string") {
      const graded = gradeTyped(card, deck, game, input.typed, grammar);
      if (graded) {
        if (input.override === true && verdict === "correct" && graded !== "correct") {
          // "I was right": accepted, but as an unverified claim (no Easy, no production or combo bonus).
          overridden = true;
        } else {
          verdict = lowerVerdict(verdict, graded);
          checked = true;
        }
      }
    }
    // An unchecked claim in a typed game is worth what a recognition answer is.
    const recognition = recognitionClaim || (gradeable && !checked);
    const production = PRODUCTION.has(game) && !(gradeable && !checked);

    if (verdict) {
      const suggested = gradeFor(verdict, durationMs, recognition);
      // The learner may override the grade ("I was right"), but a checked answer is never raised above its verdict
      // and recognition games never give Easy.
      const asked = [1, 2, 3, 4].includes(rating) ? rating : suggested;
      rating = checked ? Math.min(asked, suggested) : asked;
      if (recognition && rating === 4) rating = 3;
    }
    if (![1, 2, 3, 4].includes(rating)) {
      return { ok: false, status: 400, error: "Rating must be 1 (again), 2 (hard), 3 (good) or 4 (easy)." };
    }
    const correct = verdict ? verdict !== "wrong" : rating > 1;

    let xp = 0;
    if (verdict) {
      const claimed = overridden ? 0 : Math.max(0, Math.min(MAX_COMBO, Math.floor(Number(input.combo) || 0)));
      const combo = claimed >= 3 ? await this.supportedCombo(userId, roundId, claimed, idemKey) : claimed;
      xp = xpFor(game, verdict, combo, production);
    } else if (correct) {
      xp = 10;
    }
    xp = Math.min(xp, MAX_ANSWER_XP);

    const result = await this.recordReview(userId, card, learntLang(deck.mode), rating, durationMs, now, {
      gameMode: game,
      roundId,
      correct,
      errorKind: verdict === "gender" ? "gender" : verdict === "almost" ? "spelling" : verdict === "wrong" ? "meaning" : "",
      xp,
      idemKey,
      timeZone: input.timeZone,
      learnAhead: game === "flip" && !verdict,
    });
    if (!result.ok) return result;
    return { ...result, rating, xp: result.xp ?? xp, verdict };
  }

  /** A combo is only as long as the run of correct answers already logged for this round. */
  private async supportedCombo(userId: string, roundId: string, claimed: number, idemKey: string): Promise<number> {
    if (!roundId) return Math.min(claimed, 1);
    if (idemKey && (await this.hasReviewKey(userId, idemKey))) return claimed; // a replay stores nothing
    const logged = await this.client.execute({
      sql: `SELECT correct FROM review_logs WHERE user_id = ? AND round_id = ?
            ORDER BY reviewed_at DESC, rowid DESC LIMIT ?`,
      args: [userId, roundId, Math.min(claimed, MAX_COMBO)],
    });
    let run = 0;
    for (const row of logged.rows) {
      if (Number(row.correct) !== 1) break;
      run++;
    }
    return Math.min(claimed, run + 1);
  }

  private async recordReview(
    userId: string,
    card: Card,
    lang: LearntLang,
    rating: number,
    durationMs: number,
    now: Date,
    options: ReviewOptions,
  ): Promise<ReviewOutcome> {
    const cardId = card.id;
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
    const ahead = options.learnAhead ? LEARN_AHEAD_MS : 0;
    const counted = wasNew || !card.due || Date.parse(card.due) <= now.getTime() + ahead;
    const result = counted
      ? scheduler.review({ card: current, grade: rating, now })
      : { card: current, revlog: null };

    const dueIso = (result.card.dueAt instanceof Date ? result.card.dueAt : new Date(String(result.card.dueAt))).toISOString();
    const nowIso = now.toISOString();
    const fsrsJson = JSON.stringify(result.card);
    const duration = Math.max(0, Math.min(MAX_DURATION_MS, Math.round(Number(durationMs) || 0)));
    let xp = Math.max(0, Math.min(MAX_ANSWER_XP, Math.round(options.xp ?? 0)));
    if (!counted && xp > 0) {
      // Practice on cards that are not due earns XP only up to a daily cap.
      const dayStart = startOfZonedDay(now, options.timeZone || "UTC").toISOString();
      const earned = await this.client.execute({
        sql: `SELECT COALESCE(SUM(xp), 0) AS n FROM review_logs
              WHERE user_id = ? AND reviewed_at >= ? AND counted = 0`,
        args: [userId, dayStart],
      });
      xp = Math.min(xp, Math.max(0, PRACTICE_XP_DAILY_CAP - Number(earned.rows[0]?.n ?? 0)));
    }
    const log = {
      sql: `INSERT INTO review_logs
              (id, card_id, user_id, deck_id, rating, state, was_new, reviewed_at, duration_ms,
               game_mode, round_id, correct, xp, counted, error_kind, idem_key, lang)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        xp,
        counted ? 1 : 0,
        (options.errorKind ?? "").slice(0, 20),
        idemKey,
        lang,
      ],
    };
    try {
      if (!counted) {
        await this.client.execute(log);
        return { ok: true, due: dueIso, scheduledDays: Number(result.card.scheduledDays ?? 0), state: Number(result.card.state ?? 0), counted, xp };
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
        xp,
        // What the card's buttons say if it comes back in this session.
        ...(options.learnAhead ? { intervals: await previewIntervals(scheduler, result.card, now) } : {}),
      };
    } catch (error) {
      // Two copies of the same answer in flight: the unique index lets only one in.
      if (idemKey && (await this.hasReviewKey(userId, idemKey))) return repeated();
      throw error;
    }
  }

  private async hasReviewKey(userId: string, idemKey: string): Promise<boolean> {
    const found = await this.client.execute({
      // `idem_key != ''` lets SQLite use the partial unique index idx_review_logs_idem.
      sql: "SELECT 1 FROM review_logs WHERE user_id = ? AND idem_key = ? AND idem_key != ''",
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

  /**
   * Aggregate study statistics for the stats page (days follow `timeZone`), of one language when `lang` is given; the
   * days themselves are of all of them.
   * `sharedDays`: the 400-day per-day counts when the caller already loads them (the stats page shares them with getProgress).
   */
  async getStats(
    userId: string,
    now: Date = new Date(),
    timeZone = "UTC",
    sharedDays?: Promise<Map<string, number>>,
    lang?: LearntLang,
  ): Promise<StudyStats> {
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

    const counts = await this.deckCounts(userId, now, lang && (await this.repo.listStudyDecks(userId, lang)).map((deck) => deck.id));
    const [and, langArgs] = lang ? [" AND lang = ?", [lang]] : ["", []];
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
      `SELECT COUNT(*) AS n FROM review_logs WHERE user_id = ? AND reviewed_at >= ?${and}`,
      [userId, todayStart, ...langArgs],
    );
    // Of all languages, like the days it stands next to.
    const totalReviews = await count(`SELECT COUNT(*) AS n FROM review_logs WHERE user_id = ?`, [userId]);

    const ratingsResult = await this.client.execute({
      sql: `SELECT rating, COUNT(*) AS n FROM review_logs WHERE user_id = ? AND reviewed_at >= ?${and} GROUP BY rating`,
      args: [userId, thirtyDaysAgo, ...langArgs],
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

    // Reviews per local day over the last ~400 days.
    const countsByDay = await (sharedDays ?? loadActivityDays(this.client, userId, now, timeZone));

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
