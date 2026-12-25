/**
 * Class decks: a deck that the teacher shares with a class is in the practice of all its students, also of those who
 * join later, without anybody having to add it. A student can drop it again (`user_decks.stopped_at`). In an ordinary
 * group each member decides: a row in `user_decks` means "I study it".
 *
 * The rule is in the SQL here and nowhere else. `d` is the deck and `ud` the person's own row for it (a LEFT JOIN).
 */

import type { Client, InStatement } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { type Mode, isMode } from "./lang";

/** SQL: whoever owns deck `d` runs class `g`, as its owner or as a teacher who is a moderator there. */
export const RUNS_CLASS_SQL = `EXISTS (SELECT 1 FROM group_members t LEFT JOIN users tu ON tu.email = t.user_id
    WHERE t.group_id = g.id AND t.user_id = d.user_id AND (t.role = 'owner' OR (t.role = 'moderator' AND tu.teacher = 1)))`;

/** SQL: `d` is a class deck of student `?`. Archived classes no longer count (see `keepStarted`). */
export const CLASS_DECK_SQL = `EXISTS (SELECT 1 FROM deck_shares cs
    JOIN groups g ON g.id = cs.group_id AND g.kind = 'class' AND g.archived_at = ''
    JOIN group_members cm ON cm.group_id = g.id AND cm.role = 'member' AND cm.user_id = ?
    WHERE cs.deck_id = d.id AND ${RUNS_CLASS_SQL})`;

/** SQL: person `?` studies deck `d` of somebody else. Whether they may see it at all is checked apart. */
export const STUDYING_SQL = `CASE WHEN ud.deck_id IS NULL THEN ${CLASS_DECK_SQL} ELSE ud.stopped_at = '' END`;

/** A class is being archived: its students keep practising the decks they had started, and get no new ones from it. */
export function keepStarted(classId: string, now: string): InStatement {
  return {
    sql: `INSERT OR IGNORE INTO user_decks (user_id, deck_id, added_at)
          SELECT m.user_id, d.id, ?
          FROM groups g
          JOIN group_members m ON m.group_id = g.id AND m.role = 'member'
          JOIN deck_shares s ON s.group_id = g.id
          JOIN decks d ON d.id = s.deck_id AND d.user_id != m.user_id
          WHERE g.id = ? AND g.kind = 'class' AND ${RUNS_CLASS_SQL}
            AND EXISTS (SELECT 1 FROM card_progress p JOIN cards c ON c.id = p.card_id WHERE c.deck_id = d.id AND p.user_id = m.user_id)`,
    args: [now, classId],
  };
}

// -- the student's home page ----------------------------------------------------

export interface ClassDeck {
  deckId: string;
  /** The classes it comes from (their names). */
  classes: string[];
  /** The first date by which one of them wants it (YYYY-MM-DD), "" when none does. */
  dueAt: string;
  /** When it was shared last (ISO). */
  sharedAt: string;
}

/** The decks of the active classes somebody is a student in, by deck. Also the ones they dropped. */
export async function classDecksOf(userId: string, client: Client = getDb()): Promise<Map<string, ClassDeck>> {
  await ensureSchema(client);
  const { rows } = await client.execute({
    sql: `SELECT d.id, g.name, s.due_at, s.shared_at
          FROM group_members m
          JOIN groups g ON g.id = m.group_id AND g.kind = 'class' AND g.archived_at = ''
          JOIN deck_shares s ON s.group_id = g.id
          JOIN decks d ON d.id = s.deck_id AND d.user_id != m.user_id
          WHERE m.user_id = ? AND m.role = 'member' AND ${RUNS_CLASS_SQL}
          ORDER BY s.shared_at DESC`,
    args: [userId],
  });
  const out = new Map<string, ClassDeck>();
  for (const row of rows) {
    const [deckId, name, dueAt, sharedAt] = [String(row.id), String(row.name), String(row.due_at), String(row.shared_at)];
    const known = out.get(deckId);
    if (!known) out.set(deckId, { deckId, classes: [name], dueAt, sharedAt });
    else {
      known.classes.push(name);
      if (dueAt && (!known.dueAt || dueAt < known.dueAt)) known.dueAt = dueAt;
    }
  }
  return out;
}

/**
 * The order on the home page: what the teacher reminded of, then the decks with new words (the nearest date first,
 * then the latest shared), then the ones that are up to date. A date that has passed no longer pushes.
 */
export function orderClassDecks<T extends { fresh: number; dueAt: string; sharedAt: string; reminder: string }>(decks: readonly T[], today: string): T[] {
  const place = (deck: T) => (deck.reminder ? 0 : deck.fresh > 0 ? 1 : 2);
  const date = (deck: T) => (deck.dueAt >= today && deck.dueAt ? deck.dueAt : "9999");
  return [...decks].sort((a, b) => place(a) - place(b) || date(a).localeCompare(date(b)) || b.sharedAt.localeCompare(a.sharedAt));
}

// -- adding a word heard in class ---------------------------------------------------

/** A deck a word can go to straight away. */
export interface WordDeck {
  id: string;
  name: string;
  mode: Mode;
  classes: string[];
}

/** A teacher's own decks in their active classes, the latest shared first. */
export async function wordDecksOfTeacher(teacherId: string, client: Client = getDb()): Promise<WordDeck[]> {
  await ensureSchema(client);
  const { rows } = await client.execute({
    sql: `SELECT d.id, d.name, d.mode, g.name AS class_name
          FROM decks d
          JOIN deck_shares s ON s.deck_id = d.id
          JOIN groups g ON g.id = s.group_id AND g.kind = 'class' AND g.archived_at = ''
          WHERE d.user_id = ? AND ${RUNS_CLASS_SQL}
          ORDER BY s.shared_at DESC`,
    args: [teacherId],
  });
  const out = new Map<string, WordDeck>();
  for (const row of rows) {
    const id = String(row.id);
    const known = out.get(id);
    if (known) known.classes.push(String(row.class_name));
    else out.set(id, { id, name: String(row.name), mode: isMode(row.mode) ? row.mode : "esfr", classes: [String(row.class_name)] });
  }
  return [...out.values()];
}
