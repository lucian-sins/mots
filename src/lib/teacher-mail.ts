/**
 * Emails and reminders from a teacher to their own students.
 *
 * Emails go out from professor@<our domain> with the teacher's name, one per person, so nobody sees
 * another address, and only to students of the teacher's active classes who have not turned them off.
 * The provider's daily allowance is shared with the password emails, so these have a cap of their own.
 */

import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";
import { type Locale, fmt, formatDate, getDict } from "../i18n";
import { ClassAccessRepo } from "./class-access";
import { APP_URL } from "./config";
import { ensureSchema, getDb } from "./db";
import type { GroupResult } from "./groups";
import { MAIL_BATCH, type MailMessage, mailConfigured, sendMailBatch, senderAs } from "./mail";
import { MAX_PUSH_TEXT, notifyReminder } from "./notify";
import { fullNameOf } from "./real-name";
import { userKey } from "./user-key";

export const TEACHER_MAILBOX = "professor";
export const MAX_MAIL_SUBJECT = 120;
export const MAX_MAIL_BODY = 3000;
/** The free plan sends 100 emails a day in all: the rest is for people who forgot their password. */
const DEFAULT_PER_DAY = 70;
/** The same nudge again only after this long. */
export const REMIND_AGAIN_MS = 20 * 3_600_000;

const fail = (status: number, error: string) => ({ ok: false as const, status, error });

export function teacherMailsPerDay(): number {
  const set = Number(process.env.TEACHER_MAILS_PER_DAY);
  return Number.isInteger(set) && set > 0 ? set : DEFAULT_PER_DAY;
}

type SendBatch = typeof sendMailBatch;

export interface MailDeps {
  send?: SendBatch;
  configured?: boolean;
  now?: Date;
  notify?: typeof notifyReminder;
}

interface Student {
  email: string;
  classId: string;
  className: string;
  locale: Locale;
  /** Wants class emails and can sign in. */
  reachable: boolean;
}

const quotaKey = (now: Date) => `teachmail:g:${now.toISOString().slice(0, 10)}`;

async function mailsUsed(client: Client, now: Date): Promise<number> {
  return Number((await client.execute({ sql: "SELECT value FROM cache WHERE key = ?", args: [quotaKey(now)] })).rows[0]?.value ?? 0);
}

/** Take `n` emails from today's allowance, all or none, in one statement. */
async function reserve(client: Client, n: number, now: Date): Promise<boolean> {
  const cap = teacherMailsPerDay();
  if (n > cap) return false;
  const result = await client.execute({
    sql: `INSERT INTO cache (key, value, expires_at) VALUES (?, ?, ?)
          ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(cache.value AS INTEGER) + ? AS TEXT)
          WHERE CAST(cache.value AS INTEGER) + ? <= ?`,
    args: [quotaKey(now), String(n), Math.floor(now.getTime() / 1000) + 2 * 86_400, n, n, cap],
  });
  return Number(result.rowsAffected) > 0;
}

const giveBack = (client: Client, n: number, now: Date) =>
  client.execute({ sql: "UPDATE cache SET value = CAST(MAX(0, CAST(value AS INTEGER) - ?) AS TEXT) WHERE key = ?", args: [n, quotaKey(now)] });

/** The students of the teacher's active classes, once each. `classId` narrows it to one class. */
async function studentsOf(client: Client, teacherId: string, classIds: string[] | null): Promise<Student[]> {
  const rows = (
    await client.execute({
      sql: `SELECT s.user_id, g.id, g.name, u.ui_locale, u.class_emails, u.blocked_at
            FROM groups g
            JOIN group_members t ON t.group_id = g.id AND t.user_id = ? AND t.role IN ('owner', 'moderator')
            JOIN group_members s ON s.group_id = g.id AND s.role = 'member'
            JOIN users u ON u.email = s.user_id
            WHERE g.kind = 'class' AND g.archived_at = '' ${classIds ? `AND g.id IN (${classIds.map(() => "?").join(", ")})` : ""}
            ORDER BY g.created_at, g.id, s.user_id`,
      args: [teacherId, ...(classIds ?? [])],
    })
  ).rows;
  const seen = new Map<string, Student>();
  for (const row of rows) {
    const email = String(row.user_id);
    if (seen.has(email)) continue;
    seen.set(email, {
      email,
      classId: String(row.id),
      className: String(row.name),
      locale: row.ui_locale === "en" ? "en" : "es",
      reachable: Number(row.class_emails) !== 0 && row.blocked_at == null,
    });
  }
  return [...seen.values()];
}

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain and small: the teacher's words, who writes and why, one button, how to stop them. */
export function buildClassEmail(
  locale: Locale,
  input: { teacher: string; className: string; subject: string; body: string; replies: boolean; path?: string },
): Omit<MailMessage, "to"> {
  const m = getDict(locale).mail;
  const vars = { teacher: input.teacher, class: input.className };
  const footer = [fmt(m.classFrom, vars), input.replies ? fmt(m.classReply, vars) : m.classNoReply];
  const open = `${APP_URL}${input.path ?? "/app"}`;
  const stop = `${APP_URL}/app/profile#preferences`;
  const paragraphs = input.body.split(/\n{2,}/).map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`);
  return {
    subject: input.subject,
    text: `${input.body}\n\n${m.classOpen}: ${open}\n\n--\n${footer.join("\n")}\n${m.classStop} ${stop}\n`,
    html: `<!doctype html><html lang="${locale}"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#1e1b16">${paragraphs.join("")}<p><a href="${escape(open)}">${escape(m.classOpen)}</a></p><hr style="border:0;border-top:1px solid #e6dfd0"><p style="font-size:13px;color:#5c564c">${footer.map(escape).join("<br>")}<br>${escape(m.classStop)} <a href="${escape(stop)}">${escape(stop)}</a></p></body></html>`,
  };
}

async function teacherName(client: Client, teacherId: string): Promise<string> {
  const row = (await client.execute({ sql: "SELECT first_name, last_name, display_name FROM users WHERE email = ?", args: [teacherId] })).rows[0];
  return fullNameOf(row?.first_name, row?.last_name) || String(row?.display_name ?? "").trim() || "Mots";
}

/** Reserve, send, and give the allowance back when the provider refuses. */
async function deliver(client: Client, teacherId: string, teacher: string, messages: MailMessage[], replyTo: string | undefined, deps: MailDeps, now: Date): Promise<GroupResult> {
  if (!(await reserve(client, messages.length, now))) {
    const left = Math.max(0, teacherMailsPerDay() - (await mailsUsed(client, now)));
    return fail(429, `Only ${left} emails are left for today and this needs ${messages.length}.`);
  }
  const send = deps.send ?? sendMailBatch;
  const from = senderAs(teacher, TEACHER_MAILBOX);
  let failed = 0;
  for (let i = 0; i < messages.length; i += MAIL_BATCH) {
    const part = messages.slice(i, i + MAIL_BATCH);
    // The same email to the same people on the same day is one email, however often the button is pressed.
    const idempotencyKey = createHash("sha256").update(JSON.stringify([teacherId, now.toISOString().slice(0, 10), replyTo ?? "", part])).digest("hex");
    if (!(await send(from, part, { ...(replyTo ? { replyTo } : {}), idempotencyKey }))) failed += part.length;
  }
  if (failed > 0) await giveBack(client, failed, now);
  return failed === messages.length ? fail(502, "The email could not be sent. Try again in a moment.") : { ok: true };
}

export interface MailResult {
  sent: number;
  /** Students who have turned these emails off (or cannot sign in): how many, not who. */
  skipped: number;
}

/** `classIds` for whole classes, or `students` (opaque keys, see user-key.ts) for some people. */
export async function emailStudents(
  teacherId: string,
  input: { classIds?: unknown; students?: unknown; subject: unknown; body: unknown; replies?: unknown },
  deps: MailDeps = {},
  client: Client = getDb(),
): Promise<GroupResult<MailResult>> {
  await ensureSchema(client);
  const now = deps.now ?? new Date();
  const strings = (value: unknown) => (Array.isArray(value) ? [...new Set(value.filter((v): v is string => typeof v === "string" && v !== ""))] : []);
  const isTeacher = (await client.execute({ sql: "SELECT 1 FROM users WHERE email = ? AND teacher = 1", args: [teacherId] })).rows.length > 0;
  if (!isTeacher) return fail(403, "Only teachers can do that.");
  if (!(deps.configured ?? mailConfigured())) return fail(503, "Email is not set up on this server.");
  const subject = typeof input.subject === "string" ? input.subject.replace(/\s+/g, " ").trim() : "";
  const body = typeof input.body === "string" ? input.body.replace(/\r\n?/g, "\n").trim() : "";
  if (!subject || !body) return fail(400, "Write a subject and a message.");
  if (subject.length > MAX_MAIL_SUBJECT) return fail(400, `The subject can have at most ${MAX_MAIL_SUBJECT} characters.`);
  if (body.length > MAX_MAIL_BODY) return fail(400, `The message can have at most ${MAX_MAIL_BODY} characters.`);

  const classIds = strings(input.classIds).slice(0, 20);
  const keys = new Set(strings(input.students));
  if (classIds.length === 0 && keys.size === 0) return fail(400, "Choose who gets the email.");
  const access = new ClassAccessRepo(client);
  const names: string[] = [];
  for (const id of classIds) {
    const auth = await access.teacherClass(teacherId, id, { active: true });
    if (!auth.ok) return auth;
    names.push(auth.value.name);
  }
  const all = classIds.length > 0 ? await studentsOf(client, teacherId, classIds) : (await studentsOf(client, teacherId, null)).filter((s) => keys.has(userKey(s.email)));
  if (all.length === 0) return fail(404, classIds.length > 0 ? "There are no students in that class yet." : "That student is not in any of your classes.");
  const people = all.filter((s) => s.reachable);
  if (people.length === 0) return fail(400, "They have turned class emails off.");

  const teacher = await teacherName(client, teacherId);
  const replies = input.replies === true;
  const messages = people.map((s) => ({ to: s.email, ...buildClassEmail(s.locale, { teacher, className: s.className, subject, body, replies }) }));
  const delivered = await deliver(client, teacherId, teacher, messages, replies ? teacherId : undefined, deps, now);
  if (!delivered.ok) return delivered;
  await client.execute({
    sql: "INSERT INTO teacher_emails (id, teacher_id, audience, subject, body, sent, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    args: [crypto.randomUUID(), teacherId, names.join(", "), subject, body, people.length, now.toISOString()],
  });
  return { ok: true, value: { sent: people.length, skipped: all.length - people.length } };
}

export interface SentEmail {
  /** Class names, or "" for an email to single students. */
  audience: string;
  subject: string;
  sent: number;
  createdAt: string;
}

/** What the writing sheet needs: whether email works here, what is left today and the last ones sent. */
export async function mailDesk(teacherId: string, client: Client = getDb(), now = new Date()): Promise<{ on: boolean; left: number; recent: SentEmail[] }> {
  await ensureSchema(client);
  const [used, recent] = await Promise.all([
    mailsUsed(client, now),
    client.execute({ sql: "SELECT audience, subject, sent, created_at FROM teacher_emails WHERE teacher_id = ? ORDER BY created_at DESC LIMIT 5", args: [teacherId] }),
  ]);
  return {
    on: mailConfigured(),
    left: Math.max(0, teacherMailsPerDay() - used),
    recent: recent.rows.map((row) => ({ audience: String(row.audience), subject: String(row.subject), sent: Number(row.sent), createdAt: String(row.created_at) })),
  };
}

// ---------------------------------------------------------------------------
// Reminders
// ---------------------------------------------------------------------------

export interface RemindResult {
  reminded: number;
  emailed: number;
  /** Got a notification on a phone or computer. */
  pushed: number;
}

/** Nudge everybody in the class who has not started the deck, or not done the test: in the app, and by email when asked. */
export async function remindStudents(
  teacherId: string,
  input: { classId: unknown; kind: unknown; refId: unknown; email?: unknown },
  deps: MailDeps = {},
  client: Client = getDb(),
): Promise<GroupResult<RemindResult>> {
  await ensureSchema(client);
  const now = deps.now ?? new Date();
  const classId = typeof input.classId === "string" ? input.classId : "";
  const refId = typeof input.refId === "string" ? input.refId : "";
  const kind = input.kind === "test" ? "test" : "deck";
  const auth = await new ClassAccessRepo(client).teacherClass(teacherId, classId, { active: true });
  if (!auth.ok) return auth;

  const item = (
    await client.execute(
      kind === "deck"
        ? { sql: "SELECT d.name AS title, s.due_at FROM deck_shares s JOIN decks d ON d.id = s.deck_id WHERE s.group_id = ? AND s.deck_id = ?", args: [classId, refId] }
        : { sql: "SELECT title, due_at, closes_at FROM class_tests WHERE group_id = ? AND id = ?", args: [classId, refId] },
    )
  ).rows[0];
  if (!item) return kind === "deck" ? fail(404, "That deck is not shared with this group.") : fail(404, "Test not found.");
  if (kind === "test" && String(item.closes_at) !== "" && Date.parse(String(item.closes_at)) <= now.getTime()) return fail(400, "This test is closed.");

  const [students, doneRows, before] = await Promise.all([
    studentsOf(client, teacherId, [classId]),
    client.execute(
      kind === "deck"
        ? { sql: "SELECT DISTINCT p.user_id FROM card_progress p JOIN cards c ON c.id = p.card_id WHERE c.deck_id = ?", args: [refId] }
        : { sql: "SELECT user_id FROM class_test_results WHERE test_id = ? AND finished_at != ''", args: [refId] },
    ),
    client.execute({
      sql: "SELECT student_id FROM class_reminders WHERE group_id = ? AND kind = ? AND ref_id = ? AND created_at > ?",
      args: [classId, kind, refId, new Date(now.getTime() - REMIND_AGAIN_MS).toISOString()],
    }),
  ]);
  const done = new Set(doneRows.rows.map((row) => String(row.user_id)));
  const recent = new Set(before.rows.map((row) => String(row.student_id)));
  const pending = students.filter((s) => !done.has(s.email));
  if (pending.length === 0) return fail(400, "Everybody has started already.");
  const people = pending.filter((s) => !recent.has(s.email));
  if (people.length === 0) return fail(400, "You have already reminded them today.");

  // The email first: if it fails, nothing is marked as sent and the button works again.
  let emailed = 0;
  if (input.email === true) {
    if (!(deps.configured ?? mailConfigured())) return fail(503, "Email is not set up on this server.");
    const teacher = await teacherName(client, teacherId);
    const title = String(item.title);
    const dueAt = String(item.due_at ?? "");
    const messages = people
      .filter((s) => s.reachable)
      .map((s) => {
        const m = getDict(s.locale).mail;
        const body = [fmt(kind === "deck" ? m.remindDeck : m.remindTest, { title }), dueAt ? fmt(m.remindDue, { date: formatDate(dueAt, s.locale) }) : ""].filter(Boolean).join(" ");
        const path = kind === "deck" ? `/app/decks/${refId}` : `/app/test/${refId}`;
        return { to: s.email, ...buildClassEmail(s.locale, { teacher, className: auth.value.name, subject: fmt(m.remindSubject, { title }), body, replies: false, path }) };
      });
    if (messages.length > 0) {
      const delivered = await deliver(client, teacherId, teacher, messages, undefined, deps, now);
      if (!delivered.ok) return delivered;
      emailed = messages.length;
    }
  }
  await client.batch(
    people.map((s) => ({
      sql: `INSERT INTO class_reminders (student_id, group_id, kind, ref_id, teacher_id, created_at) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT (student_id, group_id, kind, ref_id) DO UPDATE SET teacher_id = excluded.teacher_id, created_at = excluded.created_at, seen_at = ''`,
      args: [s.email, classId, kind, refId, teacherId, now.toISOString()],
    })),
    "write",
  );
  const about = { kind, id: refId, title: String(item.title), dueAt: String(item.due_at ?? ""), className: auth.value.name } as const;
  const pushed = await (deps.notify ?? notifyReminder)(teacherId, people.map((s) => s.email), about, { client, now });
  return { ok: true, value: { reminded: people.length, emailed, pushed } };
}

/** `mailDesk` with what the page shows around it. */
export async function teacherDesk(teacherId: string) {
  const { on, left, recent } = await mailDesk(teacherId);
  const from = /<([^>]+)>/.exec(senderAs("", TEACHER_MAILBOX))?.[1] ?? "";
  return { on, left, recent, from, mine: teacherId, maxSubject: MAX_MAIL_SUBJECT, maxBody: MAX_MAIL_BODY, maxPush: MAX_PUSH_TEXT };
}
