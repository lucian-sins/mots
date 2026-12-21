import { createClient, type Client } from "@libsql/client";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { ensureSchema, schemaHash } from "../src/lib/db";

/** Counts the statements sent to the database (execute = 1, batch = its statements) and the calls. */
function counted(client: Client) {
  const state = { statements: 0, calls: 0 };
  const execute = client.execute.bind(client);
  const batch = client.batch.bind(client);
  client.execute = ((...a: Parameters<Client["execute"]>) => {
    state.statements++;
    state.calls++;
    return execute(...a);
  }) as Client["execute"];
  client.batch = ((stmts: Parameters<Client["batch"]>[0], mode?: Parameters<Client["batch"]>[1]) => {
    state.statements += stmts.length;
    state.calls++;
    return batch(stmts, mode);
  }) as Client["batch"];
  return state;
}

const freshFile = () => `file:${tmpdir()}/mots-schema-${crypto.randomUUID()}.db`;

describe("schema fast path", () => {
  it("skips the migrations when the stored hash matches", async () => {
    const url = freshFile();
    const first = createClient({ url });
    await ensureSchema(first);
    const stored = await first.execute("SELECT value FROM schema_meta WHERE key = 'schema_hash'");
    expect(stored.rows[0]?.value).toBe(schemaHash());
    first.close();

    // A cold start: new client, same database, same hash.
    const second = createClient({ url });
    const state = counted(second);
    await ensureSchema(second);
    expect(state.calls).toBeLessThanOrEqual(2);
    expect(state.statements).toBeLessThan(10);
    second.close();
  });

  it("re-runs the migrations when the stored hash differs", async () => {
    const url = freshFile();
    const first = createClient({ url });
    await ensureSchema(first);
    await first.execute("UPDATE schema_meta SET value = 'old' WHERE key = 'schema_hash'");
    first.close();

    const second = createClient({ url });
    const state = counted(second);
    await ensureSchema(second);
    expect(state.statements).toBeGreaterThan(50);
    const stored = await second.execute("SELECT value FROM schema_meta WHERE key = 'schema_hash'");
    expect(stored.rows[0]?.value).toBe(schemaHash());
    second.close();
  });
});
