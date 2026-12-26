/**
 * The languages somebody learns here, and which one is on screen.
 *
 * Decks, words, points, the level and their own CEFR level belong to one language; the streak, the daily goal and the
 * medals belong to the person. `users.learning` holds the languages, the one on screen first ("en,fr"). '' is what every
 * account starts with: French, until they or a class of theirs say otherwise.
 */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";
import { type LearntLang, isLearntLang } from "./lang";

export function parseLearning(stored: unknown): LearntLang[] {
  const list = [...new Set(String(stored ?? "").split(",").filter(isLearntLang))];
  return list.length > 0 ? list : ["fr"];
}

/** The language on screen of whoever is signed in. */
export const activeLang = (user?: { learning?: LearntLang[] } | null): LearntLang => user?.learning?.[0] ?? "fr";

function withLang(list: LearntLang[], lang: LearntLang, onScreen: boolean): LearntLang[] {
  if (onScreen) return [lang, ...list.filter((one) => one !== lang)];
  return list.includes(lang) ? list : [...list, lang];
}

export async function getLearning(email: string, client: Client = getDb()): Promise<LearntLang[]> {
  await ensureSchema(client);
  return parseLearning((await client.execute({ sql: "SELECT learning FROM users WHERE email = ?", args: [email] })).rows[0]?.learning);
}

/** They chose a language: it is the one on screen from now on. The others stay, with everything in them. */
export async function showLanguage(email: string, lang: LearntLang, client: Client = getDb()): Promise<LearntLang[]> {
  const list = withLang(await getLearning(email, client), lang, true);
  await client.execute({ sql: "UPDATE users SET learning = ? WHERE email = ?", args: [list.join(","), email] });
  return list;
}

/** Nobody has said yet what they learn: neither they nor a class of theirs. */
export async function undecided(email: string, client: Client = getDb()): Promise<boolean> {
  await ensureSchema(client);
  const row = (await client.execute({ sql: "SELECT learning FROM users WHERE email = ?", args: [email] })).rows[0];
  return String(row?.learning ?? "") === "";
}

/** The answer to "what do you want to learn?" of a new account: only that language, unless a class has decided already. */
export async function startWith(email: string, lang: LearntLang, client: Client = getDb()): Promise<void> {
  await ensureSchema(client);
  await client.execute({ sql: "UPDATE users SET learning = ? WHERE email = ? AND learning = ''", args: [lang, email] });
}

/**
 * People who got into a class or a group learn its language too. `onScreen`: they came in themselves, so it is the one
 * they see next; whoever was added by somebody else finds everything as it was, and the new language in the menu.
 * An account that has not started yet learns only that one.
 */
export async function learnWithGroup(groupId: string, emails: string[], onScreen: boolean, client: Client = getDb()): Promise<void> {
  if (emails.length === 0) return;
  await ensureSchema(client);
  const [group, people] = await client.batch(
    [
      { sql: "SELECT lang FROM groups WHERE id = ?", args: [groupId] },
      { sql: `SELECT email, learning, profile_done_at FROM users WHERE email IN (${emails.map(() => "?").join(", ")})`, args: emails },
    ],
    "read",
  );
  const lang = group!.rows[0]?.lang;
  if (!isLearntLang(lang)) return;
  const changes = people!.rows.flatMap((row) => {
    const stored = String(row.learning ?? "");
    const untouched = stored === "" && !row.profile_done_at;
    const next = (untouched ? [lang] : withLang(parseLearning(stored), lang, onScreen)).join(",");
    // Somebody who only learns French and joins a French class: nothing to write down.
    const same = next === stored || (!untouched && next === parseLearning(stored).join(","));
    return same ? [] : [{ sql: "UPDATE users SET learning = ? WHERE email = ?", args: [next, String(row.email)] }];
  });
  if (changes.length > 0) await client.batch(changes, "write");
}

/** The level somebody gave themselves in a language, read from their row ("" when they gave none). */
export function ownLevel(row: Record<string, unknown> | undefined, lang: LearntLang): string {
  if (lang === "fr") return String(row?.level ?? "");
  try {
    const levels = JSON.parse(String(row?.levels ?? "{}")) as Record<string, unknown> | null;
    return typeof levels?.[lang] === "string" ? levels[lang] : "";
  } catch {
    return "";
  }
}

/**
 * SQL: the level somebody gave themselves in a language. `lang` is a column or a quoted constant of ours, never typed
 * text. French has been in `users.level` from the start; the others are in `users.levels` ({"en":"B1"}).
 */
export const levelSql = (lang: string, user = "u"): string =>
  `CASE WHEN ${lang} = 'fr' THEN COALESCE(${user}.level, '') ELSE COALESCE(json_extract(${user}.levels, '$.' || ${lang}), '') END`;
