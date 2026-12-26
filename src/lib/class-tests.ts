/**
 * Tests with a mark. The teacher picks a deck, how many questions and an optional last day; the server
 * writes the questions, keeps the answers to itself until the student hands in, and marks.
 * One attempt per student; the teacher can give somebody a new one.
 */

import type { Client } from "@libsql/client";
import { ClassAccessRepo } from "./class-access";
import { ensureSchema, getDb } from "./db";
import { DeckRepo } from "./decks";
import { type GroupResult, OTHER_LANGUAGE, sameLanguage } from "./groups";
import type { LearntLang } from "./lang";
import { type Question, type QuizKind, asked, buildQuestions, gradeOf, parseQuestions, pointsFor, shuffled } from "./quiz";
import { seeded } from "./games";
import { fullNameOf } from "./real-name";
import { isValidDueDate } from "./teacher";
import { addDaysToKey, zonedLocalToDate } from "./time";
import { userKey } from "./user-key";

export const TEST_SIZES = [5, 10, 15, 20, 30] as const;
export const MAX_TEST_TITLE = 80;
export const MAX_TESTS_PER_CLASS = 100;
/** Somebody who is answering when the time is up can still hand in for this long. */
const GRACE_MS = 10 * 60_000;

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export interface TestSummary {
  id: string;
  classId: string;
  className: string;
  title: string;
  kind: QuizKind;
  questions: number;
  dueAt: string;
  closed: boolean;
  createdAt: string;
  students: number;
  done: number;
  /** Mean mark out of ten, null while nobody has finished. */
  average: number | null;
}

export interface TestResultRow {
  key: string;
  name: string;
  nickname: string;
  avatar: string;
  seed: string;
  state: "done" | "started" | "none";
  grade: number | null;
  finishedAt: string;
}

export interface TestReport extends TestSummary {
  results: TestResultRow[];
  /** Every question with how many got it right, the hardest first. */
  items: { prompt: string; lang: "es" | "en"; learnt: LearntLang; answer: string; right: number; answers: number }[];
}

export interface CorrectedAnswer {
  prompt: string;
  lang: "es" | "en";
  learnt: LearntLang;
  answer: string;
  given: string;
  points: number;
}

/** A test as its student meets it. `questions` never carries an answer; `corrected` comes with the mark. */
export interface StudentTest {
  id: string;
  classId: string;
  title: string;
  kind: QuizKind;
  dueAt: string;
  state: "open" | "done" | "closed";
  questions: ReturnType<typeof asked>[];
  grade: number | null;
  corrected: CorrectedAnswer[];
}

interface StoredAnswer {
  given: string;
  points: number;
}

/** Each student gets the questions in their own order, the same one every time. */
export function orderFor(testId: string, userId: string, count: number): number[] {
  let n = 0;
  return shuffled(Array.from({ length: count }, (_, i) => i), () => seeded(`${testId}:${userId}:${n++}`));
}

function parseAnswers(raw: unknown): StoredAnswer[] {
  try {
    const value: unknown = JSON.parse(String(raw));
    return Array.isArray(value) ? (value as StoredAnswer[]) : [];
  } catch {
    return [];
  }
}

const isClosed = (closesAt: unknown, now: Date): boolean => {
  const at = String(closesAt ?? "");
  return at !== "" && Date.parse(at) <= now.getTime();
};

export class ClassTestRepo {
  private readonly schema: Promise<void>;
  private readonly access: ClassAccessRepo;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
    this.access = new ClassAccessRepo(client);
  }

  // -- teacher ----------------------------------------------------------------------

  async create(
    teacherId: string,
    input: { classIds: unknown; deckId: unknown; title?: unknown; count: unknown; kind: unknown; dueAt?: unknown },
    timeZone = "UTC",
    now = new Date(),
  ): Promise<GroupResult<{ ids: string[]; title: string; /** The test of each class. */ tests: Record<string, string> }>> {
    await this.schema;
    const classIds = Array.isArray(input.classIds) ? [...new Set(input.classIds.filter((id): id is string => typeof id === "string" && id !== ""))] : [];
    if (classIds.length === 0) return fail(400, "Choose at least one class.");
    if (classIds.length > 20) return fail(400, "You can choose at most 20 classes.");
    const classes = [];
    for (const id of classIds) {
      const auth = await this.access.teacherClass(teacherId, id, { active: true });
      if (!auth.ok) return auth;
      classes.push(auth.value);
    }
    const count = Number(input.count);
    if (!(TEST_SIZES as readonly number[]).includes(count)) return fail(400, "Choose how many questions.");
    const kind: QuizKind = input.kind === "write" ? "write" : "choice";
    const dueAt = typeof input.dueAt === "string" ? input.dueAt.trim() : "";
    if (dueAt !== "" && !isValidDueDate(dueAt)) return fail(400, "The due date must be YYYY-MM-DD.");
    const closesAt = dueAt === "" ? "" : (zonedLocalToDate(`${addDaysToKey(dueAt, 1)}T00:00`, timeZone)?.toISOString() ?? "");
    if (isClosed(closesAt, now)) return fail(400, "Choose a day that has not passed.");

    const decks = new DeckRepo(this.client);
    const deck = typeof input.deckId === "string" ? await decks.getDeck(teacherId, input.deckId) : null;
    if (!deck) return fail(404, "Deck not found.");
    if (classes.some((group) => !sameLanguage(deck.mode, group))) return fail(400, OTHER_LANGUAGE);
    const questions = buildQuestions(await decks.listCards(teacherId, deck.id), deck, count, kind);
    if (!questions) return fail(400, "That deck needs at least 4 different words.");
    const title = (typeof input.title === "string" ? input.title.trim().slice(0, MAX_TEST_TITLE) : "") || deck.name.slice(0, MAX_TEST_TITLE);

    const used = await this.client.execute({
      sql: `SELECT group_id, COUNT(*) AS n FROM class_tests WHERE group_id IN (${classIds.map(() => "?").join(", ")}) GROUP BY group_id`,
      args: classIds,
    });
    if (used.rows.some((row) => Number(row.n) >= MAX_TESTS_PER_CLASS)) return fail(400, `A class can have at most ${MAX_TESTS_PER_CLASS} tests. Delete an old one first.`);
    const rows = classIds.map((classId) => ({ id: crypto.randomUUID(), classId }));
    await this.client.batch(
      rows.map(({ id, classId }) => ({
        sql: `INSERT INTO class_tests (id, group_id, created_by, title, kind, questions, due_at, closes_at, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, classId, teacherId, title, kind, JSON.stringify(questions), dueAt, closesAt, now.toISOString()],
      })),
      "write",
    );
    return { ok: true, value: { ids: rows.map((row) => row.id), title, tests: Object.fromEntries(rows.map((row) => [row.classId, row.id])) } };
  }

  /** Every test of the teacher's active classes, the newest first. */
  async list(teacherId: string, now = new Date(), classId = ""): Promise<TestSummary[]> {
    await this.schema;
    const result = await this.client.execute({
      sql: `SELECT t.*, g.name AS class_name, json_array_length(t.questions) AS n_questions,
                   (SELECT COUNT(*) FROM group_members s WHERE s.group_id = g.id AND s.role = 'member') AS students,
                   COUNT(r.user_id) AS done, SUM(r.points / MAX(r.total, 1)) AS marks
            FROM class_tests t
            JOIN groups g ON g.id = t.group_id AND g.kind = 'class' AND (g.archived_at = '' OR ? != '')
            JOIN group_members m ON m.group_id = g.id AND m.user_id = ? AND m.role IN ('owner', 'moderator')
            JOIN users u ON u.email = m.user_id AND u.teacher = 1
            LEFT JOIN class_test_results r ON r.test_id = t.id AND r.finished_at != ''
              AND EXISTS (SELECT 1 FROM group_members s WHERE s.group_id = g.id AND s.user_id = r.user_id AND s.role = 'member')
            WHERE ? = '' OR g.id = ?
            GROUP BY t.id ORDER BY t.created_at DESC, t.id`,
      args: [classId, teacherId, classId, classId],
    });
    return result.rows.map((row) => this.summary(row, now));
  }

  private summary(row: Record<string, unknown>, now: Date): TestSummary {
    const done = Number(row.done ?? 0);
    return {
      id: String(row.id),
      classId: String(row.group_id),
      className: String(row.class_name),
      title: String(row.title),
      kind: row.kind === "write" ? "write" : "choice",
      questions: Number(row.n_questions),
      dueAt: String(row.due_at),
      closed: isClosed(row.closes_at, now),
      createdAt: String(row.created_at),
      students: Number(row.students),
      done,
      average: done > 0 ? gradeOf(Number(row.marks), done) : null,
    };
  }

  private async teacherTest(teacherId: string, testId: unknown) {
    await this.schema;
    const row = typeof testId === "string" ? (await this.client.execute({ sql: "SELECT * FROM class_tests WHERE id = ?", args: [testId] })).rows[0] : undefined;
    if (!row) return fail(404, "Test not found.");
    const auth = await this.access.teacherClass(teacherId, String(row.group_id));
    // Somebody else's test looks like one that does not exist.
    if (!auth.ok) return auth.status === 404 ? fail(404, "Test not found.") : auth;
    return { ok: true as const, value: { row, group: auth.value } };
  }

  async report(teacherId: string, testId: string, now = new Date()): Promise<GroupResult<TestReport>> {
    const found = await this.teacherTest(teacherId, testId);
    if (!found.ok) return found;
    const { row, group } = found.value;
    const students = await this.client.execute({
      sql: `SELECT m.user_id, COALESCE(u.display_name, '') AS nickname, COALESCE(u.first_name, '') AS first_name, COALESCE(u.last_name, '') AS last_name,
                   COALESCE(u.avatar, '') AS avatar, r.answers, r.points, r.total, r.finished_at
            FROM group_members m LEFT JOIN users u ON u.email = m.user_id
            LEFT JOIN class_test_results r ON r.user_id = m.user_id AND r.test_id = ?
            WHERE m.group_id = ? AND m.role = 'member'`,
      args: [String(row.id), group.id],
    });
    const questions = parseQuestions(row.questions);
    const right = questions.map(() => 0);
    let marks = 0;
    const results = students.rows.map((s): TestResultRow => {
      const state = s.finished_at == null ? "none" : s.finished_at === "" ? "started" : "done";
      const nickname = String(s.nickname);
      if (state === "done") {
        parseAnswers(s.answers).forEach((answer, i) => (right[i] = (right[i] ?? 0) + (answer.points === 1 ? 1 : 0)));
        marks += Number(s.points) / Math.max(1, Number(s.total));
      }
      return {
        key: userKey(String(s.user_id)),
        name: fullNameOf(s.first_name, s.last_name) || nickname,
        nickname,
        avatar: String(s.avatar),
        seed: String(s.user_id),
        state,
        grade: state === "done" ? gradeOf(Number(s.points), Number(s.total)) : null,
        finishedAt: state === "done" ? String(s.finished_at) : "",
      };
    });
    const order = { done: 0, started: 1, none: 2 };
    results.sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
    const done = results.filter((r) => r.state === "done").length;
    const items = questions
      .map(({ prompt, lang, learnt, answer }, i) => ({ prompt, lang, learnt: learnt ?? "fr", answer, right: right[i]!, answers: done }))
      .sort((a, b) => a.right - b.right);
    return {
      ok: true,
      value: { ...this.summary({ ...row, class_name: group.name, n_questions: questions.length, students: results.length, done, marks }, now), results, items },
    };
  }

  /** Give a student a new attempt: the old one is forgotten. */
  async reopen(teacherId: string, testId: unknown, studentKey: unknown): Promise<GroupResult> {
    const found = await this.teacherTest(teacherId, testId);
    if (!found.ok) return found;
    const id = String(found.value.row.id);
    const rows = (await this.client.execute({ sql: "SELECT user_id FROM class_test_results WHERE test_id = ?", args: [id] })).rows;
    const student = rows.map((row) => String(row.user_id)).find((user) => userKey(user) === studentKey);
    if (!student) return fail(404, "That student has not done this test.");
    await this.client.execute({ sql: "DELETE FROM class_test_results WHERE test_id = ? AND user_id = ?", args: [id, student] });
    return { ok: true };
  }

  async remove(teacherId: string, testId: unknown): Promise<GroupResult> {
    const found = await this.teacherTest(teacherId, testId);
    if (!found.ok) return found;
    const id = String(found.value.row.id);
    await this.client.batch(
      [
        { sql: "DELETE FROM class_test_results WHERE test_id = ?", args: [id] },
        { sql: "DELETE FROM class_reminders WHERE kind = 'test' AND ref_id = ?", args: [id] },
        { sql: "DELETE FROM class_tests WHERE id = ?", args: [id] },
      ],
      "write",
    );
    return { ok: true };
  }

  // -- student ----------------------------------------------------------------------

  private async studentRow(userId: string, testId: string) {
    await this.schema;
    return (
      await this.client.execute({
        sql: `SELECT t.*, r.answers, r.points, r.total, r.started_at, r.finished_at
              FROM class_tests t
              JOIN groups g ON g.id = t.group_id AND g.archived_at = ''
              JOIN group_members m ON m.group_id = t.group_id AND m.user_id = ? AND m.role = 'member'
              LEFT JOIN class_test_results r ON r.test_id = t.id AND r.user_id = m.user_id
              WHERE t.id = ?`,
        args: [userId, testId],
      })
    ).rows[0];
  }

  private view(row: Record<string, unknown>, userId: string, now: Date): StudentTest {
    const id = String(row.id);
    const questions = parseQuestions(row.questions);
    const order = orderFor(id, userId, questions.length);
    const done = String(row.finished_at ?? "") !== "";
    const answers = parseAnswers(row.answers);
    const state = done ? "done" : isClosed(row.closes_at, now) ? "closed" : "open";
    return {
      id,
      classId: String(row.group_id),
      title: String(row.title),
      kind: row.kind === "write" ? "write" : "choice",
      dueAt: String(row.due_at),
      state,
      questions: state === "open" ? order.map((i) => asked(questions[i]!)) : [],
      grade: done ? gradeOf(Number(row.points), Number(row.total)) : null,
      corrected: done
        ? order.map((i) => {
            const { prompt, lang, learnt, answer } = questions[i]!;
            return { prompt, lang, learnt: learnt ?? "fr", answer, given: answers[i]?.given ?? "", points: answers[i]?.points ?? 0 };
          })
        : [],
    };
  }

  /** The test for one of its students (null for anybody else). Opening it does not start it. */
  async forStudent(userId: string, testId: string, now = new Date()): Promise<StudentTest | null> {
    const row = await this.studentRow(userId, testId);
    return row ? this.view(row, userId, now) : null;
  }

  async start(userId: string, testId: string, now = new Date()): Promise<GroupResult> {
    const row = await this.studentRow(userId, testId);
    if (!row) return fail(404, "Test not found.");
    if (isClosed(row.closes_at, now)) return fail(400, "This test is closed.");
    await this.client.execute({
      sql: "INSERT OR IGNORE INTO class_test_results (test_id, user_id, started_at) VALUES (?, ?, ?)",
      args: [testId, userId, now.toISOString()],
    });
    return { ok: true };
  }

  /** `given` is in the student's own order. The first hand-in counts; a repeated one gets the same mark back. */
  async submit(userId: string, testId: string, given: unknown, now = new Date()): Promise<GroupResult<StudentTest>> {
    const row = await this.studentRow(userId, testId);
    if (!row) return fail(404, "Test not found.");
    if (String(row.finished_at ?? "") === "") {
      if (row.started_at == null) return fail(400, "Start the test first.");
      const closesAt = String(row.closes_at);
      if (closesAt !== "" && Date.parse(closesAt) + GRACE_MS <= now.getTime()) return fail(400, "This test is closed.");
      const questions = parseQuestions(row.questions);
      const list = Array.isArray(given) ? given : [];
      const answers: StoredAnswer[] = questions.map(() => ({ given: "", points: 0 }));
      orderFor(testId, userId, questions.length).forEach((q, position) => {
        const text = typeof list[position] === "string" ? (list[position] as string).trim().slice(0, 200) : "";
        answers[q] = { given: text, points: pointsFor(questions[q] as Question, text) };
      });
      await this.client.execute({
        sql: "UPDATE class_test_results SET answers = ?, points = ?, total = ?, finished_at = ? WHERE test_id = ? AND user_id = ? AND finished_at = ''",
        args: [JSON.stringify(answers), answers.reduce((sum, a) => sum + a.points, 0), questions.length, now.toISOString(), testId, userId],
      });
    }
    const after = await this.studentRow(userId, testId);
    return after ? { ok: true, value: this.view(after, userId, now) } : fail(404, "Test not found.");
  }
}

let singleton: ClassTestRepo | null = null;

export function getClassTests(): ClassTestRepo {
  singleton ??= new ClassTestRepo();
  return singleton;
}
