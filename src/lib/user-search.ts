/**
 * Folded, indexed copies of user names: `nick_key` (case-insensitive nickname uniqueness) and
 * `search_fold` (teacher user search). SQLite lower()/LIKE only fold ASCII, so the folding is done
 * in JS when a profile is saved and the result is stored next to the name. Users created before the
 * columns existed (or registered since) have `search_fold = ''` and are filled in lazily by
 * `backfillUserSearch`, which is one indexed probe when nothing is pending.
 */

import type { Client } from "@libsql/client";
import { foldForSearch } from "./fold";

/** Same normalisation as `normalizeNickname`, lower-cased: two names with the same key collide. */
export function nicknameKeyOf(displayName: string): string {
  return displayName.normalize("NFC").replace(/\s+/gu, " ").trim().toLocaleLowerCase();
}

/** One searchable string per user: email, nickname, first, last and "first last", folded, one per line. */
export function searchFoldOf(email: string, displayName: string, firstName: string, lastName: string): string {
  return [email, displayName, firstName, lastName, `${firstName} ${lastName}`].map((field) => foldForSearch(field)).join("\n");
}

const BATCH = 500;

/** Fill `nick_key` / `search_fold` for users that do not have them yet. */
export async function backfillUserSearch(client: Client): Promise<void> {
  for (;;) {
    const pending = await client.execute({
      sql: "SELECT email, display_name, first_name, last_name FROM users WHERE search_fold = '' LIMIT ?",
      args: [BATCH],
    });
    if (pending.rows.length === 0) return;
    await client.batch(
      pending.rows.map((row) => {
        const email = String(row.email);
        const displayName = String(row.display_name ?? "");
        return {
          sql: "UPDATE users SET nick_key = ?, search_fold = ? WHERE email = ?",
          args: [
            nicknameKeyOf(displayName),
            searchFoldOf(email, displayName, String(row.first_name ?? ""), String(row.last_name ?? "")),
            email,
          ],
        };
      }),
      "write",
    );
    if (pending.rows.length < BATCH) return;
  }
}
