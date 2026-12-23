/**
 * What a student has to do for their classes, shown on top of the home page, the classes and the class
 * itself: a live game going on now, tests to take and the teacher's reminders.
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { LiveGameRepo } from "./live-game";
import { fullNameOf } from "./real-name";

export type ClassTask =
  | { kind: "live"; id: string; title: string; className: string }
  | { kind: "test"; id: string; classId: string; title: string; className: string; dueAt: string; reminder: string }
  | { kind: "deck"; id: string; classId: string; title: string; className: string; dueAt: string; reminder: string };

export async function classTasks(userId: string, client: Client = getDb(), now = new Date()): Promise<ClassTask[]> {
  await ensureSchema(client);
  const [live, tests, decks] = await Promise.all([
    new LiveGameRepo(client).openFor(userId, now.getTime()),
    client.execute({
      sql: `SELECT t.id, t.title, t.due_at, g.id AS class_id, g.name, u.first_name, u.last_name, u.display_name, n.student_id
            FROM group_members m
            JOIN groups g ON g.id = m.group_id AND g.kind = 'class' AND g.archived_at = ''
            JOIN class_tests t ON t.group_id = g.id AND (t.closes_at = '' OR t.closes_at > ?)
            LEFT JOIN class_test_results r ON r.test_id = t.id AND r.user_id = m.user_id
            LEFT JOIN class_reminders n ON n.student_id = m.user_id AND n.group_id = g.id AND n.kind = 'test' AND n.ref_id = t.id
            LEFT JOIN users u ON u.email = n.teacher_id
            WHERE m.user_id = ? AND m.role = 'member' AND COALESCE(r.finished_at, '') = ''
            ORDER BY t.due_at = '', t.due_at, t.created_at LIMIT 10`,
      args: [now.toISOString(), userId],
    }),
    client.execute({
      // A reminder has done its job once the student has met a word of the deck.
      sql: `SELECT d.id, d.name AS title, s.due_at, g.id AS class_id, g.name, u.first_name, u.last_name, u.display_name
            FROM class_reminders n
            JOIN group_members m ON m.group_id = n.group_id AND m.user_id = n.student_id AND m.role = 'member'
            JOIN groups g ON g.id = n.group_id AND g.archived_at = ''
            JOIN deck_shares s ON s.group_id = n.group_id AND s.deck_id = n.ref_id
            JOIN decks d ON d.id = n.ref_id
            LEFT JOIN users u ON u.email = n.teacher_id
            WHERE n.student_id = ? AND n.kind = 'deck' AND n.seen_at = ''
              AND NOT EXISTS (SELECT 1 FROM card_progress p JOIN cards c ON c.id = p.card_id WHERE p.user_id = n.student_id AND c.deck_id = d.id)
            ORDER BY s.due_at = '', s.due_at, n.created_at DESC LIMIT 5`,
      args: [userId],
    }),
  ]);
  const nameOf = (row: Record<string, unknown>) => fullNameOf(row.first_name, row.last_name) || String(row.display_name ?? "");
  const item = (row: Record<string, unknown>) => ({
    id: String(row.id),
    classId: String(row.class_id),
    title: String(row.title),
    className: String(row.name),
    dueAt: String(row.due_at),
  });
  return [
    ...(live ? [{ kind: "live" as const, ...live }] : []),
    ...tests.rows.map((row) => ({ kind: "test" as const, ...item(row), reminder: row.student_id == null ? "" : nameOf(row) })),
    ...decks.rows.map((row) => ({ kind: "deck" as const, ...item(row), reminder: nameOf(row) })),
  ];
}

export async function dismissReminder(userId: string, classId: string, deckId: string, client: Client = getDb()): Promise<void> {
  await ensureSchema(client);
  await client.execute({
    sql: "UPDATE class_reminders SET seen_at = ? WHERE student_id = ? AND group_id = ? AND kind = 'deck' AND ref_id = ?",
    args: [new Date().toISOString(), userId, classId, deckId],
  });
}
