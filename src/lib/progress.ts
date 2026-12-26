/**
 * Rounds, XP, levels, streak (with freezes), daily goal, achievements and the
 * richer statistics of the stats page and group ranking.
 */

import type { Client } from "@libsql/client";
import { loadActivityDays } from "./activity";
import { STUDYING_SQL } from "./class-decks";
import { ensureSchema, getDb } from "./db";
import { LEARNT_LANGS, type LearntLang, isLearntLang, learntSql } from "./lang";
import { addDaysToKey, startOfZonedDay, zonedDayKey } from "./time";
import { clampRoundCounters } from "./round-rules";
import { levelFor, streakWithFreezes } from "./xp";
import type { RoundInput } from "./study";

const DAY_MS = 86_400_000;

type Mastery = Progress["mastery"];
/** Something of each language. */
type ByLang<T> = Record<LearntLang, T>;
const byLang = <T>(of: (lang: LearntLang) => T): ByLang<T> => Object.fromEntries(LEARNT_LANGS.map((lang) => [lang, of(lang)])) as ByLang<T>;
/** "AND lang = ?" with its argument, or nothing for all of them. */
const only = (lang: LearntLang | undefined, column = "lang"): [string, LearntLang[]] => (lang ? [` AND ${column} = ?`, [lang]] : ["", []]);

/** SQL: the decks person `?` (five times) studies: their own, not archived, and those of others they can see and study. */
const STUDIED_DECKS_SQL = `SELECT d.id FROM decks d
  LEFT JOIN user_decks ud ON ud.deck_id = d.id AND ud.user_id = ?
  WHERE (d.user_id = ? AND d.archived_at IS NULL)
     OR (d.user_id <> ? AND ${STUDYING_SQL} AND EXISTS (SELECT 1 FROM deck_shares s JOIN group_members m ON m.group_id = s.group_id WHERE s.deck_id = d.id AND m.user_id = ?))`;

export interface RoundResult {
  xp: number;
  totalXp: number;
  level: ReturnType<typeof levelFor>;
  levelUp: boolean;
  streak: number;
  goal: number;
  doneToday: number;
}

export interface Progress {
  totalXp: number;
  level: ReturnType<typeof levelFor>;
  streak: number;
  freezesLeft: number;
  goal: number;
  doneToday: number;
  heatmap: { day: string; count: number }[];
  mastery: { fresh: number; learning: number; memorized: number };
  accuracyByGame: { game: string; total: number; correct: number }[];
  errorKinds: { kind: string; count: number }[];
  hardest: { cardId: string; text: string; answer: string; deckId: string; misses: number }[];
  forecast: { day: string; count: number }[];
  achievements: { id: string; done: boolean }[];
  rounds: number;
}

/** What others may see of somebody's progress (people.ts): all their languages together. */
export interface Scores {
  totalXp: number;
  /** The name of the level they have in each language. */
  levels: ByLang<string>;
  streak: number;
  /** Words they are learning or know already. */
  words: number;
  achievements: Progress["achievements"];
}

export interface RankingRow {
  userId: string;
  displayName: string;
  avatar: string;
  xp: number;
  rounds: number;
}

export const ACHIEVEMENTS = ["first_round", "week_streak", "month_streak", "words_100", "words_500", "gender_50", "rounds_50", "level_3"] as const;

function achievementsOf(p: { rounds: number; streak: number; words: number; genderOk: number; level: number }): Progress["achievements"] {
  return [
    { id: "first_round", done: p.rounds >= 1 },
    { id: "week_streak", done: p.streak >= 7 },
    { id: "month_streak", done: p.streak >= 30 },
    { id: "words_100", done: p.words >= 100 },
    { id: "words_500", done: p.words >= 500 },
    { id: "gender_50", done: p.genderOk >= 50 },
    { id: "rounds_50", done: p.rounds >= 50 },
    { id: "level_3", done: p.level >= 2 },
  ];
}

const totalOf = (xp: ByLang<number>): number => LEARNT_LANGS.reduce((sum, lang) => sum + xp[lang], 0);
const wordsOf = (mastery: ByLang<Mastery>): number => LEARNT_LANGS.reduce((sum, lang) => sum + mastery[lang].learning + mastery[lang].memorized, 0);
/** The level of the language they have most points in. */
const highest = (xp: ByLang<number>): number => Math.max(...LEARNT_LANGS.map((lang) => levelFor(xp[lang], lang).index));

export class ProgressService {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  private async scalar(sql: string, args: (string | number)[]): Promise<number> {
    const result = await this.client.execute({ sql, args });
    return Number(result.rows[0]?.n ?? 0);
  }

  async totalXp(userId: string, lang?: LearntLang): Promise<number> {
    await this.schema;
    const [and, args] = only(lang);
    return this.scalar(`SELECT COALESCE(SUM(xp), 0) AS n FROM review_logs WHERE user_id = ?${and}`, [userId, ...args]);
  }

  private async xpByLang(userId: string): Promise<ByLang<number>> {
    const { rows } = await this.client.execute({ sql: "SELECT lang, COALESCE(SUM(xp), 0) AS xp FROM review_logs WHERE user_id = ? GROUP BY lang", args: [userId] });
    return byLang((lang) => Number(rows.find((row) => row.lang === lang)?.xp ?? 0));
  }

  /** Cards waiting for review in each language, for the menu that goes from one to the other. */
  async dueByLang(userId: string, now: Date = new Date()): Promise<ByLang<number>> {
    await this.schema;
    const { rows } = await this.client.execute({
      sql: `SELECT ${learntSql("d.mode")} AS lang, COUNT(*) AS n
            FROM card_progress p JOIN cards c ON c.id = p.card_id JOIN decks d ON d.id = c.deck_id
            WHERE p.user_id = ? AND p.direction = 'fwd' AND p.due <= ? AND d.id IN (${STUDIED_DECKS_SQL}) GROUP BY 1`,
      args: [userId, now.toISOString(), ...Array.from({ length: 5 }, () => userId)],
    });
    return byLang((lang) => Number(rows.find((row) => row.lang === lang)?.n ?? 0));
  }

  async dailyGoal(userId: string): Promise<number> {
    await this.schema;
    const goal = await this.scalar("SELECT daily_goal AS n FROM users WHERE email = ?", [userId]);
    return goal > 0 ? goal : 20;
  }

  async setDailyGoal(userId: string, goal: number): Promise<void> {
    await this.schema;
    const clean = Math.max(5, Math.min(200, Math.round(goal) || 20));
    await this.client.execute({ sql: "UPDATE users SET daily_goal = ? WHERE email = ?", args: [clean, userId] });
  }

  /** Local days with activity over the last ~400 days, with counts. */
  activityDays(userId: string, now: Date, timeZone: string): Promise<Map<string, number>> {
    return loadActivityDays(this.client, userId, now, timeZone);
  }

  async streak(userId: string, now: Date, timeZone: string): Promise<{ streak: number; freezesLeft: number }> {
    const days = await this.activityDays(userId, now, timeZone);
    const result = streakWithFreezes(new Set(days.keys()), zonedDayKey(now, timeZone), (d) => addDaysToKey(d, -1));
    return { streak: result.streak, freezesLeft: result.freezesLeft };
  }

  async saveRound(userId: string, input: RoundInput, now: Date = new Date(), timeZone = "UTC"): Promise<RoundResult> {
    await this.schema;
    const logged = await this.client.execute({
      sql: "SELECT COALESCE(SUM(xp), 0) AS xp, COUNT(*) AS n, MAX(lang) AS lang FROM review_logs WHERE user_id = ? AND round_id = ?",
      args: [userId, input.id],
    });
    // The points and the level it adds to are those of the language of the round.
    const lang = isLearntLang(logged.rows[0]?.lang) ? logged.rows[0].lang : "fr";
    const totalXp = await this.totalXp(userId, lang); // round XP is already in review_logs
    const roundXp = Number(logged.rows[0]?.xp ?? 0);
    // The counters cannot claim more than the answers the server logged for this round.
    const round = clampRoundCounters(input, Number(logged.rows[0]?.n ?? 0));
    // An existing round is only updated by its own user (never taken over through a known id).
    await this.client.execute({
      sql: `INSERT INTO rounds
              (id, user_id, deck_id, game_mode, challenge_id, started_at, ended_at, cards, correct, xp,
               best_combo, new_learned, gender_errors)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              deck_id = excluded.deck_id, game_mode = excluded.game_mode, challenge_id = excluded.challenge_id,
              started_at = excluded.started_at, ended_at = excluded.ended_at, cards = excluded.cards,
              correct = excluded.correct, xp = excluded.xp, best_combo = excluded.best_combo,
              new_learned = excluded.new_learned, gender_errors = excluded.gender_errors
            WHERE rounds.user_id = excluded.user_id`,
      args: [
        round.id,
        userId,
        round.deckId,
        round.gameMode,
        round.challengeId,
        round.startedAt,
        now.toISOString(),
        round.cards,
        round.correct,
        roundXp,
        round.bestCombo,
        round.newLearned,
        round.genderErrors,
      ],
    });
    const level = levelFor(totalXp, lang);
    const levelBefore = levelFor(totalXp - roundXp, lang);
    const { streak } = await this.streak(userId, now, timeZone);
    const doneToday = await this.scalar(
      "SELECT COUNT(*) AS n FROM review_logs WHERE user_id = ? AND reviewed_at >= ?",
      [userId, startOfZonedDay(now, timeZone).toISOString()],
    );
    return {
      xp: roundXp,
      totalXp,
      level,
      levelUp: level.index > levelBefore.index,
      streak,
      goal: await this.dailyGoal(userId),
      doneToday,
    };
  }

  /**
   * What the home page shows: reviews today, daily goal and streak. Two queries
   * instead of the ten of `getProgress`; the numbers are the same.
   */
  async getTodaySummary(
    userId: string,
    now: Date = new Date(),
    timeZone = "UTC",
  ): Promise<Pick<Progress, "doneToday" | "goal" | "streak" | "freezesLeft">> {
    await this.schema;
    const [days, goal] = await Promise.all([this.activityDays(userId, now, timeZone), this.dailyGoal(userId)]);
    const today = zonedDayKey(now, timeZone);
    const streakInfo = streakWithFreezes(new Set(days.keys()), today, (d) => addDaysToKey(d, -1));
    return { doneToday: days.get(today) ?? 0, goal, streak: streakInfo.streak, freezesLeft: streakInfo.freezesLeft };
  }

  /** The words of the decks they study in each language: not started, on the way, known. */
  private async mastery(userId: string): Promise<ByLang<Mastery>> {
    const { rows } = await this.client.execute({
      sql: `SELECT ${learntSql("d.mode")} AS lang,
              SUM(CASE WHEN p.card_id IS NULL THEN 1 ELSE 0 END) AS fresh,
              SUM(CASE WHEN p.card_id IS NOT NULL AND COALESCE(json_extract(p.fsrs, '$.stability'), 0) < 21 THEN 1 ELSE 0 END) AS learning,
              SUM(CASE WHEN COALESCE(json_extract(p.fsrs, '$.stability'), 0) >= 21 THEN 1 ELSE 0 END) AS memorized
            FROM cards c
            JOIN decks d ON d.id = c.deck_id
            LEFT JOIN card_progress p ON p.card_id = c.id AND p.user_id = ? AND p.direction = 'fwd'
            WHERE c.deck_id IN (${STUDIED_DECKS_SQL}) GROUP BY 1`,
      args: Array.from({ length: 6 }, () => userId),
    });
    return byLang((lang) => {
      const row = rows.find((one) => one.lang === lang);
      return { fresh: Number(row?.fresh ?? 0), learning: Number(row?.learning ?? 0), memorized: Number(row?.memorized ?? 0) };
    });
  }

  private rounds(userId: string): Promise<number> {
    return this.scalar("SELECT COUNT(*) AS n FROM rounds WHERE user_id = ?", [userId]);
  }

  private gendersRight(userId: string): Promise<number> {
    return this.scalar("SELECT COUNT(*) AS n FROM review_logs WHERE user_id = ? AND game_mode = 'gender' AND correct = 1", [userId]);
  }

  /** The figures of a profile, the same as on their own statistics page. */
  async scores(userId: string, now: Date = new Date(), timeZone = "UTC"): Promise<Scores> {
    await this.schema;
    const [xp, { streak }, mastery, rounds, genderOk] = await Promise.all([
      this.xpByLang(userId),
      this.streak(userId, now, timeZone),
      this.mastery(userId),
      this.rounds(userId),
      this.gendersRight(userId),
    ]);
    const words = wordsOf(mastery);
    return {
      totalXp: totalOf(xp),
      levels: byLang((lang) => levelFor(xp[lang], lang).name),
      streak,
      words,
      achievements: achievementsOf({ rounds, streak, words, genderOk, level: highest(xp) }),
    };
  }

  /** XP of the last seven days in all their languages. */
  async weekXp(userIds: string[], now: Date = new Date()): Promise<Map<string, number>> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT user_id, SUM(xp) AS xp FROM review_logs WHERE user_id IN (${userIds.map(() => "?").join(", ")}) AND reviewed_at >= ? GROUP BY user_id`,
      args: [...userIds, new Date(now.getTime() - 7 * DAY_MS).toISOString()],
    });
    const xp = new Map(userIds.map((user) => [user, 0]));
    for (const row of result.rows) xp.set(String(row.user_id), Number(row.xp ?? 0));
    return xp;
  }

  /**
   * The figures of the statistics page for one language; the streak, the goal, the days and the medals count all of them.
   * `activity`: the result of `activityDays` when the caller already started that query.
   */
  async getProgress(
    userId: string,
    now: Date = new Date(),
    timeZone = "UTC",
    activity?: Promise<Map<string, number>>,
    lang: LearntLang = "fr",
  ): Promise<Progress> {
    await this.schema;
    const since30 = new Date(now.getTime() - 30 * DAY_MS).toISOString();
    // Independent reads go out together so they overlap instead of queueing round trips.
    const [xp, days, mastery, games, errors, hardest, forecastRows, rounds, genderOk, goal] = await Promise.all([
      this.xpByLang(userId),
      activity ?? this.activityDays(userId, now, timeZone),
      this.mastery(userId),
      this.client.execute({
        sql: `SELECT game_mode, COUNT(*) AS total, SUM(correct) AS ok FROM review_logs
              WHERE user_id = ? AND reviewed_at >= ? AND lang = ? GROUP BY game_mode ORDER BY total DESC`,
        args: [userId, since30, lang],
      }),
      this.client.execute({
        sql: `SELECT error_kind, COUNT(*) AS n FROM review_logs
              WHERE user_id = ? AND reviewed_at >= ? AND lang = ? AND error_kind != '' GROUP BY error_kind ORDER BY n DESC`,
        args: [userId, since30, lang],
      }),
      this.client.execute({
        sql: `SELECT c.id, c.text, c.answer, c.deck_id, COUNT(*) AS misses
              FROM review_logs r JOIN cards c ON c.id = r.card_id
              WHERE r.user_id = ? AND r.reviewed_at >= ? AND r.lang = ? AND r.rating = 1
              GROUP BY c.id ORDER BY misses DESC LIMIT 20`,
        args: [userId, since30, lang],
      }),
      this.client.execute({
        // Only cards of decks the user still has (own, not archived, or shared with them and studied).
        sql: `SELECT p.due FROM card_progress p
              JOIN cards c ON c.id = p.card_id
              JOIN decks d ON d.id = c.deck_id
              WHERE p.user_id = ? AND p.due <= ? AND ${learntSql("d.mode")} = ? AND c.deck_id IN (${STUDIED_DECKS_SQL})`,
        args: [userId, new Date(now.getTime() + 7 * DAY_MS).toISOString(), lang, ...Array.from({ length: 5 }, () => userId)],
      }),
      this.rounds(userId),
      this.gendersRight(userId),
      this.dailyGoal(userId),
    ]);
    const today = zonedDayKey(now, timeZone);
    const streakInfo = streakWithFreezes(new Set(days.keys()), today, (d) => addDaysToKey(d, -1));
    const heatmap: { day: string; count: number }[] = [];
    for (let i = 364; i >= 0; i--) {
      const day = addDaysToKey(today, -i);
      heatmap.push({ day, count: days.get(day) ?? 0 });
    }

    const forecastMap = new Map<string, number>();
    for (const row of forecastRows.rows) {
      const due = new Date(String(row.due));
      const key = due.getTime() <= now.getTime() ? today : zonedDayKey(due, timeZone);
      forecastMap.set(key, (forecastMap.get(key) ?? 0) + 1);
    }
    const forecast = Array.from({ length: 7 }, (_, i) => {
      const day = addDaysToKey(today, i);
      return { day, count: forecastMap.get(day) ?? 0 };
    });

    const achievements = achievementsOf({ rounds, streak: streakInfo.streak, words: wordsOf(mastery), genderOk, level: highest(xp) });

    return {
      totalXp: xp[lang],
      level: levelFor(xp[lang], lang),
      streak: streakInfo.streak,
      freezesLeft: streakInfo.freezesLeft,
      goal,
      doneToday: days.get(today) ?? 0,
      heatmap,
      mastery: mastery[lang],
      accuracyByGame: games.rows.map((row) => ({
        game: String(row.game_mode),
        total: Number(row.total ?? 0),
        correct: Number(row.ok ?? 0),
      })),
      errorKinds: errors.rows.map((row) => ({ kind: String(row.error_kind), count: Number(row.n ?? 0) })),
      hardest: hardest.rows.map((row) => ({
        cardId: String(row.id),
        text: String(row.text),
        answer: String(row.answer),
        deckId: String(row.deck_id),
        misses: Number(row.misses ?? 0),
      })),
      forecast,
      achievements,
      rounds,
    };
  }

  /** Weekly XP ranking of a group's members who share their stats, in the language of the group. */
  async groupRanking(groupId: string, now: Date = new Date()): Promise<RankingRow[]> {
    await this.schema;
    const since = new Date(now.getTime() - 7 * DAY_MS).toISOString();
    const result = await this.client.execute({
      sql: `SELECT m.user_id, COALESCE(u.display_name, '') AS display_name,
                   COALESCE(u.avatar, '') AS avatar,
                   (SELECT COALESCE(SUM(r.xp), 0) FROM review_logs r WHERE r.user_id = m.user_id AND r.reviewed_at >= ? AND r.lang = g.lang) AS xp,
                   (SELECT COUNT(*) FROM rounds x WHERE x.user_id = m.user_id AND x.ended_at >= ?
                      AND COALESCE((SELECT r.lang FROM review_logs r WHERE r.round_id = x.id LIMIT 1), g.lang) = g.lang) AS rounds
            FROM group_members m JOIN groups g ON g.id = m.group_id LEFT JOIN users u ON u.email = m.user_id
            WHERE m.group_id = ? AND COALESCE(u.show_stats, 1) = 1
            ORDER BY xp DESC, display_name COLLATE NOCASE`,
      args: [since, since, groupId],
    });
    return result.rows.map((row) => ({
      userId: String(row.user_id),
      displayName: String(row.display_name),
      avatar: String(row.avatar),
      xp: Number(row.xp ?? 0),
      rounds: Number(row.rounds ?? 0),
    }));
  }

  /** Results of a class challenge: best round per member (members who hide their stats are left out, as in the ranking). */
  async challengeResults(challengeId: string): Promise<RankingRow[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT r.user_id, COALESCE(u.display_name, '') AS display_name,
                   COALESCE(u.avatar, '') AS avatar, MAX(r.xp) AS xp, COUNT(*) AS rounds
            FROM rounds r LEFT JOIN users u ON u.email = r.user_id
            WHERE r.challenge_id = ? AND COALESCE(u.show_stats, 1) = 1
            GROUP BY r.user_id ORDER BY xp DESC`,
      args: [challengeId],
    });
    return result.rows.map((row) => ({
      userId: String(row.user_id),
      displayName: String(row.display_name),
      avatar: String(row.avatar),
      xp: Number(row.xp ?? 0),
      rounds: Number(row.rounds ?? 0),
    }));
  }
}

let singleton: ProgressService | null = null;

export function getProgress(): ProgressService {
  singleton ??= new ProgressService();
  return singleton;
}
