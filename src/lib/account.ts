/**
 * Your own account: download everything Mots keeps about you, or delete it all.
 *
 * Deleting asks for the current password again (guesses share the sign-in limit). What other people
 * still use is not taken from them: a group passes to its next person, and a deck somebody else studies
 * (or added words to), or a class has, passes to the owner of the group it is shared with. Everything else goes.
 */

import type { Client, InStatement, Row } from "@libsql/client";
import { blockMessage } from "./auth-flows";
import { RUNS_CLASS_SQL } from "./class-decks";
import { ensureSchema } from "./db";
import { GroupRepo } from "./groups";
import { verifyPassword } from "./password";
import { reserveLoginAttempt } from "./rate-limit";
import type { AuthStore } from "./store";

export interface DeleteAccountInput {
  email: string;
  current: string;
  /** The superuser's account comes from the server's settings, so it cannot be deleted here. */
  superuser: boolean;
}

export type DeleteAccountOutcome = { ok: true } | { ok: false; status: number; error: string };

export async function deleteAccount(client: Client, store: AuthStore, input: DeleteAccountInput): Promise<DeleteAccountOutcome> {
  const { email } = input;
  await ensureSchema(client);
  if (input.superuser) return { ok: false, status: 403, error: "The main administrator's account cannot be deleted." };

  // Reserved before the slow check, as at sign-in, so parallel guesses cannot get past the limit.
  const wait = await reserveLoginAttempt(store, email);
  if (wait !== null) return { ok: false, status: 429, error: blockMessage(wait) };
  const user = await store.getUser(email);
  if (!user || !(await verifyPassword(input.current, user.passwordHash))) {
    return { ok: false, status: 400, error: "The current password is not correct." };
  }

  // The groups they own, each with the person who would take it over: a moderator first, then the longest there.
  const owned = (
    await client.execute({
      sql: `SELECT g.id, g.name, g.kind,
                   (SELECT m.user_id FROM group_members m WHERE m.group_id = g.id AND m.user_id != ?
                    ORDER BY m.role = 'moderator' DESC, m.joined_at, m.user_id LIMIT 1) AS heir
            FROM groups g WHERE g.owner_id = ? ORDER BY g.name`,
      args: [email, email],
    })
  ).rows.map((row) => ({ id: String(row.id), name: String(row.name), kind: String(row.kind), heir: row.heir == null ? null : String(row.heir) }));

  // A class is never handed to a student by accident: its teacher decides first.
  const classes = owned.filter((group) => group.kind === "class" && group.heir !== null);
  if (classes.length > 0) {
    return { ok: false, status: 409, error: `Hand over or delete your classes first: ${classes.map((c) => c.name).join(", ")}.` };
  }

  // Groups with nobody else in them go, with their invitations.
  const groups = new GroupRepo(client);
  for (const group of owned) if (group.heir === null) await groups.deleteGroup(email, group.id);

  const heirs = new Map(owned.filter((group) => group.heir !== null).map((group) => [group.id, group.heir!]));
  const inUse = (
    await client.execute({
      sql: `SELECT d.id, s.group_id, g.owner_id
            FROM decks d JOIN deck_shares s ON s.deck_id = d.id JOIN groups g ON g.id = s.group_id
            WHERE d.user_id = ?
              AND (EXISTS (SELECT 1 FROM user_decks u WHERE u.deck_id = d.id AND u.user_id != d.user_id AND u.stopped_at = '')
                   OR EXISTS (SELECT 1 FROM cards c WHERE c.deck_id = d.id AND c.user_id != d.user_id)
                   OR (g.kind = 'class' AND ${RUNS_CLASS_SQL}))
            ORDER BY s.shared_at, s.group_id`,
      args: [email],
    })
  ).rows;
  const newOwner = new Map<string, string>();
  for (const row of inUse) {
    const owner = heirs.get(String(row.group_id)) ?? String(row.owner_id);
    if (!newOwner.has(String(row.id)) && owner !== email) newOwner.set(String(row.id), owner);
  }

  await client.batch(
    [...handOver(email, heirs, newOwner), ...eraseDecks(email), ...erasePerson(email)],
    "write",
  );
  return { ok: true };
}

function handOver(email: string, heirs: Map<string, string>, newOwner: Map<string, string>): InStatement[] {
  const now = new Date().toISOString();
  const statements: InStatement[] = [];
  for (const [groupId, heir] of heirs) {
    statements.push(
      { sql: "UPDATE group_members SET role = 'owner' WHERE group_id = ? AND user_id = ?", args: [groupId, heir] },
      { sql: "UPDATE groups SET owner_id = ? WHERE id = ? AND owner_id = ?", args: [heir, groupId, email] },
    );
  }
  for (const [deckId, owner] of newOwner) {
    statements.push(
      {
        // Somebody who was not studying it gets it archived: their classmates keep it, and no new words appear in their own reviews.
        sql: `UPDATE decks SET user_id = ?, pinned_at = NULL, updated_at = ?,
                archived_at = CASE WHEN EXISTS (SELECT 1 FROM user_decks u WHERE u.deck_id = decks.id AND u.user_id = ? AND u.stopped_at = '') THEN NULL ELSE ? END
              WHERE id = ? AND user_id = ?`,
        args: [owner, now, owner, now, deckId, email],
      },
      // An owner's limits live on the deck itself.
      { sql: "DELETE FROM user_decks WHERE deck_id = ? AND user_id = ?", args: [deckId, owner] },
    );
  }
  return statements;
}

/** The decks still theirs after the handover, with everybody's leftovers on them. */
function eraseDecks(email: string): InStatement[] {
  const decks = "SELECT id FROM decks WHERE user_id = ?";
  const cards = `SELECT id FROM cards WHERE deck_id IN (${decks})`;
  return [
    `DELETE FROM card_progress WHERE card_id IN (${cards})`,
    `DELETE FROM user_card_extras WHERE card_id IN (${cards})`,
    `DELETE FROM group_activity WHERE ref_id IN (${decks})`,
    `DELETE FROM user_decks WHERE deck_id IN (${decks})`,
    `DELETE FROM deck_shares WHERE deck_id IN (${decks})`,
    `DELETE FROM cards WHERE deck_id IN (${decks})`,
    "DELETE FROM decks WHERE user_id = ?",
  ].map((sql) => ({ sql, args: [email] }));
}

/** Everything else that carries their email. Only the admins' own activity log keeps it, as a record. */
function erasePerson(email: string): InStatement[] {
  const one = (sql: string): InStatement => ({ sql, args: [email] });
  return [
    // What stays with a deck or a group now names whoever looks after it. The old progress columns of a card
    // are emptied too: a cold start copies them to the card's user (see DATA_MIGRATION in db.ts).
    one("UPDATE cards SET user_id = COALESCE((SELECT d.user_id FROM decks d WHERE d.id = cards.deck_id), ''), fsrs = '', due = '' WHERE user_id = ?"),
    one("UPDATE deck_shares SET shared_by = COALESCE((SELECT d.user_id FROM decks d WHERE d.id = deck_shares.deck_id), '') WHERE shared_by = ?"),
    one("UPDATE class_join_codes SET created_by = COALESCE((SELECT g.owner_id FROM groups g WHERE g.id = class_join_codes.class_id), '') WHERE created_by = ?"),
    one("UPDATE group_challenges SET created_by = COALESCE((SELECT g.owner_id FROM groups g WHERE g.id = group_challenges.group_id), '') WHERE created_by = ?"),
    // A pending invitation and its access-list entry must name the same person, or cancelling it would leave the entry behind.
    one(`UPDATE allowed_emails SET added_by = COALESCE((SELECT g.owner_id FROM group_invites i JOIN groups g ON g.id = i.group_id
           WHERE i.email = allowed_emails.email AND i.invited_by = allowed_emails.added_by LIMIT 1), '') WHERE added_by = ?`),
    one("UPDATE group_invites SET invited_by = COALESCE((SELECT g.owner_id FROM groups g WHERE g.id = group_invites.group_id), '') WHERE invited_by = ?"),
    one("UPDATE class_tests SET created_by = COALESCE((SELECT g.owner_id FROM groups g WHERE g.id = class_tests.group_id), '') WHERE created_by = ?"),
    one("UPDATE live_games SET host_id = COALESCE((SELECT g.owner_id FROM groups g WHERE g.id = live_games.group_id), '') WHERE host_id = ?"),
    one("UPDATE signup_links SET created_by = '' WHERE created_by = ?"),
    one("UPDATE app_settings SET updated_by = '' WHERE updated_by = ?"),

    one("DELETE FROM group_messages WHERE user_id = ?"),
    one("DELETE FROM group_announcements WHERE author_id = ?"),
    one("DELETE FROM group_activity WHERE user_id = ?"),
    one("DELETE FROM group_members WHERE user_id = ?"),
    one("DELETE FROM group_invites WHERE email = ?"),
    { sql: "DELETE FROM teacher_students WHERE teacher_id = ? OR student_id = ?", args: [email, email] },

    one("DELETE FROM class_test_results WHERE user_id = ?"),
    one("DELETE FROM live_players WHERE user_id = ?"),
    one("DELETE FROM live_answers WHERE user_id = ?"),
    { sql: "DELETE FROM class_reminders WHERE student_id = ? OR teacher_id = ?", args: [email, email] },
    one("DELETE FROM teacher_emails WHERE teacher_id = ?"),
    one("DELETE FROM push_devices WHERE user_id = ?"),
    one("DELETE FROM push_prefs WHERE user_id = ?"),
    { sql: "DELETE FROM shared_streaks WHERE a_id = ? OR b_id = ?", args: [email, email] },

    one("DELETE FROM review_logs WHERE user_id = ?"),
    one("DELETE FROM card_progress WHERE user_id = ?"),
    one("DELETE FROM user_card_extras WHERE user_id = ?"),
    one("DELETE FROM user_decks WHERE user_id = ?"),
    one("DELETE FROM rounds WHERE user_id = ?"),
    one("DELETE FROM study_sessions WHERE user_id = ?"),
    one("DELETE FROM readings WHERE user_id = ?"),

    one("DELETE FROM sessions WHERE user_id = ?"),
    one("DELETE FROM password_resets WHERE user_id = ?"),
    one("DELETE FROM signup_attempts WHERE email = ?"),
    // Counters are keyed "…:<email>:<window>".
    one("DELETE FROM login_attempts WHERE instr(key, ? || ':') = 1"),
    one("DELETE FROM cache WHERE instr(key, ':' || ? || ':') > 0"),
    // Off the access list too: otherwise whoever typed this address first could open an account with it.
    one("DELETE FROM allowed_emails WHERE email = ?"),
    one("DELETE FROM users WHERE email = ?"),
  ];
}

// ---------------------------------------------------------------------------
// Download
// ---------------------------------------------------------------------------

const PAGE = 1000;

interface Section {
  name: string;
  /** Selects `t.rowid AS _row` first; the placeholders are the email and the last row read. */
  sql: string;
}

/** Lists of the file, read a page at a time. Only the person's own things: no other people's emails, notes or messages. */
const SECTIONS: readonly Section[] = [
  {
    name: "decks",
    sql: `SELECT t.rowid AS _row, t.id, t.name, t.description, t.mode AS direction, t.article_mode, t.new_per_day, t.reviews_per_day, t.created_at
          FROM decks t WHERE t.user_id = ?`,
  },
  {
    name: "cards",
    sql: `SELECT t.rowid AS _row, t.id, t.deck_id, t.text AS front, t.answer, t.source_gender AS front_gender, t.target_gender AS answer_gender,
                 t.ipa, t.example_fr, t.example_es AS example_translation, t.note, t.created_at
          FROM cards t JOIN decks d ON d.id = t.deck_id WHERE d.user_id = ?`,
  },
  {
    name: "progress",
    sql: `SELECT t.rowid AS _row, t.card_id, c.text AS front, c.answer, t.due, t.fsrs AS schedule, t.updated_at
          FROM card_progress t LEFT JOIN cards c ON c.id = t.card_id WHERE t.user_id = ?`,
  },
  {
    name: "mnemonics",
    sql: `SELECT t.rowid AS _row, t.card_id, c.text AS front, c.answer, t.mnemonic, t.updated_at
          FROM user_card_extras t LEFT JOIN cards c ON c.id = t.card_id WHERE t.user_id = ?`,
  },
  {
    name: "answers",
    sql: `SELECT t.rowid AS _row, t.card_id, t.deck_id, t.lang AS language, t.reviewed_at, t.rating, t.game_mode, t.correct, t.xp, t.duration_ms
          FROM review_logs t WHERE t.user_id = ?`,
  },
  {
    name: "rounds",
    sql: `SELECT t.rowid AS _row, t.deck_id, t.game_mode, t.started_at, t.ended_at, t.cards, t.correct, t.xp, t.best_combo, t.new_learned
          FROM rounds t WHERE t.user_id = ?`,
  },
  {
    name: "readings",
    sql: "SELECT t.rowid AS _row, t.lang AS language, t.title, t.body, t.level, t.created_at FROM readings t WHERE t.user_id = ?",
  },
  {
    name: "groups",
    sql: `SELECT t.rowid AS _row, g.name, g.kind, g.lang AS language, t.role, t.joined_at
          FROM group_members t JOIN groups g ON g.id = t.group_id WHERE t.user_id = ?`,
  },
  {
    // With whom, by nickname ("" when an old account has its email there), and since when ("" while there is no answer).
    name: "shared_streaks",
    sql: `SELECT t.rowid AS _row, CASE WHEN instr(o.display_name, '@') > 0 THEN '' ELSE COALESCE(o.display_name, '') END AS with_nickname, t.asked_at, t.since
          FROM users me JOIN shared_streaks t ON me.email IN (t.a_id, t.b_id)
          LEFT JOIN users o ON o.email = CASE WHEN t.a_id = me.email THEN t.b_id ELSE t.a_id END WHERE me.email = ?`,
  },
  {
    name: "messages",
    sql: `SELECT t.rowid AS _row, g.name AS group_name, t.body, t.created_at
          FROM group_messages t LEFT JOIN groups g ON g.id = t.group_id WHERE t.user_id = ? AND t.deleted_at = ''`,
  },
  {
    name: "announcements",
    sql: `SELECT t.rowid AS _row, g.name AS group_name, t.body, t.created_at
          FROM group_announcements t LEFT JOIN groups g ON g.id = t.group_id WHERE t.author_id = ? AND t.deleted_at = ''`,
  },
  {
    name: "class_tests",
    sql: `SELECT t.rowid AS _row, c.title, t.points, t.total, t.started_at, t.finished_at
          FROM class_test_results t JOIN class_tests c ON c.id = t.test_id WHERE t.user_id = ?`,
  },
  {
    name: "emails_to_students",
    sql: `SELECT t.rowid AS _row, t.audience, t.subject, t.body, t.sent, t.created_at
          FROM teacher_emails t WHERE t.teacher_id = ?`,
  },
];

function toJson(row: Row, columns: string[]): string {
  const out: Record<string, unknown> = {};
  for (const column of columns) {
    if (column === "_row") continue;
    const value = row[column];
    out[column] = column === "schedule" || column === "levels" ? parsed(value) : typeof value === "bigint" ? Number(value) : value;
  }
  return JSON.stringify(out);
}

function parsed(value: unknown): unknown {
  try {
    return JSON.parse(String(value));
  } catch {
    return value;
  }
}

/** The file as pieces of one JSON document, so years of answers never sit in memory at once. */
export async function* exportAccount(client: Client, email: string, now: Date = new Date()): AsyncGenerator<string> {
  await ensureSchema(client);
  const profile = await client.execute({
    sql: `SELECT email, first_name, last_name, display_name AS nickname, level, avatar, ui_locale AS language, learning AS languages_learnt, levels, daily_goal, show_stats, sound_effects, class_emails, created_at
          FROM users WHERE email = ?`,
    args: [email],
  });
  yield `{\n"app": "Mots",\n"exported_at": ${JSON.stringify(now.toISOString())},\n"profile": ${profile.rows[0] ? toJson(profile.rows[0], profile.columns) : "null"}`;
  for (const section of SECTIONS) {
    yield `,\n"${section.name}": [`;
    let last = 0;
    let first = true;
    for (;;) {
      const page = await client.execute({ sql: `${section.sql} AND t.rowid > ? ORDER BY t.rowid LIMIT ${PAGE}`, args: [email, last] });
      if (page.rows.length > 0) {
        yield (first ? "\n" : ",\n") + page.rows.map((row) => toJson(row, page.columns)).join(",\n");
        first = false;
        last = Number(page.rows[page.rows.length - 1]!._row);
      }
      if (page.rows.length < PAGE) break;
    }
    yield "]";
  }
  yield "\n}\n";
}
