/**
 * A copy of the whole database every night, kept at another company than the database itself.
 *
 * - The copy is an ordinary SQLite file (gzipped). scripts/restore-copy.mjs puts one into a new
 *   database; docs/backups.md says how to go back to it.
 * - It only counts once it has been fetched back from the storage, opened, and found to hold every row.
 * - The storage deletes each file by itself after KEEP_DAYS. Nothing in the app can delete or replace one.
 * - Three failed tries in a night, or far less data than the night before: the owner gets an email (problems.ts).
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import type { Client, ResultSet, Value } from "@libsql/client";
import { bumpCounter } from "./cache";
import { ensureSchema, getDb } from "./db";
import { reportProblem, type ProblemDeps } from "./problems";

export const KEEP_DAYS = 30;
/** UTC: the small hours in Spain, winter and summer. */
const NIGHT_HOUR = 2;
const MAX_TRIES = 3;
/** A try that has not ended after this long is dead (a function lives five minutes at most). */
const TRY_MS = 30 * 60_000;
/** No good copy for this long: something is wrong with the nightly job itself. */
const LATE_MS = 50 * 3_600_000;
const STORE_TIMEOUT_MS = 60_000;
const PAGE = 500;

/** Rows the app fills again by itself. The tables are in the copy, empty. */
const NOT_COPIED = new Set(["cache", "audio_cache", "login_attempts"]);

/** Fewer than two thirds of the night before, and at least this many rows gone, is worth an email. */
const LOSS: Readonly<Record<string, number>> = { users: 3, groups: 3, decks: 10, cards: 50, card_progress: 50, review_logs: 100 };

export type Counts = Record<string, number>;

export interface CopyStore {
  /** Keeps a new file for `days` days and says where it is. */
  put(name: string, bytes: Uint8Array, days: number): Promise<string>;
  get(file: string): Promise<Uint8Array>;
}

/** The private Blob store connected to the project in Vercel, or null when there is none. */
export function copyStore(env: Record<string, string | undefined> = process.env): CopyStore | null {
  if (!env.BLOB_STORE_ID?.trim() && !env.BLOB_READ_WRITE_TOKEN?.trim()) return null;
  return {
    async put(name, bytes, days) {
      const { put } = await import("@vercel/blob");
      const { url } = await put(name, Buffer.from(bytes), {
        access: "private",
        contentType: "application/gzip",
        ttlDays: days,
        abortSignal: AbortSignal.timeout(STORE_TIMEOUT_MS),
      });
      return url;
    },
    async get(file) {
      const { get } = await import("@vercel/blob");
      const found = await get(file, { access: "private", useCache: false, abortSignal: AbortSignal.timeout(STORE_TIMEOUT_MS) });
      if (found?.statusCode !== 200) throw new Error("The copy is not in the storage.");
      return new Uint8Array(await new Response(found.stream).arrayBuffer());
    },
  };
}

// ---------------------------------------------------------------------------
// Making a copy, and opening one
// ---------------------------------------------------------------------------

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;
const plain = (value: Value | undefined) => (value instanceof ArrayBuffer ? new Uint8Array(value) : (value ?? null));

/** Every table with its rows, then the indexes. New tables are copied without anybody having to think of it. */
async function writeCopy(client: Client, file: string): Promise<Counts> {
  const { DatabaseSync } = await import("node:sqlite");
  const things = (await client.execute("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL")).rows
    .map((row) => ({ type: String(row.type), name: String(row.name), sql: String(row.sql) }))
    // SQLite's and Turso's own tables.
    .filter(({ name }) => !/^(sqlite_|libsql_|_)/.test(name));
  const tables = things.filter(({ type }) => type === "table");
  const counts: Counts = {};
  const copy = new DatabaseSync(file);
  try {
    copy.exec("PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; BEGIN");
    for (const { sql } of tables) copy.exec(sql);
    for (const { name } of tables) {
      counts[name] = 0;
      if (NOT_COPIED.has(name)) continue;
      let after = Number.MIN_SAFE_INTEGER;
      for (let page = PAGE; ; ) {
        let found: ResultSet;
        try {
          found = await client.execute({ sql: `SELECT rowid AS "copy rowid", * FROM ${quoted(name)} WHERE rowid > ? ORDER BY rowid LIMIT ?`, args: [after, page] });
        } catch (error) {
          // Too much for one answer, or a hiccup: again, with fewer rows.
          if (page === 1) throw error;
          page = Math.ceil(page / 8);
          continue;
        }
        const columns = found.columns.slice(1);
        const insert = copy.prepare(`INSERT INTO ${quoted(name)} (${columns.map(quoted).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`);
        for (const row of found.rows) {
          insert.run(...columns.map((_, i) => plain(row[i + 1])));
          after = Number(row[0]);
        }
        counts[name] += found.rows.length;
        if (found.rows.length < page) break;
        page = Math.min(PAGE, page * 8);
      }
    }
    for (const { type, sql } of things) if (type !== "table") copy.exec(sql);
    copy.exec("COMMIT");
  } finally {
    copy.close();
  }
  return counts;
}

/** Opens a copy and counts what is in it. Throws when it is damaged. */
export async function openCopy(packed: Uint8Array, folder: string): Promise<Counts> {
  const { DatabaseSync } = await import("node:sqlite");
  const file = join(folder, "opened.db");
  await writeFile(file, gunzipSync(packed));
  const copy = new DatabaseSync(file, { readOnly: true });
  try {
    const state = String(Object.values(copy.prepare("PRAGMA integrity_check").get() ?? {})[0]);
    if (state !== "ok") throw new Error(`The copy is damaged: ${state}`);
    const tables = copy.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all();
    return Object.fromEntries(tables.map(({ name }) => [String(name), Number(copy.prepare(`SELECT COUNT(*) AS n FROM ${quoted(String(name))}`).get()?.n)]));
  } finally {
    copy.close();
  }
}

async function makeCopy(client: Client, store: CopyStore, now: Date): Promise<{ file: string; bytes: number; counts: Counts }> {
  const folder = await mkdtemp(join(tmpdir(), "mots-copy-"));
  try {
    const path = join(folder, "copy.db");
    const counts = await writeCopy(client, path);
    const packed = gzipSync(await readFile(path), { level: 9 });
    await rm(path);
    const stamp = now.toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "");
    const file = await store.put(`copies/mots-${stamp}.db.gz`, packed, KEEP_DAYS);
    // What is opened is what the storage gives back, not what was sent to it.
    const inside = await openCopy(await store.get(file), folder);
    const wrong = Object.keys(counts).filter((table) => inside[table] !== counts[table]);
    if (wrong.length > 0) throw new Error(`The copy is not complete: ${wrong.join(", ")}`);
    return { file, bytes: packed.length, counts };
  } finally {
    await rm(folder, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// The nightly job, a copy by hand, and how things stand
// ---------------------------------------------------------------------------

export interface BackupDeps extends ProblemDeps {
  client?: Client;
  now?: Date;
  /** null = no storage. */
  store?: CopyStore | null;
}

const parseCounts = (value: unknown): Counts => {
  try {
    return JSON.parse(String(value)) as Counts;
  } catch {
    return {};
  }
};

/** The tables that lost a worrying part of their rows since the copy before, as "cards 3900 → 1200". */
export function losses(before: Counts, now: Counts): string[] {
  return Object.entries(LOSS)
    .filter(([table, gone]) => (before[table] ?? 0) - (now[table] ?? 0) >= gone && (now[table] ?? 0) * 3 < before[table]! * 2)
    .map(([table]) => `${table} ${before[table]} → ${now[table] ?? 0}`);
}

/** Makes the copy of row `id` and writes down how it went. Returns what went wrong, "" when it is a good one. */
async function runCopy(id: string, client: Client, store: CopyStore, now: Date, deps: BackupDeps): Promise<string> {
  try {
    const { file, bytes, counts } = await makeCopy(client, store, now);
    const [before] = (await client.execute("SELECT counts FROM backups WHERE ok = 1 ORDER BY finished_at DESC LIMIT 1")).rows;
    await client.execute({
      sql: "UPDATE backups SET ok = 1, finished_at = ?, file = ?, bytes = ?, counts = ?, error = '' WHERE id = ?",
      args: [(deps.now ?? new Date()).toISOString(), file, bytes, JSON.stringify(counts), id],
    });
    const lost = before ? losses(parseCounts(before.counts), counts) : [];
    if (lost.length > 0) await reportProblem({ source: "copy", place: "less", error: lost.join(", ") }, { ...deps, client });
    return "";
  } catch (error) {
    const said = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.error("backup: failed", said);
    await client.execute({ sql: "UPDATE backups SET error = ? WHERE id = ?", args: [said.slice(0, 500), id] });
    return said;
  }
}

/**
 * Called every hour (/cron/daily). One good copy a night: from 02:00 UTC, again an hour later when it
 * fails, and after three failed tries the owner hears about it. Calling it more often is harmless.
 */
export async function nightlyCopy(deps: BackupDeps = {}): Promise<"off" | "early" | "done" | "copied" | "failed"> {
  const store = deps.store === undefined ? copyStore() : deps.store;
  const now = deps.now ?? new Date();
  if (!store) return "off";
  if (now.getUTCHours() < NIGHT_HOUR) return "early";
  const client = deps.client ?? getDb();
  await ensureSchema(client);
  const night = now.toISOString().slice(0, 10);
  const [mine] = (
    await client.execute({
      sql: `INSERT INTO backups (id, started_at) VALUES (?, ?)
            ON CONFLICT (id) DO UPDATE SET started_at = excluded.started_at, tries = backups.tries + 1
              WHERE backups.ok = 0 AND backups.tries <= ? AND backups.started_at < ?
            RETURNING tries, error`,
      args: [night, now.toISOString(), MAX_TRIES, new Date(now.getTime() - TRY_MS).toISOString()],
    })
  ).rows;
  if (!mine) return "done";
  if (Number(mine.tries) > MAX_TRIES) {
    await reportProblem({ source: "copy", place: "failed", error: String(mine.error) || "It did not finish." }, { ...deps, client });
    return "failed";
  }
  return (await runCopy(night, client, store, now, deps)) ? "failed" : "copied";
}

export type CopyNow = { ok: true } | { ok: false; status: number; error: string };

/** "Make a copy now" in the admin panel. */
export async function copyNow(deps: BackupDeps = {}): Promise<CopyNow> {
  const store = deps.store === undefined ? copyStore() : deps.store;
  if (!store) return { ok: false, status: 503, error: "There is no storage for the copies." };
  const client = deps.client ?? getDb();
  if ((await bumpCounter("backup:by-hand", 60, client)) > 1) return { ok: false, status: 429, error: "Too many requests. Wait a moment." };
  const now = deps.now ?? new Date();
  await client.execute({ sql: "INSERT INTO backups (id, started_at) VALUES (?, ?)", args: [now.toISOString(), now.toISOString()] });
  const wrong = await runCopy(now.toISOString(), client, store, now, deps);
  if (!wrong) return { ok: true };
  // The panel says why under "Problems".
  await reportProblem({ source: "copy", place: "failed", error: wrong }, { ...deps, client });
  return { ok: false, status: 503, error: "The copy could not be made." };
}

export interface CopyStatus {
  /** A storage is connected. */
  on: boolean;
  /** The last good copy. */
  last: { at: string; bytes: number; counts: Counts } | null;
  /** Good copies not yet deleted by the storage. */
  kept: number;
  /** There were good copies, and there has been none for two nights. */
  late: boolean;
}

export async function copyStatus(deps: Pick<BackupDeps, "client" | "now" | "store"> = {}): Promise<CopyStatus> {
  const client = deps.client ?? getDb();
  const now = (deps.now ?? new Date()).getTime();
  await ensureSchema(client);
  const [last, kept] = await client.batch(
    [
      "SELECT finished_at, bytes, counts FROM backups WHERE ok = 1 ORDER BY finished_at DESC LIMIT 1",
      { sql: "SELECT COUNT(*) AS n FROM backups WHERE ok = 1 AND finished_at > ?", args: [new Date(now - KEEP_DAYS * 86_400_000).toISOString()] },
    ],
    "read",
  );
  const row = last?.rows[0];
  return {
    on: (deps.store === undefined ? copyStore() : deps.store) !== null,
    last: row ? { at: String(row.finished_at), bytes: Number(row.bytes), counts: parseCounts(row.counts) } : null,
    kept: Number(kept?.rows[0]?.n ?? 0),
    late: row ? now - Date.parse(String(row.finished_at)) > LATE_MS : false,
  };
}
