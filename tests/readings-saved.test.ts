import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { ensureSchema } from "../src/lib/db";
import { RECENT_READINGS, ReadingRepo } from "../src/lib/readings";

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const repo = new ReadingRepo(client);
  const add = async (id: string, user: string, minute: number) =>
    client.execute({
      sql: "INSERT INTO readings (id, user_id, title, body, created_at) VALUES (?, ?, ?, ?, ?)",
      args: [id, user, `T ${id}`, JSON.stringify([{ fr: "Bonjour.", es: "Hola." }]), new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString()],
    });
  return { client, repo, add };
}

describe("saved mini readings", () => {
  it("saved readings stay listed; unsaved ones are limited to the latest", async () => {
    const { repo, add } = await setup();
    for (let i = 0; i < RECENT_READINGS + 3; i++) await add(`r${i}`, "ana@example.com", i);
    expect(await repo.setSaved("ana@example.com", "r0", true)).toBe(true);
    const { saved, recent } = await repo.list("ana@example.com");
    expect(saved.map((r) => r.id)).toEqual(["r0"]);
    expect(saved[0].savedAt).not.toBe("");
    expect(recent).toHaveLength(RECENT_READINGS);
    expect(recent.map((r) => r.id)).not.toContain("r0");
    expect(recent[0].id).toBe(`r${RECENT_READINGS + 2}`);
  });

  it("unsave puts it back among the recent; delete removes it", async () => {
    const { repo, add } = await setup();
    await add("a", "ana@example.com", 1);
    await repo.setSaved("ana@example.com", "a", true);
    await repo.setSaved("ana@example.com", "a", false);
    expect((await repo.list("ana@example.com")).recent.map((r) => r.id)).toEqual(["a"]);
    expect(await repo.remove("ana@example.com", "a")).toBe(true);
    expect(await repo.list("ana@example.com")).toEqual({ saved: [], recent: [] });
  });

  it("nobody can save or delete another learner's reading", async () => {
    const { repo, add } = await setup();
    await add("b", "ben@example.com", 1);
    expect(await repo.setSaved("ana@example.com", "b", true)).toBe(false);
    expect(await repo.remove("ana@example.com", "b")).toBe(false);
    expect((await repo.list("ben@example.com")).recent).toHaveLength(1);
  });
});
