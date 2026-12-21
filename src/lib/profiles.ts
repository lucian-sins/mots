/** User profiles: display name, avatar (compact JSON, see avatar.ts) and CEFR level. */

import type { Client } from "@libsql/client";
import { avatarFor, isAvatarJson, MAX_AVATAR_CHARS, parseAvatar, serializeAvatar } from "./avatar";
import { ensureSchema, getDb } from "./db";
import { NAME_ERRORS, realNameProblem } from "./real-name";

export { NAME_ERRORS, NAME_MAX, fullNameOf, needsRealName, realNameProblem } from "./real-name";

export const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;
export type Level = (typeof LEVELS)[number] | "";

export { MAX_AVATAR_CHARS };

export interface Profile {
  email: string;
  displayName: string;
  avatar: string;
  level: Level;
  /** Real name of the user themself (for prefilled forms). Empty from getMany: never expose it for others. */
  firstName: string;
  lastName: string;
}

export interface ProfilePatch {
  firstName?: string;
  lastName?: string;
  displayName?: string;
  avatar?: string;
  level?: string;
}

export function isLevel(value: unknown): value is Level {
  return value === "" || (LEVELS as readonly unknown[]).includes(value);
}

/** True for a v1 JSON avatar of at most MAX_AVATAR_CHARS characters. */
export function isValidAvatar(value: string): boolean {
  return isAvatarJson(value);
}

/** Name shown to others: the display name, or the part of the email before @. */
export function shownName(displayName: string, email: string): string {
  const name = displayName.trim();
  if (name) return name;
  return email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
}

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 24;
/** Same rule as `nicknameProblem`, for the HTML `pattern` attribute (u/v flag applied by the browser). */
export const NICKNAME_PATTERN = "[\\p{L}\\p{N} ._\\-]+";
const NICKNAME_CHARS = /^[\p{L}\p{N} ._-]+$/u;

export const NICKNAME_ERRORS = {
  length: `Nickname must be ${NICKNAME_MIN}–${NICKNAME_MAX} characters.`,
  chars: "Nickname can only use letters, numbers, spaces and . _ -",
  taken: "That nickname is already taken.",
} as const;

/** Trim, collapse inner whitespace to one space, NFC. */
export function normalizeNickname(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/gu, " ").trim();
}

export function nicknameProblem(name: string): null | "length" | "chars" {
  const n = normalizeNickname(name);
  const length = [...n].length;
  if (length < NICKNAME_MIN || length > NICKNAME_MAX) return "length";
  if (!NICKNAME_CHARS.test(n)) return "chars";
  return null;
}

const nicknameKey = (name: string) => normalizeNickname(name).toLocaleLowerCase();

/**
 * Case-insensitive uniqueness. Folding is done in JS because SQLite `lower()` only
 * handles ASCII. The app is invite-only (few users), so loading every non-empty
 * name is acceptable.
 */
export async function isNicknameTaken(
  name: string,
  exceptEmail: string,
  client: Client = getDb(),
): Promise<boolean> {
  await ensureSchema(client);
  const key = nicknameKey(name);
  const result = await client.execute("SELECT email, display_name FROM users WHERE display_name != ''");
  return result.rows.some((row) => String(row.email) !== exceptEmail && nicknameKey(String(row.display_name)) === key);
}

/** A valid, free nickname derived from the email's local part (`name`, `name2`, `name3`…). */
export async function nicknameFromEmail(
  email: string,
  isTaken: (candidate: string) => Promise<boolean> | boolean,
): Promise<string> {
  const local = email.includes("@") ? email.slice(0, email.indexOf("@")) : email;
  let base = [...normalizeNickname(local).replace(/[^\p{L}\p{N} ._-]/gu, "")].slice(0, NICKNAME_MAX).join("").trim();
  if (!base) base = "user";
  while ([...base].length < NICKNAME_MIN) base += "1";
  for (let i = 1; i < 10_000; i++) {
    const suffix = i === 1 ? "" : String(i);
    const candidate = [...base].slice(0, NICKNAME_MAX - suffix.length).join("").trim() + suffix;
    if (!(await isTaken(candidate))) return candidate;
  }
  return `${base.slice(0, 12)}${Date.now() % 1_000_000}`;
}

export interface ProfileStepInput {
  /** Real name; when omitted the stored one is used. One must exist (stored or given) to complete the step. */
  firstName?: string;
  lastName?: string;
  nickname: string;
  avatar: string;
  skip: boolean;
}

export class ProfileRepo {
  private readonly schema: Promise<void>;

  constructor(private readonly client: Client = getDb()) {
    this.schema = ensureSchema(client);
  }

  async get(email: string): Promise<Profile> {
    await this.schema;
    const result = await this.client.execute({
      sql: "SELECT display_name, avatar, level, first_name, last_name FROM users WHERE email = ?",
      args: [email],
    });
    const row = result.rows[0];
    const level = row?.level;
    return {
      email,
      displayName: String(row?.display_name ?? ""),
      avatar: String(row?.avatar ?? ""),
      level: isLevel(level) ? level : "",
      firstName: String(row?.first_name ?? ""),
      lastName: String(row?.last_name ?? ""),
    };
  }

  /** Profiles for several users at once (missing users get empty fields). */
  async getMany(emails: string[]): Promise<Map<string, Profile>> {
    await this.schema;
    const out = new Map<string, Profile>();
    const unique = [...new Set(emails)].slice(0, 200);
    for (const email of unique) out.set(email, { email, displayName: "", avatar: "", level: "", firstName: "", lastName: "" });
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
        firstName: "",
        lastName: "",
      });
    }
    return out;
  }

  /** Returns an error message (English, translated at the edge) or null when saved. */
  async update(email: string, patch: ProfilePatch): Promise<string | null> {
    await this.schema;
    const current = await this.get(email);
    let firstName = current.firstName;
    let lastName = current.lastName;
    for (const key of ["firstName", "lastName"] as const) {
      const raw = patch[key];
      if (raw === undefined) continue;
      const checked = realNameProblem(raw);
      if (!checked.ok) return checked.error;
      if (key === "firstName") firstName = checked.name;
      else lastName = checked.name;
    }
    let displayName = current.displayName;
    let nicknameError: string | null = null;
    // Only a changed name is validated; an unchanged legacy name is left alone.
    if (patch.displayName !== undefined && patch.displayName.trim() !== current.displayName.trim()) {
      const wanted = normalizeNickname(patch.displayName);
      const problem = nicknameProblem(wanted);
      if (problem) nicknameError = NICKNAME_ERRORS[problem];
      else if (await isNicknameTaken(wanted, email, this.client)) nicknameError = NICKNAME_ERRORS.taken;
      else displayName = wanted;
    }
    // Anything that is not a valid avatar is repaired field by field (never stored as-is).
    const avatar = patch.avatar === undefined ? current.avatar : serializeAvatar(parseAvatar(patch.avatar));
    const level = patch.level === undefined ? current.level : patch.level;
    if (!isLevel(level)) return "Choose a valid level.";
    await this.client.execute({
      sql: "UPDATE users SET display_name = ?, avatar = ?, level = ?, first_name = ?, last_name = ? WHERE email = ?",
      args: [displayName, avatar, level, firstName, lastName, email],
    });
    return nicknameError;
  }

  /** Whether the user still has to see the "Tu perfil" step. */
  async needsProfileStep(email: string): Promise<boolean> {
    await this.schema;
    const result = await this.client.execute({
      sql: "SELECT profile_done_at FROM users WHERE email = ?",
      args: [email],
    });
    const value = result.rows[0]?.profile_done_at;
    return value == null || String(value) === "";
  }

  /**
   * Finishes the "Tu perfil" step. Returns an error message (nothing saved) or null.
   * Skip keeps the current name when it is valid and free, else derives one from the email.
   */
  async completeProfileStep(email: string, input: ProfileStepInput): Promise<string | null> {
    await this.schema;
    const taken = (name: string) => isNicknameTaken(name, email, this.client);
    const stored = await this.get(email);
    let firstName = stored.firstName;
    let lastName = stored.lastName;
    for (const key of ["firstName", "lastName"] as const) {
      const raw = input[key];
      if (raw === undefined) continue;
      const checked = realNameProblem(raw);
      if (!checked.ok) return checked.error;
      if (key === "firstName") firstName = checked.name;
      else lastName = checked.name;
    }
    if (!firstName || !lastName) return NAME_ERRORS.required;
    let nickname: string;
    if (input.skip) {
      const current = normalizeNickname((await this.get(email)).displayName);
      nickname =
        current && !nicknameProblem(current) && !(await taken(current)) ? current : await nicknameFromEmail(email, taken);
    } else {
      nickname = normalizeNickname(input.nickname);
      const problem = nicknameProblem(nickname);
      if (problem) return NICKNAME_ERRORS[problem];
      if (await taken(nickname)) return NICKNAME_ERRORS.taken;
    }
    await this.client.execute({
      sql: "UPDATE users SET display_name = ?, avatar = ?, profile_done_at = ?, first_name = ?, last_name = ? WHERE email = ?",
      args: [nickname, serializeAvatar(avatarFor(input.avatar, email)), new Date().toISOString(), firstName, lastName, email],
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
