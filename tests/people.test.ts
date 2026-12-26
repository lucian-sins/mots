import { type Client, createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { parseAvatar } from "../src/lib/avatar";
import { ensureSchema } from "../src/lib/db";
import { findPerson, listPeople, toTell, told } from "../src/lib/people";
import { ProgressService } from "../src/lib/progress";
import { userKey } from "../src/lib/user-key";

const [ANA, BEN, CLEO, DAN, TEA] = ["ana@x.com", "ben@x.com", "cleo@x.com", "dan@x.com", "tea@x.com"];
const AT = "2026-12-01T10:00:00.000Z";

async function user(client: Client, email: string, over: Partial<Record<"display_name" | "first_name" | "last_name" | "level", string>> & { teacher?: number; show_stats?: number } = {}) {
  const name = email.split("@")[0]!;
  await client.execute({
    sql: "INSERT INTO users (email, password_hash, created_at, display_name, first_name, last_name, level, teacher, show_stats) VALUES (?, 'x', ?, ?, ?, ?, ?, ?, ?)",
    args: [email, AT, over.display_name ?? name[0]!.toUpperCase() + name.slice(1), over.first_name ?? "", over.last_name ?? "", over.level ?? "A2", over.teacher ?? 0, over.show_stats ?? 1],
  });
}

async function place(client: Client, id: string, kind: "class" | "group", members: [string, string][], createdAt = AT) {
  await client.execute({ sql: "INSERT INTO groups (id, name, owner_id, created_at, kind) VALUES (?, ?, ?, ?, ?)", args: [id, `Sitio ${id}`, members[0]![0], createdAt, kind] });
  for (const [email, role] of members) await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)", args: [id, email, role, AT] });
}

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  await user(client, ANA, { first_name: "Ana", last_name: "Secreta" });
  await user(client, BEN, { first_name: "Benito", last_name: "Oculto" });
  await user(client, CLEO, { display_name: CLEO, show_stats: 0 });
  await user(client, DAN);
  await user(client, TEA, { teacher: 1 });
  await place(client, "g1", "group", [[ANA, "owner"], [BEN, "member"]], "2026-12-05T10:00:00.000Z");
  await place(client, "k1", "class", [[TEA, "owner"], [ANA, "member"], [BEN, "member"], [CLEO, "member"]]);
  await place(client, "k2", "class", [[TEA, "owner"], [DAN, "member"]]);
  return client;
}

describe("whom one can see", () => {
  it("only the people of the same classes and groups", async () => {
    const client = await setup();
    expect((await listPeople(ANA, client)).map((p) => p.email).sort()).toEqual([BEN, CLEO, TEA]);
    expect((await listPeople(DAN, client)).map((p) => p.email)).toEqual([TEA]);
    expect(await findPerson(ANA, userKey(BEN), client)).toMatchObject({ email: BEN, name: "Ben", langs: [{ lang: "fr", level: "A2" }], open: true, teacher: false });
    expect(await findPerson(ANA, userKey(DAN), client)).toBeNull();
    for (const wrong of ["", BEN, "' OR 1=1 --", userKey("nobody@x.com")]) expect(await findPerson(ANA, wrong, client), wrong).toBeNull();
    await client.execute({ sql: "DELETE FROM group_members WHERE user_id = ? AND group_id IN ('g1', 'k1')", args: [BEN] });
    expect(await findPerson(ANA, userKey(BEN), client)).toBeNull();
  });

  it("with everything both are in, classes first, and who teaches it", async () => {
    const client = await setup();
    expect((await findPerson(ANA, userKey(BEN), client))!.places).toEqual([
      { id: "k1", name: "Sitio k1", kind: "class" },
      { id: "g1", name: "Sitio g1", kind: "group" },
    ]);
    expect((await findPerson(BEN, userKey(TEA), client))!.teacher).toBe(true);
    // A teacher sees their students the same way, and only in the class they share.
    expect((await findPerson(TEA, userKey(DAN), client))!.places.map((p) => p.id)).toEqual(["k2"]);
    expect((await findPerson(ANA, userKey(ANA), client))!.email).toBe(ANA);
  });

  it("by nickname and drawn face, never by email or real name", async () => {
    const client = await setup();
    const people = await listPeople(ANA, client);
    for (const { email, ...shown } of people) {
      expect(parseAvatar(shown.face), email).not.toBeNull();
      expect(JSON.stringify(shown)).not.toMatch(/@|Benito|Oculto/);
    }
    // An old account with its email for a name has none.
    expect(people.find((p) => p.email === CLEO)).toMatchObject({ name: "", open: false });
  });
});

describe("telling them what others can see", () => {
  it("once, and only when there is somebody to see it", async () => {
    const client = await setup();
    await user(client, "alone@x.com");
    await place(client, "g9", "group", [["alone@x.com", "owner"]]);
    expect(await toTell("alone@x.com", client)).toBeNull();
    expect(await toTell(ANA, client)).toEqual({ open: true });
    expect(await toTell(CLEO, client)).toEqual({ open: false });
    await told(ANA, client);
    expect(await toTell(ANA, client)).toBeNull();
    expect(await toTell(BEN, client)).toEqual({ open: true });
  });
});

describe("the figures of a profile", () => {
  it("are those of the person's own statistics page", async () => {
    const client = await setup();
    const now = new Date("2026-12-20T18:30:00.000Z");
    await client.execute({ sql: "INSERT INTO decks (id, user_id, name, mode, created_at, updated_at) VALUES ('d', ?, 'x', 'fres', ?, ?)", args: [BEN, AT, AT] });
    for (let i = 0; i < 3; i++) await client.execute({ sql: "INSERT INTO cards (id, deck_id, user_id, text, answer, created_at, updated_at) VALUES (?, 'd', ?, ?, 'x', ?, ?)", args: [`c${i}`, BEN, `mot ${i}`, AT, AT] });
    for (let i = 0; i < 9; i++) {
      await client.execute({
        sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, correct, duration_ms, game_mode, xp) VALUES (?, 'c0', ?, 'd', 3, ?, 1, 1000, 'gender', 40)",
        args: [`r${i}`, BEN, `2026-12-${String(12 + i).padStart(2, "0")}T09:00:00.000Z`],
      });
    }
    await client.execute({ sql: "INSERT INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at) VALUES (?, 'c0', 'fwd', '{\"stability\":30}', ?, ?), (?, 'c1', 'fwd', '{\"stability\":2}', ?, ?)", args: [BEN, AT, AT, BEN, AT, AT] });
    const progress = new ProgressService(client);
    const own = await progress.getProgress(BEN, now, "Europe/Madrid");
    const scores = await progress.scores(BEN, now, "Europe/Madrid");
    expect(scores).toEqual({ totalXp: 360, levels: { fr: "Curieux", en: "Beginner", pt: "Iniciante" }, streak: 9, words: 2, achievements: own.achievements });
    expect([own.totalXp, own.level.name, own.streak]).toEqual([360, "Curieux", 9]);
    // As in the ranking: the last seven days.
    expect(await progress.weekXp([ANA, BEN], now)).toEqual(new Map([[ANA, 0], [BEN, 280]]));
  });
});
