/** User profiles: display name, avatar (small data URL) and CEFR level. */

import type { Client } from "@libsql/client";
import { ensureSchema, getDb } from "./db";

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Level = (typeof LEVELS)[number] | "";

/** Max length of an avatar data URL (~45 KB of image). 128×128 WebP is ~5–15 KB. */
export const MAX_AVATAR_CHARS = 60_000;

const AVATAR_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;

export interface Profile {
  email: string;
  displayName: string;
  avatar: string;
  level: Level;
}

export interface ProfilePatch {
  displayName?: string;
  avatar?: string;
  level?: string;
}

export function isLevel(value: unknown): value is Level {
  return value === "" || (LEVELS as readonly unknown[]).includes(value);
}

/** Accepts "" (remove) or a small base64 WebP/PNG/JPEG data URL. */
export function isValidAvatar(value: string): boolean {
  return value === "" || (value.length <= MAX_AVATAR_CHARS && AVATAR_RE.test(value));
}

/** Name shown to others: the display name, or the part of the email before @. */
export function shownName(displayName: string, email: string): string {
  const name = displayName.trim();
  if (name) return name;
  return email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
}

export class ProfileRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  async get(email: string): Promise<Profile> {
    await this.schema;
    const result = await this.client.execute({
      sql: "SELECT display_name, avatar, level FROM users WHERE email = ?",
      args: [email],
    });
    const row = result.rows[0];
    const level = row?.level;
    return {
      email,
      displayName: String(row?.display_name ?? ""),
      avatar: String(row?.avatar ?? ""),
      level: isLevel(level) ? level : "",
    };
  }

  /** Profiles for several users at once (missing users get empty fields). */
  async getMany(emails: string[]): Promise<Map<string, Profile>> {
    await this.schema;
    const out = new Map<string, Profile>();
    const unique = [...new Set(emails)].slice(0, 200);
    for (const email of unique) out.set(email, { email, displayName: "", avatar: "", level: "" });
    if (unique.length === 0) return out;
    const result = await this.client.execute({
      sql: `SELECT email, display_name, avatar, level FROM users
            WHERE email IN (${unique.map(() => "?").join(", ")})`,
      args: unique,
    });
    for (const row of result.rows) {
      const level = row.level;
      out.set(String(row.email), {
        email: String(row.email),
        displayName: String(row.display_name ?? ""),
        avatar: String(row.avatar ?? ""),
        level: isLevel(level) ? level : "",
      });
    }
    return out;
  }

  /** Returns an error message (English, translated at the edge) or null when saved. */
  async update(email: string, patch: ProfilePatch): Promise<string | null> {
    await this.schema;
    const current = await this.get(email);
    const displayName =
      patch.displayName === undefined ? current.displayName : patch.displayName.trim().slice(0, 40);
    const avatar = patch.avatar === undefined ? current.avatar : patch.avatar;
    const level = patch.level === undefined ? current.level : patch.level;
    if (!isValidAvatar(avatar)) return "The picture must be a small PNG, JPEG or WebP image.";
    if (!isLevel(level)) return "Choose a valid level.";
    await this.client.execute({
      sql: "UPDATE users SET display_name = ?, avatar = ?, level = ? WHERE email = ?",
      args: [displayName, avatar, level, email],
    });
    return null;
  }
}

export interface Settings {
  dailyGoal: number;
  showStats: boolean;
  soundEffects: boolean;
}

export async function getSettings(email: string, client: Client = getDb()): Promise<Settings> {
  await ensureSchema(client);
  const result = await client.execute({
    sql: "SELECT daily_goal, show_stats, sound_effects FROM users WHERE email = ?",
    args: [email],
  });
  const row = result.rows[0];
  return {
    dailyGoal: Number(row?.daily_goal ?? 20) || 20,
    showStats: Number(row?.show_stats ?? 1) !== 0,
    soundEffects: Number(row?.sound_effects ?? 1) !== 0,
  };
}

export async function saveSettings(email: string, settings: Settings, client: Client = getDb()): Promise<void> {
  await ensureSchema(client);
  await client.execute({
    sql: "UPDATE users SET daily_goal = ?, show_stats = ?, sound_effects = ? WHERE email = ?",
    args: [
      Math.max(5, Math.min(200, Math.round(settings.dailyGoal) || 20)),
      settings.showStats ? 1 : 0,
      settings.soundEffects ? 1 : 0,
      email,
    ],
  });
}

let singleton: ProfileRepo | null = null;

export function getProfiles(): ProfileRepo {
  singleton ??= new ProfileRepo();
  return singleton;
}
