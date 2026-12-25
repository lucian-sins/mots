import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { gunzipSync, gzipSync } from "node:zlib";
import { createClient, type Client, type InStatement } from "@libsql/client";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { runStatus } from "../src/lib/admin-status";
import { copyNow, copyStatus, copyStore, type CopyStore, losses, nightlyCopy } from "../src/lib/backup";
import { ensureSchema, SCHEMA_STATEMENTS } from "../src/lib/db";
import { openProblems } from "../src/lib/problems";

const blob = vi.hoisted(() => ({ put: vi.fn(), get: vi.fn() }));
vi.mock("@vercel/blob", () => blob);

const folder = mkdtempSync(join(tmpdir(), "mots-test-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const HOUR = 3_600_000;
/** 04:10 in Madrid. */
const NIGHT = new Date("2026-12-25T03:10:00.000Z");
const later = (hours: number) => new Date(NIGHT.getTime() + hours * HOUR);

/** A storage in memory. */
function shelf() {
  const files = new Map<string, Uint8Array>();
  const store: CopyStore = {
    put: async (name, bytes) => {
      files.set(name, bytes);
      return name;
    },
    get: async (file) => files.get(file)!,
  };
  return { files, store, last: () => [...files.values()].at(-1)! };
}

async function database(): Promise<Client> {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  return client;
}

const addCards = (client: Client, n: number, from = 0) =>
  client.batch(
    Array.from({ length: n }, (_, i): InStatement => ({
      sql: "INSERT INTO cards (id, deck_id, user_id, text, answer, created_at, updated_at) VALUES (?, 'd1', 'ana@x.com', ?, 'l''été', 't', 't')",
      args: [`c${from + i}`, `verano ${from + i}`],
    })),
    "write",
  );

const tablesOf = async (client: Client) =>
  (await client.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")).rows.map((row) => String(row.name));
const rowsOf = async (client: Client, table: string) =>
  (await client.execute(`SELECT * FROM "${table.replaceAll(`"`, `""`)}" ORDER BY rowid`)).rows.map((row) => Array.from({ length: row.length }, (_, i) => (row[i] instanceof ArrayBuffer ? Buffer.from(row[i]).toString("hex") : row[i])));

/** The command of docs/backups.md, as somebody would type it. */
async function restore(...args: string[]): Promise<{ ok: boolean; said: string }> {
  try {
    const { stdout } = await promisify(execFile)(process.execPath, ["scripts/restore-copy.mjs", ...args]);
    return { ok: true, said: stdout };
  } catch (error) {
    return { ok: false, said: (error as { stderr: string }).stderr };
  }
}

describe("a copy and the way back", () => {
  it("everything comes back: every table, every kind of value, the indexes", async () => {
    const client = await database();
    await addCards(client, 1203);
    await client.batch(
      [
        "INSERT INTO cache (key, value, expires_at) VALUES ('k', 'v', 9999999999)",
        // A table that did not exist when this was written.
        `CREATE TABLE "odd ""one" (a, b REAL, c BLOB, d TEXT, "e f" INTEGER)`,
        `INSERT INTO "odd ""one" VALUES (NULL, 2.5, x'00ff10', '¿Qué? — 🦊', 1766600000000), ('x', 3, NULL, '', -7)`,
        `CREATE INDEX odd_index ON "odd ""one" (d)`,
      ],
      "write",
    );
    const { store, files, last } = shelf();
    expect(await nightlyCopy({ client, store, now: NIGHT, owner: "" })).toBe("copied");
    expect([...files.keys()]).toEqual(["copies/mots-2026-12-25-031000.db.gz"]);

    const packed = join(folder, "copy.db.gz");
    const target = join(folder, "restored.db");
    writeFileSync(packed, last());
    const looked = await restore(packed);
    expect(looked.said).toMatch(/^ +1203 {2}cards$/m);
    const filled = await restore(packed, target);
    expect(filled.said).toContain("Every table has as many rows as the copy.");

    const back = createClient({ url: `file:${target}` });
    expect(await tablesOf(back)).toEqual(await tablesOf(client));
    // The copy cannot hold the note that it went well: that is written afterwards.
    for (const table of (await tablesOf(client)).filter((name) => name !== "backups" && name !== "cache")) {
      expect(await rowsOf(back, table), table).toEqual(await rowsOf(client, table));
    }
    expect(await rowsOf(back, "cache")).toEqual([]);
    const indexes = "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name";
    expect((await back.execute(indexes)).rows).toEqual((await client.execute(indexes)).rows);
    // The app starts on it as on any database.
    await ensureSchema(back);
    back.close();

    const again = await restore(packed, target);
    expect(again).toMatchObject({ ok: false, said: expect.stringContaining("already has something in it") });
  });

  it("asks for fewer rows when an answer is too big, and still gets them all", async () => {
    const client = await database();
    await addCards(client, 700);
    const execute = client.execute.bind(client);
    const asked: number[] = [];
    client.execute = (async (statement: InStatement) => {
      if (typeof statement === "object" && statement.sql.includes('FROM "cards" WHERE rowid')) {
        const limit = Number((statement.args as unknown[])[1]);
        asked.push(limit);
        if (limit > 100) throw new Error("Response is too large");
      }
      return execute(statement);
    }) as Client["execute"];
    const { store, last } = shelf();
    expect(await nightlyCopy({ client, store, now: NIGHT, owner: "" })).toBe("copied");
    expect(asked.slice(0, 2)).toEqual([500, 63]);
    writeFileSync(join(folder, "big.db"), gunzipSync(last()));
    // Unpacked it is an ordinary database.
    const big = createClient({ url: `file:${join(folder, "big.db")}` });
    expect((await rowsOf(big, "cards")).length).toBe(700);
    big.close();
  });

  it("says no to a damaged file, and writes nowhere", async () => {
    const client = await database();
    const { store, last } = shelf();
    await nightlyCopy({ client, store, now: NIGHT, owner: "" });
    const bytes = gunzipSync(last());
    bytes.fill(7, 4096, 12_288);
    writeFileSync(join(folder, "damaged.db.gz"), gzipSync(bytes));
    const answer = await restore(join(folder, "damaged.db.gz"), join(folder, "never.db"));
    expect(answer.ok).toBe(false);
    expect((await restore(join(folder, "nothing-here.gz"))).ok).toBe(false);
    expect((await restore()).said).toContain("Which copy?");
  });

  it("the schema has nothing the copy would miss", () => {
    // Pages are read by rowid, and tables are filled in any order.
    for (const sql of SCHEMA_STATEMENTS) expect(sql).not.toMatch(/WITHOUT ROWID|CREATE (?:TRIGGER|VIEW|VIRTUAL)|REFERENCES/i);
  });
});

describe("the nightly job", () => {
  let client: Client;
  const send = vi.fn(async (_message: { to: string; subject: string; text: string }) => true);
  const run = (store: CopyStore | null, now: Date) => nightlyCopy({ client, store, now, send, owner: "owner@x.com" });
  beforeEach(async () => {
    client = await database();
    send.mockClear();
  });

  it("makes one copy a night, not before two, and none without a storage", async () => {
    const { store, files } = shelf();
    expect(await run(null, NIGHT)).toBe("off");
    expect(await run(store, new Date("2026-12-25T01:59:00.000Z"))).toBe("early");
    expect(await run(store, NIGHT)).toBe("copied");
    expect(await run(store, later(1))).toBe("done");
    expect(await run(store, later(19))).toBe("done");
    expect(await run(store, later(24))).toBe("copied");
    expect(files.size).toBe(2);
    expect(send).not.toHaveBeenCalled();
  });

  it("two calls at once make one copy", async () => {
    const { store, files } = shelf();
    expect((await Promise.all([run(store, NIGHT), run(store, NIGHT)])).sort()).toEqual(["copied", "done"]);
    expect(files.size).toBe(1);
  });

  it("tries three times, then says so once", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const store: CopyStore = { put: async () => Promise.reject(new Error("The store is full")), get: async () => new Uint8Array() };
    expect(await run(store, NIGHT)).toBe("failed");
    // Ten minutes later the first try could still be at work.
    expect(await run(store, later(1 / 6))).toBe("done");
    expect(await run(store, later(1))).toBe("failed");
    expect(await run(store, later(2))).toBe("failed");
    expect(send).not.toHaveBeenCalled();
    expect(await run(store, later(3))).toBe("failed");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].text).toContain("The store is full");
    expect(await run(store, later(4))).toBe("done");
    expect(send).toHaveBeenCalledTimes(1);
    // The next night starts again from the first try.
    expect(await run(shelf().store, later(24))).toBe("copied");
    quiet.mockRestore();
  });

  it("a copy that comes back damaged or with something missing does not count", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await addCards(client, 5);
    const real = shelf();
    expect(await run({ ...real.store, get: async (file) => (await real.store.get(file)).slice(0, 900) }, NIGHT)).toBe("failed");
    const other = shelf();
    const small = await database();
    await nightlyCopy({ client: small, store: other.store, now: NIGHT, owner: "" });
    expect(await run({ ...real.store, get: async () => other.last() }, later(1))).toBe("failed");
    expect((await client.execute("SELECT ok, tries, error FROM backups")).rows[0]).toMatchObject({ ok: 0, tries: 2, error: expect.stringContaining("not complete: cards") });
    expect((await copyStatus({ client, now: later(1), store: real.store })).last).toBeNull();
    quiet.mockRestore();
  });

  it("warns when far less is there than the night before, and keeps the copy", async () => {
    const { store } = shelf();
    await addCards(client, 200);
    await run(store, NIGHT);
    await client.execute("DELETE FROM cards WHERE rowid > 90");
    expect(await run(store, later(24))).toBe("copied");
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].text).toContain("cards 200 → 90");
    expect(await run(store, later(48))).toBe("copied");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("does not worry about a few rows", () => {
    expect(losses({ cards: 200, users: 5, decks: 40 }, { cards: 140, users: 4, decks: 41 })).toEqual([]);
    expect(losses({ cards: 40 }, { cards: 0 })).toEqual([]);
    expect(losses({ users: 6 }, { users: 3 })).toEqual(["users 6 → 3"]);
    expect(losses({ cards: 60 }, {})).toEqual(["cards 60 → 0"]);
    expect(losses({}, { cards: 10 })).toEqual([]);
  });
});

describe("the Status tab", () => {
  const actor = { email: "admin@x.com", level: "admin" } as unknown as Parameters<typeof runStatus>[1];

  it("a copy by hand, once a minute, with a line in the log", async () => {
    const client = await database();
    const { store, files } = shelf();
    const made = await runStatus(client, actor, { op: "copy" }, { store, now: NIGHT });
    expect(made).toMatchObject({ ok: true, result: { copy: { on: true, kept: 1, late: false, last: { at: NIGHT.toISOString(), counts: { cards: 0 } } } } });
    expect(files.size).toBe(1);
    expect((await client.execute("SELECT actor, action FROM admin_log")).rows).toMatchObject([{ actor: "admin@x.com", action: "backup.make" }]);
    expect(await runStatus(client, actor, { op: "copy" }, { store, now: later(0.001) })).toMatchObject({ ok: false, status: 429 });
    // The nightly one is another matter.
    expect(await nightlyCopy({ client, store, now: later(0.01), owner: "" })).toBe("copied");
  });

  it("says when there is no storage, or when it does not work", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const client = await database();
    expect(await copyNow({ client, store: null })).toMatchObject({ ok: false, status: 503 });
    expect(await copyNow({ client, owner: "", store: { put: async () => Promise.reject(new Error("The store is full")), get: async () => new Uint8Array() } })).toMatchObject({ ok: false, status: 503 });
    expect(await openProblems(client)).toMatchObject([{ kind: "copy-failed", message: "Error: The store is full" }]);
    quiet.mockRestore();
  });

  it("knows the last copy, how many are kept, and when they stopped", async () => {
    const client = await database();
    const { store } = shelf();
    expect(await copyStatus({ client, store: null })).toEqual({ on: false, last: null, kept: 0, late: false });
    for (const day of [0, 1, 2]) await nightlyCopy({ client, store, now: later(24 * day), owner: "" });
    expect(await copyStatus({ client, store, now: later(24 * 3) })).toMatchObject({ on: true, kept: 3, late: false, last: { at: later(48).toISOString() } });
    expect(await copyStatus({ client, store, now: later(24 * 5) })).toMatchObject({ kept: 3, late: true });
    expect((await copyStatus({ client, store, now: later(24 * 31.5) })).kept).toBe(1);
  });
});

describe("the storage at Vercel", () => {
  it("is private, deletes by itself, and is off until it is connected", async () => {
    expect(copyStore({})).toBeNull();
    const store = copyStore({ BLOB_STORE_ID: "store_x" })!;
    blob.put.mockResolvedValue({ url: "https://x.private.blob.vercel-storage.com/copies/a.db.gz" });
    expect(await store.put("copies/a.db.gz", new Uint8Array([1]), 30)).toContain("/copies/a.db.gz");
    expect(blob.put.mock.calls[0]).toMatchObject(["copies/a.db.gz", Buffer.from([1]), { access: "private", ttlDays: 30 }]);
    expect(blob.put.mock.calls[0]![2]).not.toHaveProperty("allowOverwrite");
    blob.get.mockResolvedValue({ statusCode: 200, stream: new Response(new Uint8Array([4, 2])).body });
    expect(await store.get("x")).toEqual(new Uint8Array([4, 2]));
    expect(blob.get.mock.calls[0]).toMatchObject(["x", { access: "private", useCache: false }]);
    blob.get.mockResolvedValue(null);
    await expect(store.get("x")).rejects.toThrow("not in the storage");
  });
});
