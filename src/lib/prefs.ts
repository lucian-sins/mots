/** Per-user preferences stored on the users row (UI language). */

import type { Client } from "@libsql/client";
import { type Locale, isLocale } from "../i18n";
import { ensureSchema, getDb } from "./db";

export async function getUserLocale(email: string, client: Client = getDb()): Promise<Locale | null> {
  await ensureSchema(client);
  const result = await client.execute({
    sql: "SELECT ui_locale FROM users WHERE email = ?",
    args: [email],
  });
  const value = result.rows[0]?.ui_locale;
  return isLocale(value) ? value : null;
}

export async function setUserLocale(
  email: string,
  locale: Locale,
  client: Client = getDb(),
): Promise<void> {
  await ensureSchema(client);
  await client.execute({
    sql: "UPDATE users SET ui_locale = ? WHERE email = ?",
    args: [locale, email],
  });
}
