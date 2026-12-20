/**
 * Runtime settings managed from the admin panel (`app_settings` table), read through one
 * cached helper with defaults, plus the monthly counter of characters sent to the neural voice.
 * Server only. A read failure falls back to the defaults (the pre-admin behaviour).
 */

import type { Client } from "@libsql/client";
import { DEFAULT_TTS_MONTHLY_CHARS, MAX_ANNOUNCEMENT_CHARS, MAX_TTS_MONTHLY_CHARS } from "./app-settings-limits";
import { ensureSchema, getDb } from "./db";

export { DEFAULT_TTS_MONTHLY_CHARS, MAX_ANNOUNCEMENT_CHARS, MAX_TTS_MONTHLY_CHARS };

export interface AppSettings {
  /** true = people on the access list may create an account; false = closed to new sign-ups. */
  signupsOpen: boolean;
  /** Banner shown at the top of the app; empty = none. */
  announcement: string;
  /** Server neural voice on/off (the browser voice is the fallback). */
  ttsEnabled: boolean;
  /** Characters of newly synthesised clips allowed per calendar month (Azure F0 free tier = 500k). */
  ttsMonthlyChars: number;
}

export const SETTING_DEFAULTS: AppSettings = {
  signupsOpen: true,
  announcement: "",
  ttsEnabled: true,
  ttsMonthlyChars: DEFAULT_TTS_MONTHLY_CHARS,
};

/** Storage key of each setting. */
export const SETTING_KEYS = {
  signupsOpen: "signups_open",
  announcement: "announcement",
  ttsEnabled: "tts_enabled",
  ttsMonthlyChars: "tts_monthly_chars",
} as const;

/** Raw `key -> value` rows to typed settings; anything missing or malformed gets its default. */
export function parseSettings(raw: Record<string, string>): AppSettings {
  const flag = (key: string, fallback: boolean) =>
    raw[key] === "1" ? true : raw[key] === "0" ? false : fallback;
  const cap = Number(raw[SETTING_KEYS.ttsMonthlyChars]);
  return {
    signupsOpen: flag(SETTING_KEYS.signupsOpen, SETTING_DEFAULTS.signupsOpen),
    announcement: (raw[SETTING_KEYS.announcement] ?? "").slice(0, MAX_ANNOUNCEMENT_CHARS),
    ttsEnabled: flag(SETTING_KEYS.ttsEnabled, SETTING_DEFAULTS.ttsEnabled),
    ttsMonthlyChars:
      Number.isInteger(cap) && cap >= 0 && cap <= MAX_TTS_MONTHLY_CHARS ? cap : SETTING_DEFAULTS.ttsMonthlyChars,
  };
}

/**
 * Validate a partial update from the API. Unknown keys are ignored; a wrong type or a value out
 * of range rejects the whole update. Returns the rows to store (`key -> value`).
 */
export function validateSettingsPatch(data: Record<string, unknown>): Record<string, string> | null {
  const patch: Record<string, string> = {};
  if ("signupsOpen" in data) {
    if (typeof data.signupsOpen !== "boolean") return null;
    patch[SETTING_KEYS.signupsOpen] = data.signupsOpen ? "1" : "0";
  }
  if ("ttsEnabled" in data) {
    if (typeof data.ttsEnabled !== "boolean") return null;
    patch[SETTING_KEYS.ttsEnabled] = data.ttsEnabled ? "1" : "0";
  }
  if ("announcement" in data) {
    if (typeof data.announcement !== "string") return null;
    const text = data.announcement.replace(/\s+/g, " ").trim();
    if (text.length > MAX_ANNOUNCEMENT_CHARS) return null;
    patch[SETTING_KEYS.announcement] = text;
  }
  if ("ttsMonthlyChars" in data) {
    const n = data.ttsMonthlyChars;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MAX_TTS_MONTHLY_CHARS) return null;
    patch[SETTING_KEYS.ttsMonthlyChars] = String(n);
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

// ---------------------------------------------------------------------------
// Cached read
// ---------------------------------------------------------------------------

/** Another server instance may take this long to notice a change. */
export const SETTINGS_TTL_MS = 30_000;
const cache = new WeakMap<Client, { at: number; value: AppSettings }>();

export async function getAppSettings(client: Client = getDb(), nowMs: number = Date.now()): Promise<AppSettings> {
  const hit = cache.get(client);
  if (hit && nowMs - hit.at < SETTINGS_TTL_MS) return hit.value;
  try {
    await ensureSchema(client);
    const result = await client.execute(
      "SELECT key, value FROM app_settings WHERE key IN ('signups_open','announcement','tts_enabled','tts_monthly_chars')",
    );
    const raw: Record<string, string> = {};
    for (const row of result.rows) raw[String(row.key)] = String(row.value);
    const value = parseSettings(raw);
    cache.set(client, { at: nowMs, value });
    return value;
  } catch (error) {
    console.error("settings read failed", error instanceof Error ? error.name : "unknown");
    return SETTING_DEFAULTS;
  }
}

/** Store a validated patch (see `validateSettingsPatch`) and drop the cache. */
export async function saveSettings(client: Client, patch: Record<string, string>, by: string): Promise<void> {
  await ensureSchema(client);
  const now = new Date().toISOString();
  for (const [key, value] of Object.entries(patch)) {
    await client.execute({
      sql: `INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at,
              updated_by = excluded.updated_by`,
      args: [key, value, now, by],
    });
  }
  cache.delete(client);
}

// ---------------------------------------------------------------------------
// Neural-voice usage: characters of newly synthesised clips per calendar month (UTC)
// ---------------------------------------------------------------------------

export function usageKey(nowMs: number): string {
  return `tts_chars:${new Date(nowMs).toISOString().slice(0, 7)}`;
}

export async function getTtsUsage(client: Client, nowMs: number = Date.now()): Promise<number> {
  await ensureSchema(client);
  const result = await client.execute({ sql: "SELECT value FROM app_settings WHERE key = ?", args: [usageKey(nowMs)] });
  const used = Number(result.rows[0]?.value ?? 0);
  return Number.isFinite(used) && used > 0 ? used : 0;
}

export async function addTtsUsage(client: Client, chars: number, nowMs: number = Date.now()): Promise<void> {
  await ensureSchema(client);
  await client.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES (?, ?, ?, 'system')
          ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + ? AS TEXT),
            updated_at = excluded.updated_at`,
    args: [usageKey(nowMs), String(chars), new Date(nowMs).toISOString(), chars],
  });
}
