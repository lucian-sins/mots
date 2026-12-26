/**
 * The first screen of the teacher tab: who needs a word, which deadlines are coming and which words
 * the students miss most, over all the teacher's active classes. As everywhere else, a teacher only
 * sees work on the decks shared with their classes, never private study.
 */

import type { Client } from "@libsql/client";
import { ClassRepo } from "./classes";
import { getDb } from "./db";
import type { GroupResult } from "./groups";
import { type LearntLang, type Mode, isMode, learntIsSource, learntLang, otherLang } from "./lang";

const DAY_MS = 86_400_000;
export const INACTIVE_DAYS = 7;
export const MAX_ATTENTION = 8;
export const MAX_DEADLINES = 8;
export const MAX_HARD_WORDS = 8;
/** Fewer answers than this say nothing about a word. */
export const MIN_ANSWERS = 3;

export interface AttentionRow {
  email: string;
  displayName: string;
  fullName: string;
  avatar: string;
  classes: string[];
  reason: "never" | "inactive" | "goal";
  lastActive: string;
  reviews7: number;
}

export interface DeadlineRow {
  classId: string;
  className: string;
  deckId: string;
  deckName: string;
  dueAt: string;
  /** The date has passed (kept for a week). */
  past: boolean;
  students: number;
  /** Students who have met every word of the deck / at least one. */
  finished: number;
  started: number;
}

export interface HardWord {
  cardId: string;
  fr: string;
  other: string;
  otherLang: "es" | "en";
  learnt: LearntLang;
  misses: number;
  answers: number;
}

export interface TeacherOverview {
  classes: { id: string; name: string; emoji: string; lang: LearntLang }[];
  students: number;
  activeStudents: number;
  attention: AttentionRow[];
  /** How many need attention in all (the list is cut). */
  attentionTotal: number;
  deadlines: DeadlineRow[];
  hardWords: HardWord[];
}

/** `today` is the teacher's own date (YYYY-MM-DD): due dates are plain days. */
export async function teacherOverview(
  teacherId: string,
  today: string,
  now = new Date(),
  client: Client = getDb(),
): Promise<GroupResult<TeacherOverview>> {
  const repo = new ClassRepo(client);
  const [mine, roster] = await Promise.all([repo.listMyClasses(teacherId), repo.teacherRoster(teacherId, {}, now)]);
  if (!mine.ok) return mine;
  if (!roster.ok) return roster;
  const classes = mine.value.filter((c) => !c.archived).map(({ id, name, emoji, lang }) => ({ id, name, emoji, lang }));
  const value: TeacherOverview = {
    classes,
    students: roster.value.length,
    activeStudents: roster.value.filter((s) => s.reviews7 > 0).length,
    attention: [],
    attentionTotal: 0,
    deadlines: [],
    hardWords: [],
  };
  if (classes.length === 0) return { ok: true, value };

  const since = new Date(now.getTime() - INACTIVE_DAYS * DAY_MS).toISOString();
  const attention = roster.value.flatMap((s): AttentionRow[] => {
    const reason = s.lastActive === "" ? "never" : s.lastActive < since ? "inactive" : s.belowGoal ? "goal" : null;
    if (!reason) return [];
    const { email, displayName, fullName, avatar, lastActive, reviews7 } = s;
    return [{ email, displayName, fullName, avatar, classes: s.classes.map((c) => c.name), reason, lastActive, reviews7 }];
  });
  const order = { inactive: 0, never: 1, goal: 2 };
  attention.sort((a, b) => order[a.reason] - order[b.reason] || a.lastActive.localeCompare(b.lastActive) || a.reviews7 - b.reviews7);
  value.attention = attention.slice(0, MAX_ATTENTION);
  value.attentionTotal = attention.length;

  const ids = classes.map((c) => c.id);
  const marks = ids.map(() => "?").join(", ");
  const oldest = new Date(Date.parse(`${today}T00:00:00.000Z`) - 7 * DAY_MS).toISOString().slice(0, 10);
  const [due, hard] = await Promise.all([
    client.execute({
      sql: `SELECT s.group_id, s.deck_id, s.due_at, g.name AS class_name, d.name AS deck_name,
                   (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS cards,
                   (SELECT COUNT(*) FROM group_members m WHERE m.group_id = g.id AND m.role = 'member') AS students
            FROM deck_shares s JOIN groups g ON g.id = s.group_id JOIN decks d ON d.id = s.deck_id
            WHERE s.group_id IN (${marks}) AND s.featured = 1 AND s.due_at >= ?
            ORDER BY s.due_at < ?, s.due_at, g.name LIMIT ?`,
      args: [...ids, oldest, today, MAX_DEADLINES],
    }),
    client.execute({
      sql: `SELECT l.card_id, c.text, c.answer, d.mode, COUNT(*) AS answers, SUM(l.correct = 0) AS misses
            FROM review_logs l JOIN cards c ON c.id = l.card_id JOIN decks d ON d.id = c.deck_id
            WHERE l.counted = 1 AND l.reviewed_at >= ?
              AND l.deck_id IN (SELECT deck_id FROM deck_shares WHERE group_id IN (${marks}))
              AND l.user_id IN (SELECT user_id FROM group_members WHERE role = 'member' AND group_id IN (${marks}))
            GROUP BY l.card_id
            HAVING COUNT(*) >= ? AND SUM(l.correct = 0) > 0
            ORDER BY 1.0 * SUM(l.correct = 0) / COUNT(*) DESC, SUM(l.correct = 0) DESC, c.text LIMIT ?`,
      args: [new Date(now.getTime() - 30 * DAY_MS).toISOString(), ...ids, ...ids, MIN_ANSWERS, MAX_HARD_WORDS],
    }),
  ]);

  const met = new Map<string, number[]>();
  if (due.rows.length > 0) {
    const deckIds = [...new Set(due.rows.map((row) => String(row.deck_id)))];
    const counts = await client.execute({
      sql: `SELECT m.group_id, c.deck_id, m.user_id, COUNT(DISTINCT c.id) AS n
            FROM cards c JOIN card_progress p ON p.card_id = c.id JOIN group_members m ON m.user_id = p.user_id AND m.role = 'member'
            WHERE c.deck_id IN (${deckIds.map(() => "?").join(", ")}) AND m.group_id IN (${marks})
            GROUP BY m.group_id, c.deck_id, m.user_id`,
      args: [...deckIds, ...ids],
    });
    for (const row of counts.rows) {
      const key = `${row.group_id}\u0000${row.deck_id}`;
      met.set(key, [...(met.get(key) ?? []), Number(row.n)]);
    }
  }
  value.deadlines = due.rows.map((row) => {
    const counts = met.get(`${row.group_id}\u0000${row.deck_id}`) ?? [];
    const cards = Number(row.cards);
    return {
      classId: String(row.group_id),
      className: String(row.class_name),
      deckId: String(row.deck_id),
      deckName: String(row.deck_name),
      dueAt: String(row.due_at),
      past: String(row.due_at) < today,
      students: Number(row.students),
      finished: cards > 0 ? counts.filter((n) => n >= cards).length : 0,
      started: counts.length,
    };
  });
  value.hardWords = hard.rows.map((row) => {
    const mode: Mode = isMode(row.mode) ? row.mode : "fres";
    const [fr, other] = learntIsSource(mode) ? [row.text, row.answer] : [row.answer, row.text];
    return { cardId: String(row.card_id), fr: String(fr), other: String(other), otherLang: otherLang(mode), learnt: learntLang(mode), misses: Number(row.misses), answers: Number(row.answers) };
  });
  return { ok: true, value };
}
