/**
 * The live class game: the teacher's screen shows a question, the students answer on their phones, the
 * fastest right answers score most. There is no open connection: every screen asks for the state about
 * once a second, and the clock that counts is the server's.
 */

import type { Client, Row } from "@libsql/client";
import { ClassAccessRepo } from "./class-access";
import { ensureSchema, getDb } from "./db";
import { DeckRepo } from "./decks";
import { type GroupResult, OTHER_LANGUAGE, sameLanguage } from "./groups";
import type { LearntLang } from "./lang";
import { buildQuestions, parseQuestions } from "./quiz";

export const GAME_SIZES = [5, 10, 15] as const;
export const GAME_SECONDS = [10, 20, 30] as const;
/** From "next" to the start of the clock, so that every phone has the question by then. */
export const LEAD_MS = 1500;
/** An answer on its way when the time runs out still counts. */
const LATE_MS = 700;
/** A game left open is over after this. */
const GAME_HOURS = 3;
const TOP = 5;
const MAX_POINTS = 1000;

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export type LivePhase = "lobby" | "question" | "reveal" | "done";

export interface LiveScore {
  name: string;
  points: number;
}

export interface LiveState {
  phase: LivePhase;
  /** Which question, from 0 (-1 in the lobby). */
  q: number;
  total: number;
  seconds: number;
  /** Until the clock starts (0 once it runs) and until it ends. */
  readyMs: number;
  leftMs: number;
  prompt: string;
  lang: "es" | "en";
  /** The language of the options and the answer. */
  learnt: LearntLang;
  options: string[];
  players: number;
  answered: number;
  /** Which option is right: only once the answer is shown. */
  correct: number | null;
  answer: string;
  /** How many chose each option (with the answer). */
  counts: number[];
  top: LiveScore[];
  /** Lobby: who is in. */
  names: string[];
  /** The player's own things; null on the teacher's screen. */
  me: { choice: number | null; points: number; score: number; rank: number } | null;
}

/** 1000 for an answer at once down to 500 for one at the last moment; nothing for a wrong one. */
export function livePoints(right: boolean, leftMs: number, seconds: number): number {
  if (!right) return 0;
  const share = Math.min(1, Math.max(0, leftMs / (seconds * 1000)));
  return Math.round(MAX_POINTS / 2 + (MAX_POINTS / 2) * share);
}

const since = (now: number) => new Date(now - GAME_HOURS * 3_600_000).toISOString();

export class LiveGameRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  /** A new game ends any other the class had open. */
  async create(teacherId: string, input: { classId: unknown; deckId: unknown; count: unknown; seconds: unknown }, now = Date.now()): Promise<GroupResult<{ id: string; title: string }>> {
    await this.schema;
    const auth = await new ClassAccessRepo(this.client).teacherClass(teacherId, typeof input.classId === "string" ? input.classId : "", { active: true });
    if (!auth.ok) return auth;
    const count = Number(input.count);
    const seconds = Number(input.seconds);
    if (!(GAME_SIZES as readonly number[]).includes(count) || !(GAME_SECONDS as readonly number[]).includes(seconds)) return fail(400, "Choose how many questions.");
    const decks = new DeckRepo(this.client);
    const deck = typeof input.deckId === "string" ? await decks.getDeck(teacherId, input.deckId) : null;
    if (!deck) return fail(404, "Deck not found.");
    if (!sameLanguage(deck.mode, auth.value)) return fail(400, OTHER_LANGUAGE);
    const questions = buildQuestions(await decks.listCards(teacherId, deck.id), deck, count, "choice");
    if (!questions) return fail(400, "That deck needs at least 4 different words.");
    const id = crypto.randomUUID();
    await this.client.batch(
      [
        { sql: "UPDATE live_games SET phase = 'done' WHERE group_id = ? AND phase != 'done'", args: [auth.value.id] },
        {
          sql: "INSERT INTO live_games (id, group_id, host_id, title, questions, seconds, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
          args: [id, auth.value.id, teacherId, deck.name, JSON.stringify(questions), seconds, new Date(now).toISOString()],
        },
      ],
      "write",
    );
    return { ok: true, value: { id, title: deck.name } };
  }

  /** The open game of any class of this student, the newest first. */
  async openFor(userId: string, now = Date.now()): Promise<{ id: string; title: string; className: string } | null> {
    await this.schema;
    const row = (
      await this.client.execute({
        sql: `SELECT l.id, l.title, g.name FROM live_games l JOIN groups g ON g.id = l.group_id
              JOIN group_members m ON m.group_id = l.group_id AND m.user_id = ? AND m.role = 'member'
              WHERE l.phase != 'done' AND l.created_at > ? ORDER BY l.created_at DESC LIMIT 1`,
        args: [userId, since(now)],
      })
    ).rows[0];
    return row ? { id: String(row.id), title: String(row.title), className: String(row.name) } : null;
  }

  /** The game, when this person belongs to it: its host, or somebody in the class. */
  async meta(userId: string, id: string): Promise<{ id: string; classId: string; className: string; title: string; host: boolean } | null> {
    await this.schema;
    const row = (
      await this.client.execute({
        sql: `SELECT l.id, l.group_id, l.title, l.host_id, g.name FROM live_games l JOIN groups g ON g.id = l.group_id
              JOIN group_members m ON m.group_id = l.group_id AND m.user_id = ? WHERE l.id = ?`,
        args: [userId, id],
      })
    ).rows[0];
    return row ? { id: String(row.id), classId: String(row.group_id), className: String(row.name), title: String(row.title), host: row.host_id === userId } : null;
  }

  async join(userId: string, id: string): Promise<GroupResult> {
    const game = await this.meta(userId, id);
    if (!game) return fail(404, "Game not found.");
    if (game.host) return fail(400, "You are hosting this game.");
    await this.client.execute({
      sql: "INSERT OR IGNORE INTO live_players (game_id, user_id, joined_at) SELECT id, ?, ? FROM live_games WHERE id = ? AND phase != 'done'",
      args: [userId, new Date().toISOString(), id],
    });
    return { ok: true };
  }

  /** The phase as it stands: a question is over when its time is (or when everybody has answered: see `answer`). */
  private phaseOf(row: Row, now: number): LivePhase {
    const phase = String(row.phase) as LivePhase;
    if (phase !== "done" && String(row.created_at) <= since(now)) return "done";
    if (phase !== "question") return phase;
    return now > Number(row.ends_at) + LATE_MS ? "reveal" : "question";
  }

  async state(userId: string, id: string, now = Date.now()): Promise<GroupResult<LiveState>> {
    await this.schema;
    // One trip to the database: this runs once a second for every phone.
    const [games, players, answers] = await this.client.batch(
      [
        { sql: "SELECT l.* FROM live_games l JOIN group_members m ON m.group_id = l.group_id AND m.user_id = ? WHERE l.id = ?", args: [userId, id] },
        {
          sql: `SELECT p.user_id, COALESCE(NULLIF(u.display_name, ''), '') AS name, COALESCE(SUM(a.points), 0) AS score
                FROM live_players p LEFT JOIN users u ON u.email = p.user_id
                LEFT JOIN live_answers a ON a.game_id = p.game_id AND a.user_id = p.user_id
                WHERE p.game_id = ? GROUP BY p.user_id ORDER BY score DESC, p.joined_at, p.user_id`,
          args: [id],
        },
        { sql: "SELECT a.user_id, a.choice, a.points FROM live_answers a JOIN live_games l ON l.id = a.game_id AND l.q = a.q WHERE a.game_id = ?", args: [id] },
      ],
      "read",
    );
    const row = games!.rows[0];
    if (!row) return fail(404, "Game not found.");
    const host = row.host_id === userId;
    const phase = this.phaseOf(row, now);
    const questions = parseQuestions(row.questions);
    const q = Number(row.q);
    const question = phase === "question" || phase === "reveal" ? questions[q] : undefined;
    const shown = phase === "reveal" && question !== undefined;
    const mine = answers!.rows.find((a) => a.user_id === userId);
    // Until the answer is shown, nobody's score may give it away.
    const pending = new Map(shown ? [] : answers!.rows.map((a) => [String(a.user_id), Number(a.points)]));
    const table = players!.rows
      .map((p) => ({ id: String(p.user_id), name: String(p.name), points: Number(p.score) - (phase === "question" ? (pending.get(String(p.user_id)) ?? 0) : 0) }))
      .sort((a, b) => b.points - a.points);
    const me = table.find((p) => p.id === userId);
    return {
      ok: true,
      value: {
        phase,
        q,
        total: questions.length,
        seconds: Number(row.seconds),
        readyMs: phase === "question" ? Math.max(0, Number(row.started_at) - now) : 0,
        leftMs: phase === "question" ? Math.max(0, Number(row.ends_at) - now) : 0,
        prompt: question?.prompt ?? "",
        lang: question?.lang ?? "es",
        learnt: question?.learnt ?? "fr",
        options: question?.options ?? [],
        players: table.length,
        answered: answers!.rows.length,
        correct: shown ? question.options.indexOf(question.answer) : null,
        answer: shown ? question.answer : "",
        counts: shown ? question.options.map((_, i) => answers!.rows.filter((a) => Number(a.choice) === i).length) : [],
        top: phase === "reveal" || phase === "done" ? table.slice(0, TOP).map(({ name, points }) => ({ name, points })) : [],
        names: host && phase === "lobby" ? table.map((p) => p.name) : [],
        me: host
          ? null
          : {
              choice: mine ? Number(mine.choice) : null,
              points: shown && mine ? Number(mine.points) : 0,
              score: me?.points ?? 0,
              rank: me ? table.filter((p) => p.points > me.points).length + 1 : 0,
            },
      },
    };
  }

  /** The first answer of each player counts. */
  async answer(userId: string, id: string, q: unknown, choice: unknown, now = Date.now()): Promise<GroupResult> {
    const row = (
      await this.client.execute({
        sql: "SELECT l.* FROM live_games l JOIN live_players p ON p.game_id = l.id AND p.user_id = ? JOIN group_members m ON m.group_id = l.group_id AND m.user_id = p.user_id WHERE l.id = ?",
        args: [userId, id],
      })
    ).rows[0];
    if (!row) return fail(404, "Game not found.");
    const question = parseQuestions(row.questions)[Number(row.q)];
    if (row.phase !== "question" || Number(row.q) !== q || !question || now > Number(row.ends_at) + LATE_MS) return fail(409, "Too late for that question.");
    if (typeof choice !== "number" || !Number.isInteger(choice) || choice < 0 || choice >= question.options.length) return fail(400, "Choose an answer.");
    const points = livePoints(question.options[choice] === question.answer, Number(row.ends_at) - now, Number(row.seconds));
    await this.client.batch(
      [
        { sql: "INSERT OR IGNORE INTO live_answers (game_id, q, user_id, choice, points) VALUES (?, ?, ?, ?, ?)", args: [id, q as number, userId, choice, points] },
        // The last one to answer shows the answer. Written down, so that somebody who joins now does not reopen the question.
        {
          sql: `UPDATE live_games SET phase = 'reveal' WHERE id = ? AND q = ? AND phase = 'question'
                  AND (SELECT COUNT(*) FROM live_answers WHERE game_id = ? AND q = ?) >= (SELECT COUNT(*) FROM live_players WHERE game_id = ?)`,
          args: [id, q as number, id, q as number, id],
        },
      ],
      "write",
    );
    return { ok: true };
  }

  /** The host moves on. `q` is the question on their screen, so a second tap does not skip one. */
  async move(hostId: string, id: string, op: "next" | "reveal" | "end", q: unknown, now = Date.now()): Promise<GroupResult> {
    const game = await this.meta(hostId, id);
    if (!game) return fail(404, "Game not found.");
    if (!game.host) return fail(403, "Only the host can do that.");
    if (op === "end") {
      await this.client.execute({ sql: "UPDATE live_games SET phase = 'done' WHERE id = ?", args: [id] });
    } else if (op === "reveal") {
      await this.client.execute({ sql: "UPDATE live_games SET phase = 'reveal' WHERE id = ? AND phase = 'question' AND q = ?", args: [id, Number(q)] });
    } else {
      const start = now + LEAD_MS;
      await this.client.execute({
        sql: `UPDATE live_games SET q = q + 1, started_at = ?, ends_at = ? + seconds * 1000,
                phase = CASE WHEN q + 1 >= json_array_length(questions) THEN 'done' ELSE 'question' END
              WHERE id = ? AND q = ? AND phase != 'done'`,
        args: [start, start, id, Number(q)],
      });
    }
    return { ok: true };
  }
}

let singleton: LiveGameRepo | null = null;

export function getLiveGames(): LiveGameRepo {
  singleton ??= new LiveGameRepo();
  return singleton;
}
