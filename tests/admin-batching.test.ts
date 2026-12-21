import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { listAdminGroups, listUsers, runAllowlist, type Actor } from "../src/lib/admin";
import { ensureSchema } from "../src/lib/db";

const admin: Actor = { email: "ada@x.com", role: "admin", superuser: false };
const ENV = { MOTS_SUPERUSER_EMAIL: "root@x.com" };

async function db() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  return client;
}

function calls(client: Client) {
  const state = { calls: 0 };
  const execute = client.execute.bind(client);
  const batch = client.batch.bind(client);
  client.execute = ((...a: Parameters<Client["execute"]>) => (state.calls++, execute(...a))) as Client["execute"];
  client.batch = ((...a: Parameters<Client["batch"]>) => (state.calls++, batch(...a))) as Client["batch"];
  return state;
}

describe("admin writes (#23)", () => {
  it("adds, removes and restores a whole list in a few round trips with the same results", async () => {
    const client = await db();
    const emails = Array.from({ length: 50 }, (_, i) => `user${i}@x.com`);
    await runAllowlist(client, admin, { op: "add", emails: [emails[0]] }, ENV);
    const state = calls(client);
    const added = await runAllowlist(client, admin, { op: "add", emails }, ENV);
    expect(added).toMatchObject({ ok: true });
    if (!added.ok) return;
    expect((added.result.added as string[]).length).toBe(49);
    expect(added.result.existing).toEqual([emails[0]]);
    expect(state.calls).toBeLessThanOrEqual(4);

    state.calls = 0;
    const removed = await runAllowlist(client, admin, { op: "remove", emails: [...emails, "ghost@x.com", "ada@x.com", "root@x.com"] }, ENV);
    expect(removed).toMatchObject({ ok: true });
    if (!removed.ok) return;
    expect((removed.result.removed as unknown[]).length).toBe(50);
    expect(removed.result.skipped).toEqual([
      { email: "ghost@x.com", reason: "missing" },
      { email: "ada@x.com", reason: "protected" },
      { email: "root@x.com", reason: "protected" },
    ]);
    expect(state.calls).toBeLessThanOrEqual(4);
    expect((await client.execute("SELECT 1 FROM allowed_emails")).rows).toHaveLength(0);

    state.calls = 0;
    const restored = await runAllowlist(client, admin, { op: "restore", items: removed.result.removed }, ENV);
    expect(restored).toMatchObject({ ok: true, result: { restored: emails } });
    expect(state.calls).toBeLessThanOrEqual(4);
  });
});

describe("admin reads (#23)", () => {
  it("groups the powers per teacher", async () => {
    const client = await db();
    const t = "2026-01-01T00:00:00.000Z";
    for (const email of ["t1@x.com", "t2@x.com"]) {
      await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at, teacher) VALUES (?, 'x', 'member', ?, 1)", args: [email, t] });
    }
    for (const [id, name] of [["g1", "Beta"], ["g2", "Alfa"]]) {
      await client.execute({ sql: "INSERT INTO groups (id, name, owner_id, created_at) VALUES (?, ?, 't1@x.com', ?)", args: [id, name, t] });
      await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, 't1@x.com', 'owner', ?)", args: [id, t] });
    }
    await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('g1', 't2@x.com', 'moderator', ?)", args: [t] });
    const { teachers } = await listAdminGroups(client);
    expect(teachers.find((x) => x.email === "t1@x.com")?.groups.map((g) => [g.name, g.role])).toEqual([["Alfa", "owner"], ["Beta", "owner"]]);
    expect(teachers.find((x) => x.email === "t2@x.com")?.groups).toEqual([{ id: "g1", name: "Beta", role: "moderator" }]);
  });

  it("lists users newest first from the index, with per-user counts from indexes (no table scans)", async () => {
    const client = await db();
    const plan = async (sql: string) => (await client.execute(`EXPLAIN QUERY PLAN ${sql}`)).rows.map((r) => String(r.detail)).join("\n");
    const text = await plan(
      `SELECT u.email, (SELECT COUNT(*) FROM decks d WHERE d.user_id = u.email) AS decks,
              (SELECT MAX(s.created_at) FROM sessions s WHERE s.user_id = u.email) AS last_login,
              (SELECT MAX(r.reviewed_at) FROM review_logs r WHERE r.user_id = u.email) AS last_review
       FROM users u ORDER BY u.created_at DESC LIMIT 2000`,
    );
    expect(text).toContain("idx_users_created");
    expect(text).not.toMatch(/SCAN (d|s|r)\b/);
    expect(text).not.toContain("TEMP B-TREE");
    expect(await listUsers(client)).toEqual([]);
  });
});
