import { createClient } from "@libsql/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClassAccessRepo } from "../src/lib/class-access";
import { classTasks, dismissReminder } from "../src/lib/class-tasks";
import { ClassTestRepo, orderFor } from "../src/lib/class-tests";
import { ClassRepo } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { gradeText } from "../src/lib/grade-text";
import { LEAD_MS, LiveGameRepo, livePoints } from "../src/lib/live-game";
import { sendMailBatch, senderAs } from "../src/lib/mail";
import { isSession } from "../src/lib/page-moves";
import { buildQuestions, gradeOf, parseQuestions, pointsFor } from "../src/lib/quiz";
import { emailStudents, mailDesk, remindStudents } from "../src/lib/teacher-mail";
import { assignMissedWords, csvCell, gradesCsv, reuseClass, studentReport } from "../src/lib/teacher-tools";
import { userKey } from "../src/lib/user-key";

const [TEA, OTHER, ANA, BEN, OUT] = ["tea@x.com", "other@x.com", "ana@x.com", "ben@x.com", "out@x.com"];
const NOW = new Date("2026-12-20T10:00:00.000Z");
const WORDS = [["perro", "chien"], ["gato", "chat"], ["casa", "maison"], ["mesa", "table"], ["árbol", "arbre"], ["coche", "voiture"], ["coche", "auto"]] as const;

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [TEA, OTHER, ANA, BEN, OUT]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, created_at, teacher, first_name, display_name) VALUES (?, 'x', ?, ?, ?, ?)",
      args: [email, "2026-01-01T00:00:00.000Z", email === TEA || email === OTHER ? 1 : 0, email.split("@")[0]!, email.split("@")[0]!],
    });
  }
  const classes = new ClassRepo(client);
  const access = new ClassAccessRepo(client);
  const decks = new DeckRepo(client);
  const make = async (teacher: string, name: string, students: string[]) => {
    const made = await classes.createClass(teacher, { name, level: "A1", schedule: "", term: "", description: "", weeklyGoal: 3 });
    if (!made.ok) throw new Error(made.error);
    if (students.length > 0) await classes.addStudents(teacher, made.value.id, students);
    return made.value.id;
  };
  const { id: deckId } = await decks.createDeck(TEA, { name: "Básico", mode: "esfr", articleMode: "none" });
  await decks.addCards(TEA, deckId, WORDS.map(([text, answer]) => ({ text, answer })));
  const at = (text: string) => WORDS.findIndex(([word]) => word === text);
  const cards = (await decks.listCards(TEA, deckId)).sort((a, b) => at(a.text) - at(b.text));
  const deck = (await decks.getDeck(TEA, deckId))!;
  const classId = await make(TEA, "A1", [ANA, BEN]);
  let n = 0;
  const review = (user: string, cardId: string, correct: boolean, days = 1, inDeck = deckId) =>
    client.execute({
      sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, correct, duration_ms) VALUES (?, ?, ?, ?, 3, ?, ?, 600000)",
      args: [`r${n++}`, cardId, user, inDeck, new Date(NOW.getTime() - days * 86_400_000).toISOString(), correct ? 1 : 0],
    });
  return { client, classes, access, decks, make, deckId, deck, cards, classId, review };
}

describe("questions", () => {
  it("ask in the learner's language, answer in French and never offer two right options", async () => {
    const { cards, deck } = await setup();
    const questions = buildQuestions(cards, deck, 30, "choice")!;
    expect(questions).toHaveLength(6); // "coche" twice is one question
    for (const q of questions) {
      expect(q.lang).toBe("es");
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(pointsFor(q, q.answer)).toBe(1);
    }
    const car = questions.find((q) => q.prompt === "coche")!;
    expect(car.options.filter((o) => /voiture|auto/.test(o))).toHaveLength(1);
  });

  it("need four different words", async () => {
    const { cards, deck } = await setup();
    expect(buildQuestions(cards.filter((c) => ["coche", "gato", "mesa"].includes(c.text)), deck, 5, "choice")).toBeNull();
  });

  it("give half a point for a slip and accept every translation when typed", async () => {
    const { cards, deck } = await setup();
    const questions = buildQuestions(cards, deck, 30, "write")!;
    const of = (prompt: string) => questions.find((q) => q.prompt === prompt)!;
    expect(pointsFor(of("coche"), "voiture")).toBe(1);
    expect(pointsFor(of("coche"), "auto")).toBe(1);
    expect(pointsFor(of("casa"), "maisom")).toBe(0.5);
    expect(pointsFor(of("casa"), "chien")).toBe(0);
    expect(pointsFor(of("casa"), "")).toBe(0);
    expect(gradeOf(2.5, 3)).toBe(8.3);
    expect(gradeOf(0, 0)).toBe(0);
    expect(gradeText(7.5, "es")).toBe("7,5");
    expect(gradeText(7.5, "en")).toBe("7.5");
    expect(parseQuestions("nope")).toEqual([]);
  });
});

describe("class tests", () => {
  const input = (s: Awaited<ReturnType<typeof setup>>, over = {}) => ({ classIds: [s.classId], deckId: s.deckId, title: "Tema 1", count: 5, kind: "choice", dueAt: "", ...over });
  const made = async (s: Awaited<ReturnType<typeof setup>>, over = {}) => {
    const tests = new ClassTestRepo(s.client);
    const result = await tests.create(TEA, input(s, over), "Europe/Madrid", NOW);
    if (!result.ok) throw new Error(result.error);
    return { tests, id: result.value.ids[0]! };
  };

  it("are for the class's teacher only", async () => {
    const s = await setup();
    const { tests, id } = await made(s);
    expect((await tests.create(OTHER, input(s), "UTC", NOW)).ok).toBe(false);
    expect((await tests.create(ANA, input(s), "UTC", NOW)).ok).toBe(false);
    expect(await tests.report(OTHER, id)).toMatchObject({ ok: false, status: 404 });
    expect(await tests.remove(OTHER, id)).toMatchObject({ ok: false });
    expect(await tests.list(OTHER)).toEqual([]);
    expect(await tests.forStudent(OUT, id)).toBeNull();
    expect(await tests.start(OUT, id)).toMatchObject({ ok: false, status: 404 });
  });

  it("never send an answer before the hand-in, mark once, and show corrections after", async () => {
    const s = await setup();
    const { tests, id } = await made(s);
    const open = (await tests.forStudent(ANA, id, NOW))!;
    expect(open.state).toBe("open");
    expect(open.questions).toHaveLength(5);
    for (const q of open.questions) expect(Object.keys(q).sort()).toEqual(["lang", "learnt", "options", "prompt"]);
    expect(await tests.submit(ANA, id, [], NOW)).toMatchObject({ ok: false, error: "Start the test first." });
    await tests.start(ANA, id, NOW);
    const stored = parseQuestions((await s.client.execute("SELECT questions FROM class_tests")).rows[0]!.questions);
    const right = open.questions.map((q) => stored.find((x) => x.prompt === q.prompt)!.answer);
    const done = await tests.submit(ANA, id, [...right.slice(0, 4), "nada"], NOW);
    expect(done).toMatchObject({ ok: true, value: { state: "done", grade: 8, questions: [] } });
    if (done.ok) expect(done.value.corrected.map((c) => c.points)).toEqual([1, 1, 1, 1, 0]);
    // A second hand-in changes nothing.
    expect(await tests.submit(ANA, id, right, NOW)).toMatchObject({ ok: true, value: { grade: 8 } });

    const report = await tests.report(TEA, id, NOW);
    if (!report.ok) throw new Error(report.error);
    expect(report.value).toMatchObject({ done: 1, students: 2, average: 8 });
    expect(report.value.results.map((r) => [r.name, r.state])).toEqual([["ana", "done"], ["ben", "none"]]);
    expect(report.value.items[0]).toMatchObject({ right: 0, answers: 1 });
    expect(await tests.list(TEA, NOW)).toMatchObject([{ done: 1, students: 2, average: 8, questions: 5 }]);

    expect((await tests.reopen(TEA, id, userKey(ANA))).ok).toBe(true);
    expect((await tests.forStudent(ANA, id, NOW))!.state).toBe("open");
  });

  it("close at the end of the last day in the teacher's time zone, with ten minutes for who is in", async () => {
    const s = await setup();
    const { tests, id } = await made(s, { dueAt: "2026-12-21" });
    const at = (iso: string) => new Date(iso);
    expect((await tests.forStudent(ANA, id, at("2026-12-21T22:59:00Z")))!.state).toBe("open");
    await tests.start(ANA, id, at("2026-12-21T22:59:00Z"));
    expect((await tests.forStudent(ANA, id, at("2026-12-21T23:01:00Z")))!.state).toBe("closed");
    expect(await tests.start(BEN, id, at("2026-12-21T23:01:00Z"))).toMatchObject({ ok: false });
    expect((await tests.submit(ANA, id, [], at("2026-12-21T23:05:00Z"))).ok).toBe(true);
    expect(await tests.create(TEA, input(s, { dueAt: "2026-12-19" }), "Europe/Madrid", NOW)).toMatchObject({ ok: false });
  });

  it("put the questions in each student's own steady order", () => {
    expect(orderFor("t", ANA, 20)).toEqual(orderFor("t", ANA, 20));
    expect(orderFor("t", ANA, 20)).not.toEqual(orderFor("t", BEN, 20));
    expect([...orderFor("t", ANA, 20)].sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });
});

describe("live game", () => {
  const T = NOW.getTime();
  async function game() {
    const s = await setup();
    const live = new LiveGameRepo(s.client);
    const made = await live.create(TEA, { classId: s.classId, deckId: s.deckId, count: 5, seconds: 20 }, T);
    if (!made.ok) throw new Error(made.error);
    const id = made.value.id;
    const see = async (user: string, now = T) => {
      const r = await live.state(user, id, now);
      if (!r.ok) throw new Error(r.error);
      return r.value;
    };
    const answers = parseQuestions((await s.client.execute({ sql: "SELECT questions FROM live_games WHERE id = ?", args: [id] })).rows[0]!.questions);
    const right = (q: number) => answers[q]!.options.indexOf(answers[q]!.answer);
    return { ...s, live, id, see, right };
  }

  it("scores speed, only for right answers", () => {
    expect(livePoints(true, 20_000, 20)).toBe(1000);
    expect(livePoints(true, 0, 20)).toBe(500);
    expect(livePoints(true, 99_000, 20)).toBe(1000);
    expect(livePoints(false, 20_000, 20)).toBe(0);
  });

  it("runs from the lobby to the podium without giving the answer away", async () => {
    const { live, id, see, right } = await game();
    expect(await live.openFor(ANA, T)).toMatchObject({ id });
    expect(await live.openFor(OUT, T)).toBeNull();
    expect(await live.join(OUT, id)).toMatchObject({ ok: false, status: 404 });
    expect(await live.join(TEA, id)).toMatchObject({ ok: false });
    await live.join(ANA, id);
    await live.join(BEN, id);
    expect(await see(TEA)).toMatchObject({ phase: "lobby", players: 2, names: ["ana", "ben"], me: null });
    expect((await see(ANA)).names).toEqual([]);
    expect(await live.move(ANA, id, "next", -1, T)).toMatchObject({ ok: false, status: 403 });

    await live.move(TEA, id, "next", -1, T);
    await live.move(TEA, id, "next", -1, T); // a double tap
    const start = T + LEAD_MS;
    await live.answer(ANA, id, 0, right(0), start);
    const during = await see(ANA, start);
    expect(during).toMatchObject({ phase: "question", q: 0, answered: 1, correct: null, answer: "", counts: [], top: [] });
    expect(during.me).toMatchObject({ choice: right(0), points: 0, score: 0 });
    await live.answer(ANA, id, 0, (right(0) + 1) % 4, start); // only the first counts
    expect(await live.answer(BEN, id, 1, 0, start)).toMatchObject({ ok: false, status: 409 });
    await live.answer(BEN, id, 0, (right(0) + 1) % 4, start + 1000);
    const shown = await see(ANA, start + 1000);
    expect(shown).toMatchObject({ phase: "reveal", correct: right(0), me: { points: 1000, score: 1000, rank: 1 }, top: [{ name: "ana", points: 1000 }, { name: "ben", points: 0 }] });
    expect((await see(BEN, start + 1000)).me).toMatchObject({ points: 0, rank: 2 });

    for (let q = 0; q < 5; q++) await live.move(TEA, id, "next", q, T);
    expect((await see(TEA)).phase).toBe("done");
    expect(await live.openFor(ANA, T)).toBeNull();
  });

  it("does not reopen a question when somebody joins after the answer", async () => {
    const { live, id, see, right } = await game();
    await live.join(ANA, id);
    await live.move(TEA, id, "next", -1, T);
    await live.answer(ANA, id, 0, right(0), T + LEAD_MS);
    await live.join(BEN, id);
    expect((await see(BEN, T + LEAD_MS)).phase).toBe("reveal");
    expect(await live.answer(BEN, id, 0, right(0), T + LEAD_MS)).toMatchObject({ ok: false, status: 409 });
  });

  it("closes a question when its time is up and a forgotten game after some hours; a new one ends the old", async () => {
    const { live, id, see, right, classId, deckId } = await game();
    await live.join(ANA, id);
    await live.move(TEA, id, "next", -1, T);
    const late = T + LEAD_MS + 21_000;
    expect((await see(ANA, late)).phase).toBe("reveal");
    expect(await live.answer(ANA, id, 0, right(0), late)).toMatchObject({ ok: false, status: 409 });
    expect((await see(ANA, T + 4 * 3_600_000)).phase).toBe("done");
    await live.create(TEA, { classId, deckId, count: 5, seconds: 20 }, T + 1);
    expect((await see(TEA)).phase).toBe("done");
  });
});

describe("emails to students", () => {
  beforeEach(() => {
    vi.stubEnv("MAIL_FROM", "Mots <no-reply@mesmots.app>");
    vi.stubEnv("RESEND_API_KEY", "re_fake");
  });
  afterEach(() => vi.unstubAllEnvs());

  const post = (ok = true) => {
    const calls: { from: string; to: string[]; subject: string; html: string; text: string; replyTo?: string; key: string }[] = [];
    const send = async (from: string, messages: readonly { to: string; subject: string; html: string; text: string }[], options: { replyTo?: string; idempotencyKey: string }) => {
      calls.push({ from, to: messages.map((m) => m.to), subject: messages[0]!.subject, html: messages[0]!.html, text: messages[0]!.text, ...(options.replyTo ? { replyTo: options.replyTo } : {}), key: options.idempotencyKey });
      return ok;
    };
    return { calls, deps: { send, configured: true, now: NOW } };
  };
  const mail = { subject: "Hola", body: "Mañana <b>no</b> hay clase" };

  it("come from professor@ with the teacher's name, one per student, escaped", async () => {
    const { client, classId } = await setup();
    const { calls, deps } = post();
    expect(await emailStudents(TEA, { classIds: [classId], ...mail }, deps, client)).toEqual({ ok: true, value: { sent: 2, skipped: 0 } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.from).toBe('"tea (Mots)" <professor@mesmots.app>');
    expect(calls[0]!.to.sort()).toEqual([ANA, BEN]);
    expect(calls[0]!.replyTo).toBeUndefined();
    expect(calls[0]!.html).toContain("&lt;b&gt;no&lt;/b&gt;");
    // Neither the teacher's address nor another student's is in the text.
    expect(calls[0]!.html + calls[0]!.text).not.toMatch(/(tea|ana|ben)@x\.com/);
    expect(await mailDesk(TEA, client, NOW)).toMatchObject({ on: true, left: 68, recent: [{ audience: "A1", subject: "Hola", sent: 2 }] });
    expect((await mailDesk(OTHER, client, NOW)).recent).toEqual([]);
  });

  it("carry the teacher's own address only when they choose to get replies", async () => {
    const { client, classId } = await setup();
    const { calls, deps } = post();
    await emailStudents(TEA, { classIds: [classId], ...mail, replies: true }, deps, client);
    expect(calls[0]!.replyTo).toBe(TEA);
  });

  it("reach only the teacher's own students, and not who turned them off", async () => {
    const s = await setup();
    await s.make(OTHER, "B2", [OUT]);
    const { calls, deps } = post();
    const to = (students: string[]) => emailStudents(TEA, { students: students.map(userKey), ...mail }, deps, s.client);
    expect(await to([OUT])).toMatchObject({ ok: false, status: 404 });
    expect(await emailStudents(OTHER, { classIds: [s.classId], ...mail }, deps, s.client)).toMatchObject({ ok: false });
    expect(await emailStudents(ANA, { students: [userKey(BEN)], ...mail }, deps, s.client)).toMatchObject({ ok: false, status: 403 });
    await s.client.execute({ sql: "UPDATE users SET class_emails = 0 WHERE email = ?", args: [BEN] });
    expect(await to([BEN])).toMatchObject({ ok: false, status: 400 });
    expect(calls).toHaveLength(0);
    expect(await emailStudents(TEA, { classIds: [s.classId], ...mail }, deps, s.client)).toMatchObject({ value: { sent: 1, skipped: 1 } });
    expect(calls[0]!.to).toEqual([ANA]);
  });

  it("stop at the daily cap and give back what was not sent", async () => {
    vi.stubEnv("TEACHER_MAILS_PER_DAY", "3");
    const { client, classId } = await setup();
    const bad = post(false);
    expect(await emailStudents(TEA, { classIds: [classId], ...mail }, bad.deps, client)).toMatchObject({ ok: false, status: 502 });
    expect((await mailDesk(TEA, client, NOW)).left).toBe(3);
    const { calls, deps } = post();
    expect((await emailStudents(TEA, { classIds: [classId], ...mail }, deps, client)).ok).toBe(true);
    expect(await emailStudents(TEA, { classIds: [classId], ...mail }, deps, client)).toMatchObject({ ok: false, status: 429 });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.key).toBe(bad.calls[0]!.key); // the retry is the same email for the provider
  });

  it("need a subject and a text", async () => {
    const { client, classId } = await setup();
    const { deps } = post();
    expect(await emailStudents(TEA, { classIds: [classId], subject: " ", body: "x" }, deps, client)).toMatchObject({ ok: false, status: 400 });
    expect(await emailStudents(TEA, { classIds: [classId], subject: "x", body: "x".repeat(3001) }, deps, client)).toMatchObject({ ok: false, status: 400 });
  });

  it("keep a hostile name out of the headers and go out as separate emails", async () => {
    expect(senderAs('Eve"\r\nBcc: a@b.c <x>', "professor")).toBe('"Eve Bcc a b.c x (Mots)" <professor@mesmots.app>');
    const fetchImpl = vi.fn(async () => new Response("{}"));
    const message = (to: string) => ({ to, subject: "s", text: "t", html: "h" });
    expect(await sendMailBatch("f", [message(ANA), message(BEN)], { idempotencyKey: "k" }, fetchImpl as unknown as typeof fetch)).toBe(true);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails/batch");
    expect((JSON.parse(String(init.body)) as { to: string[] }[]).map((m) => m.to)).toEqual([[ANA], [BEN]]);
    expect(await sendMailBatch("f", [], { idempotencyKey: "k" }, fetchImpl as unknown as typeof fetch)).toBe(false);
  });

  it("remind who has not started, once a day, in the app and by email", async () => {
    const s = await setup();
    await s.access.assignDeck(TEA, s.deckId, [s.classId], "2026-12-22");
    await s.client.execute({ sql: "INSERT INTO card_progress VALUES (?, ?, 'fwd', '{}', ?, ?)", args: [ANA, s.cards[0]!.id, NOW.toISOString(), NOW.toISOString()] });
    const { calls, deps } = post();
    const input = { classId: s.classId, kind: "deck", refId: s.deckId, email: true };
    expect(await remindStudents(OTHER, input, deps, s.client)).toMatchObject({ ok: false });
    expect(await remindStudents(TEA, input, post(false).deps, s.client)).toMatchObject({ ok: false, status: 502 });
    expect(await classTasks(BEN, s.client, NOW)).toEqual([]);
    expect(await remindStudents(TEA, input, deps, s.client)).toEqual({ ok: true, value: { reminded: 1, emailed: 1, pushed: 0 } });
    expect(calls[0]!.to).toEqual([BEN]);
    expect(await remindStudents(TEA, input, deps, s.client)).toMatchObject({ ok: false, status: 400 });

    expect(await classTasks(ANA, s.client, NOW)).toEqual([]);
    expect(await classTasks(BEN, s.client, NOW)).toMatchObject([{ kind: "deck", id: s.deckId, classId: s.classId, dueAt: "2026-12-22", reminder: "tea" }]);
    await dismissReminder(BEN, s.classId, s.deckId, s.client);
    expect(await classTasks(BEN, s.client, NOW)).toEqual([]);
  });
});

describe("what a student has to do", () => {
  it("lists open tests and a live game, and only their own", async () => {
    const s = await setup();
    const tests = new ClassTestRepo(s.client);
    const made = await tests.create(TEA, { classIds: [s.classId], deckId: s.deckId, count: 5, kind: "write", dueAt: "2026-12-21" }, "UTC", NOW);
    await new LiveGameRepo(s.client).create(TEA, { classId: s.classId, deckId: s.deckId, count: 5, seconds: 10 }, NOW.getTime());
    expect((await classTasks(ANA, s.client, NOW)).map((t) => t.kind)).toEqual(["live", "test"]);
    expect(await classTasks(OUT, s.client, NOW)).toEqual([]);
    expect(await classTasks(TEA, s.client, NOW)).toEqual([]);
    if (!made.ok) throw new Error(made.error);
    await tests.start(ANA, made.value.ids[0]!, NOW);
    await tests.submit(ANA, made.value.ids[0]!, [], NOW);
    expect((await classTasks(ANA, s.client, NOW)).map((t) => t.kind)).toEqual(["live"]);
    expect(await classTasks(BEN, s.client, new Date("2026-12-25T00:00:00Z"))).toEqual([]);
  });
});

describe("teacher tools", () => {
  it("make a French-first deck of the missed words and assign it", async () => {
    const s = await setup();
    const ids = s.cards.slice(0, 2).map((c) => c.id);
    const made = await assignMissedWords(TEA, { cardIds: ids, name: "Repaso", classIds: [s.classId], dueAt: "2026-12-30" }, s.client);
    if (!made.ok) throw new Error(made.error);
    expect(made.value.words).toBe(2);
    const deck = (await s.decks.getDeck(ANA, made.value.deckIds[0]!))!; // shared with the class
    expect(deck).toMatchObject({ name: "Repaso", mode: "fres" });
    expect((await s.decks.listCards(ANA, deck.id)).map((c) => c.text).sort()).toEqual(["chat", "chien"]);
    // Another teacher can neither use these cards nor this class.
    const theirs = await s.make(OTHER, "B2", [OUT]);
    expect(await assignMissedWords(OTHER, { cardIds: ids, name: "x", classIds: [theirs] }, s.client)).toMatchObject({ ok: false, status: 404 });
    expect((await assignMissedWords(OTHER, { cardIds: ids, name: "x", classIds: [s.classId] }, s.client)).ok).toBe(false);
  });

  it("copy a class with its decks but no students or dates", async () => {
    const s = await setup();
    await s.access.assignDeck(TEA, s.deckId, [s.classId], "2026-12-30");
    const made = await reuseClass(TEA, { id: s.classId, name: "A1 2027" }, s.client);
    if (!made.ok) throw new Error(made.error);
    expect(made.value.decks).toBe(1);
    const members = await s.client.execute({ sql: "SELECT user_id FROM group_members WHERE group_id = ?", args: [made.value.id] });
    expect(members.rows.map((r) => r.user_id)).toEqual([TEA]);
    expect((await s.client.execute({ sql: "SELECT due_at FROM deck_shares WHERE group_id = ?", args: [made.value.id] })).rows[0]!.due_at).toBe("");
    expect((await reuseClass(OTHER, { id: s.classId, name: "x" }, s.client)).ok).toBe(false);
  });

  it("write a file Excel reads and no cell can run", async () => {
    expect(csvCell("=HYPERLINK(1)", ",")).toBe("'=HYPERLINK(1)");
    expect(csvCell('a;"b"', ";")).toBe('"a;""b"""');
    expect(csvCell(7.5, ";")).toBe("7,5");
    const s = await setup();
    const tests = new ClassTestRepo(s.client);
    const made = await tests.create(TEA, { classIds: [s.classId], deckId: s.deckId, title: "Tema", count: 5, kind: "write" }, "UTC", NOW);
    if (!made.ok) throw new Error(made.error);
    await tests.start(ANA, made.value.ids[0]!, NOW);
    await tests.submit(ANA, made.value.ids[0]!, [], NOW);
    const labels = { student: "Alumno", nickname: "Apodo", lastActive: "Última", reviews7: "R", accuracy7: "A", deck: "Mazo {name}", test: "Examen {name}", average: "Media" };
    const file = await gradesCsv(TEA, s.classId, labels, ";", s.client, NOW);
    if (!file.ok) throw new Error(file.error);
    const lines = file.value.csv.split("\r\n");
    expect(lines[0]).toBe("\ufeffAlumno;Apodo;Última;R;A;Examen Tema;Media");
    expect(lines.find((l) => l.startsWith("ana"))).toMatch(/;0;0$/);
    expect(lines.find((l) => l.startsWith("ben"))).toMatch(/;;$/);
    expect((await gradesCsv(OTHER, s.classId, labels, ";", s.client, NOW)).ok).toBe(false);
  });

  it("report one student, from class work only", async () => {
    const s = await setup();
    await s.access.assignDeck(TEA, s.deckId, [s.classId]);
    await s.review(ANA, s.cards[0]!.id, false);
    await s.review(ANA, s.cards[0]!.id, true, 10);
    const { id: own } = await s.decks.createDeck(ANA, { name: "Mío", mode: "esfr", articleMode: "none" });
    await s.decks.addCards(ANA, own, [{ text: "secreto", answer: "secret" }]);
    await s.review(ANA, (await s.decks.listCards(ANA, own))[0]!.id, false, 1, own);
    const report = await studentReport(TEA, userKey(ANA), s.client, NOW);
    if (!report.ok) throw new Error(report.error);
    expect(report.value).toMatchObject({ answers: 2, correct: 1, minutes: 2 }); // a minute per answer at most
    expect(report.value.weeks).toHaveLength(8);
    expect(report.value.weeks.slice(-2).map((w) => w.answers)).toEqual([1, 1]);
    expect(report.value.weakWords).toMatchObject([{ fr: "chien", other: "perro", misses: 1, answers: 2 }]);
    expect(report.value.decks.map((d) => d.name)).toEqual(["Básico"]);
    expect(await studentReport(OTHER, userKey(ANA), s.client, NOW)).toMatchObject({ ok: false, status: 404 });
    expect(await studentReport(TEA, userKey(OUT), s.client, NOW)).toMatchObject({ ok: false, status: 404 });
  });
});

it("tests and games open as sessions", () => {
  for (const path of ["/app/test/x", "/app/live", "/app/live/x", "/app/teach/live/x"]) expect(isSession(path), path).toBe(true);
  for (const path of ["/app/teach/test/x", "/app/teach/student/x", "/app/print/x"]) expect(isSession(path), path).toBe(false);
});
