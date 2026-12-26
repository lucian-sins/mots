/**
 * Smaller tools of the teacher tab: a deck made from the most missed words, a class copied for the next
 * year, the marks as a file and the page of one student. Only class work is ever read (see teacher.ts).
 */

import type { Client } from "@libsql/client";
import { ClassAccessRepo } from "./class-access";
import { ClassRepo, type RosterRow } from "./classes";
import { ClassTestRepo } from "./class-tests";
import { ensureSchema, getDb } from "./db";
import { type Card, DeckRepo, type NewCard } from "./decks";
import type { Group, GroupResult } from "./groups";
import { type LearntLang, type Mode, defaultArticles, isMode, learntIsSource, learntLang, modeOf, otherLang } from "./lang";
import { gradeOf } from "./quiz";
import { TeacherRepo } from "./teacher";
import { userKey } from "./user-key";

const DAY_MS = 86_400_000;
export const MAX_PRACTICE_WORDS = 30;
const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const marks = (n: number) => Array.from({ length: n }, () => "?").join(", ");

// ---------------------------------------------------------------------------
// Practise the missed words
// ---------------------------------------------------------------------------

/** A card with the word being learnt on the front, whatever way round its deck was. */
function learntFirst(card: Card, mode: Mode): NewCard {
  const { id: _id, deckId: _deck, userId: _user, fsrs: _fsrs, due: _due, createdAt: _created, updatedAt: _updated, ...content } = card;
  return learntIsSource(mode) ? content : { ...content, text: card.answer, answer: card.text, sourceGender: card.targetGender, targetGender: card.sourceGender };
}

/** One new deck with these words (one for each pair of languages when there are more), assigned to the classes of its language. */
export async function assignMissedWords(
  teacherId: string,
  input: { cardIds: unknown; name: unknown; classIds: unknown; dueAt?: string },
  client: Client = getDb(),
): Promise<GroupResult<{ deckIds: string[]; words: number }>> {
  await ensureSchema(client);
  const ids = Array.isArray(input.cardIds) ? [...new Set(input.cardIds.filter((id): id is string => typeof id === "string" && id !== ""))].slice(0, MAX_PRACTICE_WORDS) : [];
  const classIds = Array.isArray(input.classIds) ? input.classIds.filter((id): id is string => typeof id === "string" && id !== "") : [];
  if (ids.length === 0) return fail(400, "Choose at least one word.");
  if (classIds.length === 0) return fail(400, "Choose at least one class.");
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 80) : "";
  if (!name) return fail(400, "Deck name is required.");
  const access = new ClassAccessRepo(client);
  const classes: Group[] = [];
  for (const id of new Set(classIds)) {
    const auth = await access.teacherClass(teacherId, id, { active: true });
    if (!auth.ok) return auth;
    classes.push(auth.value);
  }
  const decks = new DeckRepo(client);
  // The words come from decks this teacher can see; anything else is left out.
  const rows = (await client.execute({ sql: `SELECT id, deck_id FROM cards WHERE id IN (${marks(ids.length)})`, args: ids })).rows;
  const sources = await decks.getDecks(teacherId, [...new Set(rows.map((row) => String(row.deck_id)))]);
  const cards = await decks.listCardsForDecks(teacherId, sources.map((deck) => deck.id));
  const wanted = new Set(ids);
  const byMode = new Map<Mode, NewCard[]>();
  for (const source of sources) {
    const list = (cards.get(source.id) ?? []).filter((card) => wanted.has(card.id)).map((card) => learntFirst(card, source.mode));
    const mode = modeOf(learntLang(source.mode), otherLang(source.mode));
    if (list.length > 0) byMode.set(mode, [...(byMode.get(mode) ?? []), ...list]);
  }
  if (byMode.size === 0) return fail(404, "Card not found.");
  const modes = [...byMode.keys()];
  const learners = (mode: Mode) => classes.filter((group) => group.lang === learntLang(mode)).map((group) => group.id);
  if (modes.some((mode) => learners(mode).length === 0)) return fail(400, "Some of those words are for a class of another language.");
  const bilingual = new Set(modes.map(learntLang)).size > 1;

  const deckIds: string[] = [];
  let words = 0;
  for (const [mode, list] of byMode) {
    const deck = await decks.createDeck(teacherId, {
      name: modes.length > 1 ? `${name.slice(0, 74)} (${(bilingual ? learntLang(mode) : otherLang(mode)).toUpperCase()})` : name,
      mode,
      articleMode: defaultArticles(mode),
      cover: "random",
    });
    words += (await decks.addCards(teacherId, deck.id, list)).added;
    const assigned = await access.assignDeck(teacherId, deck.id, learners(mode), input.dueAt ?? "");
    if (!assigned.ok) return assigned;
    deckIds.push(deck.id);
  }
  return { ok: true, value: { deckIds, words } };
}

// ---------------------------------------------------------------------------
// Reuse a class
// ---------------------------------------------------------------------------

/** A new class with the settings and the decks of another (archived ones too), without its students, dates or results. */
export async function reuseClass(
  teacherId: string,
  input: { id: unknown; name: unknown; term?: unknown },
  client: Client = getDb(),
): Promise<GroupResult<{ id: string; decks: number }>> {
  const auth = await new ClassAccessRepo(client).teacherClass(teacherId, typeof input.id === "string" ? input.id : "");
  if (!auth.ok) return auth;
  const from = auth.value;
  const row = (await client.execute({ sql: "SELECT weekly_goal FROM groups WHERE id = ?", args: [from.id] })).rows[0];
  const created = await new ClassRepo(client).createClass(teacherId, {
    name: typeof input.name === "string" ? input.name : "",
    lang: from.lang,
    emoji: from.emoji,
    color: from.color,
    level: from.level,
    schedule: from.schedule,
    term: typeof input.term === "string" ? input.term : "",
    description: from.description,
    weeklyGoal: Number(row?.weekly_goal ?? 0),
  });
  if (!created.ok) return created;
  const { id } = created.value;
  // Only the teacher's own decks: a colleague decides about theirs.
  const copied = await client.execute({
    sql: `INSERT OR IGNORE INTO deck_shares (deck_id, group_id, permission, shared_by, shared_at, featured, featured_note, featured_at)
          SELECT s.deck_id, ?, s.permission, ?, ?, s.featured, s.featured_note, s.featured_at
          FROM deck_shares s JOIN decks d ON d.id = s.deck_id WHERE s.group_id = ? AND d.user_id = ?`,
    args: [id, teacherId, new Date().toISOString(), from.id, teacherId],
  });
  return { ok: true, value: { id, decks: Number(copied.rowsAffected) } };
}

// ---------------------------------------------------------------------------
// Marks as a file
// ---------------------------------------------------------------------------

/** One cell. A text that a spreadsheet would run as a formula gets an apostrophe in front. */
export function csvCell(value: string | number, separator: string): string {
  if (typeof value === "number") return separator === ";" ? String(value).replace(".", ",") : String(value);
  const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /["\r\n]/.test(text) || text.includes(separator) ? `"${text.replace(/"/g, '""')}"` : text;
}

export interface CsvLabels {
  student: string;
  nickname: string;
  lastActive: string;
  reviews7: string;
  accuracy7: string;
  /** "{name}": a deck column (share of its words met), a test column (mark out of ten). */
  deck: string;
  test: string;
  average: string;
}

/**
 * The class as a table for Excel: a line per student, a column per highlighted deck and per test.
 * Spanish Excel separates with ";" and writes 7,5; `separator` picks one or the other.
 */
export async function gradesCsv(
  teacherId: string,
  classId: string,
  labels: CsvLabels,
  separator: ";" | ",",
  client: Client = getDb(),
  now = new Date(),
): Promise<GroupResult<{ csv: string; className: string }>> {
  const auth = await new ClassAccessRepo(client).teacherClass(teacherId, classId);
  if (!auth.ok) return auth;
  const progress = await new TeacherRepo(client).classProgress(teacherId, classId, now);
  if (!progress.ok) return progress;
  const tests = (await new ClassTestRepo(client).list(teacherId, now, classId)).reverse();
  const results = await client.execute({
    sql: `SELECT r.test_id, r.user_id, r.points, r.total FROM class_test_results r JOIN class_tests t ON t.id = r.test_id
          WHERE t.group_id = ? AND r.finished_at != ''`,
    args: [classId],
  });
  const grades = new Map(results.rows.map((row) => [`${row.test_id}\u0000${row.user_id}`, gradeOf(Number(row.points), Number(row.total))]));
  const { featuredDecks, members } = progress.value;
  const head = [
    labels.student,
    labels.nickname,
    labels.lastActive,
    labels.reviews7,
    labels.accuracy7,
    ...featuredDecks.map((deck) => labels.deck.replace("{name}", deck.name)),
    ...tests.map((test) => labels.test.replace("{name}", test.title)),
    ...(tests.length > 0 ? [labels.average] : []),
  ];
  const lines = members
    .filter((member) => member.role === "member")
    .map((member) => {
      const own = tests.map((test) => grades.get(`${test.id}\u0000${member.userId}`));
      const taken = own.filter((grade): grade is number => grade !== undefined);
      return [
        member.fullName || member.displayName,
        member.displayName,
        member.lastActive.slice(0, 10),
        member.reviews7,
        member.accuracy7 === null ? "" : Math.round(member.accuracy7 * 100),
        ...member.decks.map((deck) => (deck.total > 0 ? Math.round((deck.started / deck.total) * 100) : 0)),
        ...own.map((grade) => grade ?? ""),
        ...(tests.length > 0 ? [taken.length > 0 ? Math.round((taken.reduce((a, b) => a + b, 0) / taken.length) * 10) / 10 : ""] : []),
      ];
    });
  const csv = [head, ...lines].map((line) => line.map((cell) => csvCell(cell, separator)).join(separator)).join("\r\n");
  // The mark at the start tells Excel that the accents are UTF-8.
  return { ok: true, value: { csv: `\ufeff${csv}\r\n`, className: auth.value.name } };
}

// ---------------------------------------------------------------------------
// One student
// ---------------------------------------------------------------------------

export const REPORT_WEEKS = 8;

export interface StudentReport {
  student: RosterRow;
  key: string;
  /** The last weeks, the oldest first; each is seven days ending today, 7 days ago… */
  weeks: { start: string; answers: number; correct: number }[];
  /** Answers, right ones and time over those weeks. */
  answers: number;
  correct: number;
  minutes: number;
  decks: { id: string; name: string; cards: number; met: number; className: string; dueAt: string }[];
  weakWords: { cardId: string; fr: string; other: string; otherLang: "es" | "en"; learnt: LearntLang; misses: number; answers: number }[];
  tests: { id: string; title: string; className: string; grade: number | null; closed: boolean }[];
}

export async function studentReport(teacherId: string, key: string, client: Client = getDb(), now = new Date()): Promise<GroupResult<StudentReport>> {
  const roster = await new ClassRepo(client).teacherRoster(teacherId, {}, now);
  if (!roster.ok) return roster;
  const student = roster.value.find((row) => userKey(row.email) === key);
  if (!student) return fail(404, "That student is not in any of your classes.");
  const classIds = student.classes.map((c) => c.id);
  const inClasses = `(SELECT deck_id FROM deck_shares WHERE group_id IN (${marks(classIds.length)}))`;
  const since = new Date(now.getTime() - REPORT_WEEKS * 7 * DAY_MS).toISOString();
  const [weekRows, deckRows, wordRows, testRows] = await Promise.all([
    client.execute({
      // A pause of minutes in front of a card is not study time: one minute per answer at most.
      sql: `SELECT CAST((julianday(?) - julianday(l.reviewed_at)) / 7 AS INTEGER) AS ago, COUNT(*) AS answers, SUM(l.correct = 1) AS correct, SUM(MIN(l.duration_ms, 60000)) AS ms
            FROM review_logs l WHERE l.user_id = ? AND l.counted = 1 AND l.reviewed_at > ? AND l.deck_id IN ${inClasses} GROUP BY ago`,
      args: [now.toISOString(), student.email, since, ...classIds],
    }),
    client.execute({
      sql: `SELECT d.id, d.name, g.name AS class_name, s.due_at, (SELECT COUNT(*) FROM cards c WHERE c.deck_id = d.id) AS cards,
                   (SELECT COUNT(DISTINCT c.id) FROM cards c JOIN card_progress p ON p.card_id = c.id AND p.user_id = ? WHERE c.deck_id = d.id) AS met
            FROM deck_shares s JOIN decks d ON d.id = s.deck_id JOIN groups g ON g.id = s.group_id
            WHERE s.group_id IN (${marks(classIds.length)}) ORDER BY s.featured DESC, s.due_at = '', s.due_at, d.name`,
      args: [student.email, ...classIds],
    }),
    client.execute({
      sql: `SELECT l.card_id, c.text, c.answer, d.mode, COUNT(*) AS answers, SUM(l.correct = 0) AS misses
            FROM review_logs l JOIN cards c ON c.id = l.card_id JOIN decks d ON d.id = c.deck_id
            WHERE l.user_id = ? AND l.counted = 1 AND l.reviewed_at > ? AND l.deck_id IN ${inClasses}
            GROUP BY l.card_id HAVING SUM(l.correct = 0) > 0
            ORDER BY SUM(l.correct = 0) DESC, 1.0 * SUM(l.correct = 0) / COUNT(*) DESC, c.text LIMIT 12`,
      args: [student.email, since, ...classIds],
    }),
    client.execute({
      sql: `SELECT t.id, t.title, t.closes_at, g.name AS class_name, r.points, r.total, r.finished_at
            FROM class_tests t JOIN groups g ON g.id = t.group_id
            LEFT JOIN class_test_results r ON r.test_id = t.id AND r.user_id = ?
            WHERE t.group_id IN (${marks(classIds.length)}) ORDER BY t.created_at DESC LIMIT 20`,
      args: [student.email, ...classIds],
    }),
  ]);
  const byWeek = new Map(weekRows.rows.map((row) => [Number(row.ago), row]));
  const weeks = Array.from({ length: REPORT_WEEKS }, (_, i) => {
    const ago = REPORT_WEEKS - 1 - i;
    const row = byWeek.get(ago);
    return { start: new Date(now.getTime() - ((ago + 1) * 7 - 1) * DAY_MS).toISOString(), answers: Number(row?.answers ?? 0), correct: Number(row?.correct ?? 0) };
  });
  const sum = (field: "answers" | "correct" | "ms") => weekRows.rows.reduce((total, row) => total + Number(row[field] ?? 0), 0);
  return {
    ok: true,
    value: {
      student,
      key,
      weeks,
      answers: sum("answers"),
      correct: sum("correct"),
      minutes: Math.round(sum("ms") / 60_000),
      decks: deckRows.rows.map((row) => ({ id: String(row.id), name: String(row.name), cards: Number(row.cards), met: Number(row.met), className: String(row.class_name), dueAt: String(row.due_at) })),
      weakWords: wordRows.rows.map((row) => {
        const mode: Mode = isMode(row.mode) ? row.mode : "fres";
        const [fr, other] = learntIsSource(mode) ? [row.text, row.answer] : [row.answer, row.text];
        return { cardId: String(row.card_id), fr: String(fr), other: String(other), otherLang: otherLang(mode), learnt: learntLang(mode), misses: Number(row.misses), answers: Number(row.answers) };
      }),
      tests: testRows.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        className: String(row.class_name),
        grade: String(row.finished_at ?? "") === "" ? null : gradeOf(Number(row.points), Number(row.total)),
        closed: String(row.closes_at) !== "" && Date.parse(String(row.closes_at)) <= now.getTime(),
      })),
    },
  };
}
