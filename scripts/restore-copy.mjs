#!/usr/bin/env node
/**
 * Looks into a nightly copy of the database (made by src/lib/backup.ts), or puts one into a new,
 * empty database. When and how to use it: docs/backups.md.
 *
 *   node scripts/restore-copy.mjs mots-2026-12-25-020312.db.gz
 *       checks the copy and says what is in it
 *   node scripts/restore-copy.mjs mots-2026-12-25-020312.db.gz restored.db
 *       … into a new file on this computer
 *   node scripts/restore-copy.mjs mots-2026-12-25-020312.db.gz libsql://new-database.turso.io
 *       … into a new Turso database. Its token goes in the environment, as TARGET_AUTH_TOKEN.
 *
 * It never writes to a database that already has something in it, and it does not read .env.
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gunzipSync } from "node:zlib";
import { createClient } from "@libsql/client";

/** What goes to the new database in one request. */
const ROWS = 200;
const CHARACTERS = 500_000;

const quoted = (name) => `"${name.replaceAll('"', '""')}"`;

/** Fills an empty database with everything in the copy, and counts it again there. */
async function fill(db, copy, things, counts) {
  const there = await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
  if (there.rows.some(({ name }) => !/^(sqlite_|libsql_|_)/.test(String(name)))) {
    throw new Error("That database already has something in it. Nothing was changed. Use a new, empty one.");
  }
  try {
    await db.batch(things.filter(({ type }) => type === "table").map(({ sql }) => sql), "write");
    for (const table of Object.keys(counts)) {
      const columns = copy.prepare(`PRAGMA table_info(${quoted(table)})`).all().map(({ name }) => String(name));
      const sql = `INSERT INTO ${quoted(table)} (${columns.map(quoted).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`;
      const rows = copy.prepare(`SELECT * FROM ${quoted(table)} ORDER BY rowid`);
      rows.setReadBigInts(true);
      let batch = [];
      let size = 0;
      for (const row of rows.iterate()) {
        const args = columns.map((name) => row[name]);
        batch.push({ sql, args });
        for (const value of args) size += value?.length ?? 8;
        if (batch.length < ROWS && size < CHARACTERS) continue;
        await db.batch(batch, "write");
        batch = [];
        size = 0;
      }
      if (batch.length > 0) await db.batch(batch, "write");
    }
    // Last, so that the rows go in faster.
    const rest = things.filter(({ type }) => type !== "table").map(({ sql }) => sql);
    if (rest.length > 0) await db.batch(rest, "write");
    for (const [table, n] of Object.entries(counts)) {
      const found = Number((await db.execute(`SELECT COUNT(*) AS n FROM ${quoted(table)}`)).rows[0].n);
      if (found !== n) throw new Error(`"${table}" has ${found} rows and should have ${n}.`);
    }
  } catch (error) {
    throw new Error(`It stopped half way: ${error.message}\nDelete the new database, make another empty one and start again.`);
  }
}

async function main(source, target) {
  const folder = mkdtempSync(join(tmpdir(), "mots-restore-"));
  let copy;
  let db;
  try {
    const packed = readFileSync(source);
    const file = join(folder, "copy.db");
    // As it comes from the storage, or already unpacked.
    writeFileSync(file, packed[0] === 0x1f && packed[1] === 0x8b ? gunzipSync(packed) : packed);
    copy = new DatabaseSync(file, { readOnly: true });
    const state = String(Object.values(copy.prepare("PRAGMA integrity_check").get())[0]);
    if (state !== "ok") throw new Error(`This copy is damaged: ${state}`);

    const things = copy.prepare("SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'").all();
    const counts = {};
    for (const { type, name } of things) {
      if (type === "table") counts[name] = Number(copy.prepare(`SELECT COUNT(*) AS n FROM ${quoted(name)}`).get().n);
    }
    for (const [table, n] of Object.entries(counts)) console.log(`${String(n).padStart(9)}  ${table}`);
    console.log("The copy opens and nothing in it is damaged.");
    if (!target) return;

    console.log(`\nFilling ${target} …`);
    db = createClient({
      url: /^(libsql|https?|file):/.test(target) ? target : `file:${resolve(target).replaceAll("\\", "/")}`,
      authToken: process.env.TARGET_AUTH_TOKEN?.trim() || undefined,
    });
    await fill(db, copy, things, counts);
    console.log("Done. Every table has as many rows as the copy.");
  } finally {
    db?.close();
    copy?.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

const [source, target] = process.argv.slice(2);
if (source) {
  await main(source, target).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
} else {
  console.error("Which copy? node scripts/restore-copy.mjs <copy.db.gz> [new-file.db | libsql://new-database]");
  process.exitCode = 1;
}
