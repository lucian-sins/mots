/**
 * The people of one's classes and groups, as others may see them.
 *
 * Whoever shares a class or a group can open each other's profile, and nobody else can: a person is only ever looked for
 * among those people. It shows the nickname and the drawn avatar, never the email or the real name, and the scores only
 * while their owner shares them (`users.show_stats`, the same switch as for the ranking).
 */

import type { Client } from "@libsql/client";
import { avatarFor, serializeAvatar } from "./avatar";
import { ensureSchema, getDb } from "./db";
import type { LearntLang } from "./lang";
import { ownLevel, parseLearning } from "./learning";
import { isGroupTeacher } from "./roles";
import { userKey } from "./user-key";

export interface Place {
  id: string;
  name: string;
  kind: "class" | "group";
}

export interface Person {
  /** For the server only: never send it to a browser. */
  email: string;
  key: string;
  /** The nickname, "" when there is none. */
  name: string;
  /** A drawn avatar in every case (avatar.ts), so a person has the same face everywhere. */
  face: string;
  /** What they learn, the language on their screen first, and the level they gave themselves in it ("" for none). */
  langs: { lang: LearntLang; level: string }[];
  /** They share their scores. */
  open: boolean;
  /** Where both are, classes first. */
  places: Place[];
  /** They teach one of those classes. */
  teacher: boolean;
}

/** SQL: person `?` shares a class or a group with whoever `who` (a column) names. */
export const shareGroupSql = (who: string) =>
  `EXISTS (SELECT 1 FROM group_members gm JOIN group_members go ON go.group_id = gm.group_id WHERE gm.user_id = ? AND go.user_id = ${who})`;

/** A nickname that can be shown: an old account may still carry its email as its name. */
export const nicknameOf = (displayName: unknown): string => {
  const name = String(displayName ?? "").trim();
  return name.includes("@") ? "" : name;
};
export const faceOf = (avatar: unknown, email: string): string => serializeAvatar(avatarFor(String(avatar ?? ""), email));

/** Everybody `me` shares a class or a group with, `me` too; only one of them when `only` names them. */
async function peopleAround(me: string, client: Client, only = ""): Promise<Person[]> {
  const { rows } = await client.execute({
    sql: `SELECT u.email, u.display_name, u.avatar, u.level, u.levels, u.learning, u.show_stats, u.teacher, o.role, g.id, g.name, g.kind
          FROM group_members m
          JOIN groups g ON g.id = m.group_id
          JOIN group_members o ON o.group_id = m.group_id
          JOIN users u ON u.email = o.user_id
          WHERE m.user_id = ? ${only ? "AND o.user_id = ?" : ""}
          ORDER BY g.kind != 'class', g.archived_at != '', g.created_at DESC, g.id`,
    args: only ? [me, only] : [me],
  });
  const people = new Map<string, Person>();
  for (const row of rows) {
    const email = String(row.email);
    const person = people.get(email) ?? {
      email,
      key: userKey(email),
      name: nicknameOf(row.display_name),
      face: faceOf(row.avatar, email),
      langs: parseLearning(row.learning).map((lang) => ({ lang, level: ownLevel(row, lang) })),
      open: Number(row.show_stats ?? 1) !== 0,
      places: [],
      teacher: false,
    };
    const kind = row.kind === "class" ? "class" : "group";
    const role = row.role === "owner" || row.role === "moderator" ? row.role : "member";
    person.places.push({ id: String(row.id), name: String(row.name), kind });
    if (kind === "class" && isGroupTeacher(Number(row.teacher ?? 0) === 1, role)) person.teacher = true;
    people.set(email, person);
  }
  return [...people.values()];
}

/** The others, by name. */
export async function listPeople(me: string, client: Client = getDb()): Promise<Person[]> {
  await ensureSchema(client);
  const others = (await peopleAround(me, client)).filter((person) => person.email !== me);
  return others.sort((a, b) => a.name.localeCompare(b.name, "es") || a.key.localeCompare(b.key));
}

/** The person behind a key, when `me` may see them (oneself too, with a class or a group). */
export async function findPerson(me: string, key: string, client: Client = getDb()): Promise<Person | null> {
  await ensureSchema(client);
  const { rows } = await client.execute({
    sql: `SELECT DISTINCT o.user_id FROM group_members m JOIN group_members o ON o.group_id = m.group_id WHERE m.user_id = ?`,
    args: [me],
  });
  const email = rows.map((row) => String(row.user_id)).find((candidate) => userKey(candidate) === key);
  return email ? ((await peopleAround(me, client, email))[0] ?? null) : null;
}

// -- what others can see, told once ------------------------------------------------

/** Somebody can see `me`, and `me` has not been told what they see. */
export async function toTell(me: string, client: Client = getDb()): Promise<{ open: boolean } | null> {
  await ensureSchema(client);
  const { rows } = await client.execute({
    sql: `SELECT show_stats FROM users WHERE email = ? AND people_told_at = ''
            AND EXISTS (SELECT 1 FROM group_members m JOIN group_members o ON o.group_id = m.group_id AND o.user_id != m.user_id WHERE m.user_id = users.email)`,
    args: [me],
  });
  return rows[0] ? { open: Number(rows[0].show_stats ?? 1) !== 0 } : null;
}

export async function told(me: string, client: Client = getDb(), now = new Date()): Promise<void> {
  await ensureSchema(client);
  await client.execute({ sql: "UPDATE users SET people_told_at = ? WHERE email = ? AND people_told_at = ''", args: [now.toISOString(), me] });
}
