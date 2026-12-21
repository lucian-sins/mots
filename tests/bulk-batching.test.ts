import { createClient, type Client } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { runDeckBulk } from "../src/lib/bulk";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)", args: [email, NOW.toISOString()] });
  }
  const decks = new DeckRepo(client);
  const groups = new GroupRepo(client);
  const created = await groups.createGroup(ANA, { name: "Clase" });
  if (!created.ok) throw new Error("group");
  return { client, decks, groups, group: created.value };
}

function count(client: Client) {
  const state = { calls: 0 };
  const execute = client.execute.bind(client);
  const batch = client.batch.bind(client);
  client.execute = ((...a: Parameters<Client["execute"]>) => (state.calls++, execute(...a))) as Client["execute"];
  client.batch = ((...a: Parameters<Client["batch"]>) => (state.calls++, batch(...a))) as Client["batch"];
  return state;
}

describe("bulk requests (#22)", () => {
  it("cancels many invites in a few round trips and still releases only what the invite added", async () => {
    const { client, groups, group } = await setup();
    const emails = Array.from({ length: 30 }, (_, i) => `guest${i}@example.com`);
    for (const email of emails) await groups.invite(ANA, group.id, email);
    // One address was on the list before (an admin put it there): it must stay.
    await client.execute({ sql: "UPDATE allowed_emails SET added_by = 'admin@example.com' WHERE email = ?", args: [emails[0]] });
    // One address has an account: it must stay too.
    await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)", args: [emails[1], NOW.toISOString()] });
    const state = count(client);
    const result = await groups.cancelInvites(ANA, group.id, [...emails, "nobody@example.com"]);
    expect(state.calls).toBeLessThanOrEqual(8);
    expect(result.ok && result.value.done).toHaveLength(30);
    expect(result.ok && result.value.skipped).toEqual([{ id: "nobody@example.com", reason: "not-found" }]);
    const left = (await client.execute("SELECT email FROM allowed_emails ORDER BY email")).rows.map((r) => String(r.email));
    expect(left).toEqual([emails[0], emails[1]].sort());
    expect((await client.execute("SELECT 1 FROM group_invites")).rows).toHaveLength(0);
  });

  it("removes many members in one write", async () => {
    const { client, groups, group } = await setup();
    const members = Array.from({ length: 10 }, (_, i) => `m${i}@example.com`);
    for (const email of members) {
      await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)", args: [email, NOW.toISOString()] });
      await groups.invite(ANA, group.id, email);
    }
    const state = count(client);
    const result = await groups.removeMembers(ANA, group.id, members);
    expect(result.ok && result.value.done).toEqual(members);
    expect(state.calls).toBeLessThanOrEqual(4); // group, roles, shared decks, one write
    expect((await client.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id != ?", [group.id, ANA] as never)).rows).toHaveLength(0);
  });

  it("keeps the order of results while decks are handled in parallel", async () => {
    const { decks, groups } = await setup();
    const made = [];
    for (let i = 0; i < 9; i++) {
      const deck = await decks.createDeck(ANA, { name: `D${i}`, mode: "fres", articleMode: "definite" });
      await decks.addCards(ANA, deck.id, [{ text: `mot${i}`, answer: `palabra${i}` }]);
      made.push(deck.id);
    }
    const ids = [made[3], "ghost", made[0], made[8], made[5]];
    const dup = await runDeckBulk(decks, groups, ANA, { op: "duplicate", ids });
    expect(dup.ok).toBe(true);
    if (!dup.ok) return;
    expect(dup.result.done).toEqual([made[3], made[0], made[8], made[5]]);
    expect(dup.result.skipped).toEqual([{ id: "ghost", reason: "not-found" }]);
    expect(dup.result.created?.map((c) => c.from)).toEqual([made[3], made[0], made[8], made[5]]);
    for (const c of dup.result.created ?? []) expect(await decks.listCards(ANA, c.id)).toHaveLength(1);
    const del = await runDeckBulk(decks, groups, ANA, { op: "delete", ids: made.slice(0, 6) });
    expect(del.ok && del.result.done).toEqual(made.slice(0, 6));
    expect(await decks.getDeck(ANA, made[0])).toBeNull();
  });

  it("pins and unpins every deck", async () => {
    const { decks, groups } = await setup();
    const a = await decks.createDeck(ANA, { name: "A", mode: "fres", articleMode: "definite" });
    const b = await decks.createDeck(ANA, { name: "B", mode: "fres", articleMode: "definite" });
    const pinned = await runDeckBulk(decks, groups, ANA, { op: "pin", ids: [a.id, b.id] });
    expect(pinned.ok && pinned.result.done).toEqual([a.id, b.id]);
    expect((await decks.listDecks(ANA)).every((d) => d.pinnedAt !== null)).toBe(true);
    await runDeckBulk(decks, groups, ANA, { op: "unpin", ids: [a.id, b.id] });
    expect((await decks.listDecks(ANA)).every((d) => d.pinnedAt === null)).toBe(true);
  });
});
