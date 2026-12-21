import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { SCHEMA_STATEMENTS, ensureSchema, schemaHash } from "../src/lib/db";

function calls(client: Client) {
  const state = { calls: 0 };
  const execute = client.execute.bind(client);
  const batch = client.batch.bind(client);
  client.execute = ((...a: Parameters<Client["execute"]>) => {
    state.calls++;
    return execute(...a);
  }) as Client["execute"];
  client.batch = ((...a: Parameters<Client["batch"]>) => {
    state.calls++;
    return batch(...a);
  }) as Client["batch"];
  return state;
}

const plan = async (client: Client, sql: string, args: (string | number)[] = []) =>
  (await client.execute({ sql: `EXPLAIN QUERY PLAN ${sql}`, args })).rows.map((r) => String(r.detail)).join("\n");

describe("cold start (#20)", () => {
  it("builds a fresh database in a handful of round trips", async () => {
    const client = createClient({ url: ":memory:" });
    const state = calls(client);
    await ensureSchema(client);
    expect(state.calls).toBeLessThanOrEqual(8);
    const stored = await client.execute("SELECT value FROM schema_meta WHERE key = 'schema_hash'");
    expect(stored.rows[0]?.value).toBe(schemaHash());
    const columns = (await client.execute("PRAGMA table_info(cards)")).rows.map((r) => String(r.name));
    expect(columns).toEqual(expect.arrayContaining(["audio_url_es", "audio_checked_at", "enriched_at", "example_fr"]));
    const users = (await client.execute("PRAGMA table_info(users)")).rows.map((r) => String(r.name));
    expect(users).toEqual(expect.arrayContaining(["first_name", "last_name", "teacher", "blocked_at"]));
  });

  it("upgrades an older database in place: columns added, legacy progress moved, nothing lost", async () => {
    const client = createClient({ url: ":memory:" });
    // The state before any ALTER: base tables only, with a card that still holds its own progress.
    for (const statement of SCHEMA_STATEMENTS) await client.execute(statement);
    await client.execute({
      sql: "INSERT INTO cards (id, deck_id, user_id, text, answer, fsrs, due, created_at, updated_at) VALUES ('c1', 'd1', 'u@x', 'gato', 'chat', '{\"a\":1}', '2026-01-01T00:00:00.000Z', 't', 't')",
      args: [],
    });
    const state = calls(client);
    await ensureSchema(client);
    expect(state.calls).toBeLessThanOrEqual(8);
    const moved = await client.execute("SELECT fsrs, due FROM card_progress WHERE card_id = 'c1' AND user_id = 'u@x'");
    expect(moved.rows[0]).toMatchObject({ fsrs: '{"a":1}', due: "2026-01-01T00:00:00.000Z" });
    const card = await client.execute("SELECT text, answer, fsrs, pos, audio_url_es FROM cards WHERE id = 'c1'");
    expect(card.rows[0]).toMatchObject({ text: "gato", answer: "chat", fsrs: '{"a":1}', pos: "", audio_url_es: "" });
    // The partial unique index of the review keys exists.
    const idx = await client.execute("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_review_logs_idem'");
    expect(idx.rows).toHaveLength(1);
  });

  it("copes with columns that already exist, and with another instance adding them first", async () => {
    const client = createClient({ url: ":memory:" });
    for (const statement of SCHEMA_STATEMENTS) await client.execute(statement);
    await client.execute("ALTER TABLE cards ADD COLUMN pos TEXT NOT NULL DEFAULT ''");
    // The ALTER batch fails once (as if a parallel cold start won the race): the fallback goes one by one.
    const batch = client.batch.bind(client);
    let failed = false;
    client.batch = ((stmts: Parameters<Client["batch"]>[0], mode?: Parameters<Client["batch"]>[1]) => {
      const first = typeof stmts[0] === "string" ? stmts[0] : stmts[0]?.sql;
      if (!failed && first?.startsWith("ALTER TABLE")) {
        failed = true;
        return Promise.reject(new Error("SQLITE_ERROR: duplicate column name: lemma"));
      }
      return batch(stmts, mode);
    }) as Client["batch"];
    await ensureSchema(client);
    expect(failed).toBe(true);
    const columns = (await client.execute("PRAGMA table_info(cards)")).rows.map((r) => String(r.name));
    expect(columns).toEqual(expect.arrayContaining(["pos", "lemma", "family", "audio_checked_at", "note"]));
  });

  it("does not scan the cards table for the data migration (partial index)", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const text = await plan(
      client,
      "SELECT user_id, id, 'fwd', fsrs, due, updated_at FROM cards WHERE fsrs != ''",
    );
    expect(text).toContain("idx_cards_legacy_fsrs");
  });

  it("still moves legacy progress on the fast path (hash unchanged)", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    await client.execute({
      sql: "INSERT INTO cards (id, deck_id, user_id, text, answer, fsrs, due, created_at, updated_at) VALUES ('c2', 'd1', 'u@x', 'a', 'b', '{}', 'x', 't', 't')",
      args: [],
    });
    // The fast path runs this statement on every cold start; it must still move rows that carry progress.
    await client.execute("DELETE FROM card_progress");
    const { rowsAffected } = await client.execute(
      "INSERT OR IGNORE INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at) SELECT user_id, id, 'fwd', fsrs, due, updated_at FROM cards WHERE fsrs != ''",
    );
    expect(rowsAffected).toBe(1);
  });
});

describe("indexes (#21)", () => {
  it("serves the hot paths without full scans or temp sorts", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const cards = await plan(
      client,
      "SELECT * FROM cards c WHERE c.deck_id = ? ORDER BY c.created_at DESC, c.text COLLATE NOCASE ASC",
      ["d"],
    );
    expect(cards).toContain("idx_cards_deck_created");
    expect(cards).not.toContain("TEMP B-TREE");
    expect(await plan(client, "DELETE FROM user_decks WHERE deck_id = ?", ["d"])).toContain("idx_user_decks_deck");
    expect(await plan(client, "SELECT * FROM users ORDER BY created_at DESC LIMIT 10")).toContain("idx_users_created");
    expect(await plan(client, "SELECT * FROM decks ORDER BY updated_at DESC")).toContain("idx_decks_updated");
    const audio = await plan(
      client,
      "SELECT * FROM cards WHERE deck_id = ? AND audio_checked_at < ? ORDER BY audio_checked_at, created_at LIMIT 2",
      ["d", "x"],
    );
    expect(audio).toContain("idx_cards_deck_audio");
  });
});
