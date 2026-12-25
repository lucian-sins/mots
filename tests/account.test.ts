import { createClient, type Client } from "@libsql/client";
import { beforeAll, describe, expect, it } from "vitest";
import { deleteAccount, exportAccount } from "../src/lib/account";
import { SCHEMA_STATEMENTS, ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { hashPassword } from "../src/lib/password";
import { SqlAuthStore } from "../src/lib/store";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const CLEO = "cleo@example.com";
const PASSWORD = "correct-horse-battery";
const AT = "2026-12-20T10:00:00.000Z";
let hash = "";

beforeAll(async () => {
  hash = await hashPassword(PASSWORD);
});

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN, CLEO]) {
    await client.execute({ sql: "INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)", args: [email, hash, AT] });
    await client.execute({ sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, 'admin')", args: [email, AT] });
  }
  const decks = new DeckRepo(client);
  const groups = new GroupRepo(client);
  const store = new SqlAuthStore(client);
  const remove = (over: Partial<{ email: string; current: string; superuser: boolean }> = {}) =>
    deleteAccount(client, store, { email: ANA, current: PASSWORD, superuser: false, ...over });
  return { client, decks, groups, store, remove };
}

async function deckWith(decks: DeckRepo, owner: string, name: string, words: [string, string][] = [["chien", "perro"]]) {
  const deck = await decks.createDeck(owner, { name, mode: "fres", articleMode: "none" });
  await decks.addCards(owner, deck.id, words.map(([text, answer]) => ({ text, answer })));
  return deck.id;
}

async function group(groups: GroupRepo, client: Client, owner: string, name: string, members: [string, string][], kind = "group") {
  const made = await groups.createGroup(owner, { name });
  if (!made.ok) throw new Error(made.error);
  const id = (made.value as { id: string }).id;
  await client.execute({ sql: "UPDATE groups SET kind = ? WHERE id = ?", args: [kind, id] });
  for (const [i, [email, role]] of members.entries()) {
    await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)", args: [id, email, role, `2026-12-2${i}`] });
  }
  return id;
}

const count = async (client: Client, sql: string, ...args: string[]) => Number((await client.execute({ sql, args })).rows[0]!.n);

/** Every text column of every table that still holds this email. */
async function traces(client: Client, email: string): Promise<string[]> {
  const found: string[] = [];
  for (const statement of SCHEMA_STATEMENTS) {
    const table = /^CREATE TABLE IF NOT EXISTS (\w+)/.exec(statement)?.[1];
    if (!table) continue;
    for (const column of (await client.execute(`PRAGMA table_info(${table})`)).rows.map((row) => String(row.name))) {
      if ((await count(client, `SELECT COUNT(*) AS n FROM ${table} WHERE instr(CAST(${column} AS TEXT), ?) > 0`, email)) > 0) found.push(`${table}.${column}`);
    }
  }
  return found;
}

describe("deleting an account", () => {
  it("refuses a wrong password and the main administrator, and changes nothing", async () => {
    const { client, remove } = await setup();
    expect(await remove({ current: "nope" })).toMatchObject({ ok: false, status: 400 });
    expect(await remove({ superuser: true })).toMatchObject({ ok: false, status: 403 });
    expect(await count(client, "SELECT COUNT(*) AS n FROM users WHERE email = ?", ANA)).toBe(1);
  });

  it("limits password guesses like the sign-in does", async () => {
    const { remove } = await setup();
    for (let i = 0; i < 5; i++) await remove({ current: "nope" });
    expect(await remove()).toMatchObject({ ok: false, status: 429 });
  });

  it("refuses while a class with students is theirs, and names it", async () => {
    const { client, groups, remove } = await setup();
    await group(groups, client, ANA, "Francés A1", [[BEN, "member"]], "class");
    const outcome = await remove();
    expect(outcome).toMatchObject({ ok: false, status: 409 });
    expect((outcome as { error: string }).error).toContain("Francés A1");
    expect(await count(client, "SELECT COUNT(*) AS n FROM users WHERE email = ?", ANA)).toBe(1);
  });

  it("leaves no trace of the person in any table, and other people untouched", async () => {
    const { client, decks, groups, remove } = await setup();
    const shared = await group(groups, client, ANA, "Amigos", [[CLEO, "member"], [BEN, "moderator"]]);
    await group(groups, client, ANA, "Sola", []);
    const mine = await deckWith(decks, ANA, "Privado");
    const bens = await deckWith(decks, BEN, "De Ben");
    await groups.shareDeck(BEN, bens, shared, "edit");
    await decks.addCards(ANA, bens, [{ text: "chat", answer: "gato" }]);
    await decks.setStudying(ANA, bens, true);
    await groups.invite(ANA, shared, "nuevo@example.com");
    const card = String((await client.execute({ sql: "SELECT id FROM cards WHERE deck_id = ? AND text = 'chat'", args: [bens] })).rows[0]!.id);
    const run = (sql: string, ...args: string[]) => client.execute({ sql, args });
    for (const who of [ANA, BEN]) {
      await run("INSERT INTO card_progress VALUES (?, ?, 'fwd', '{}', ?, ?)", who, card, AT, AT);
      await run("INSERT INTO user_card_extras VALUES (?, ?, 'truco', ?)", who, card, AT);
      await run("INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at) VALUES (?, ?, ?, ?, 3, ?)", `r-${who[0]}`, card, who, bens, AT);
      await run("INSERT INTO rounds (id, user_id, game_mode, started_at, ended_at) VALUES (?, ?, 'flip', ?, ?)", `o-${who[0]}`, who, AT, AT);
      await run("INSERT INTO study_sessions (id, user_id, mode, started_at, updated_at) VALUES (?, ?, 'flip', ?, ?)", `s-${who[0]}`, who, AT, AT);
      await run("INSERT INTO readings (id, user_id, title, body, created_at) VALUES (?, ?, 't', 'b', ?)", `l-${who[0]}`, who, AT);
      await run("INSERT INTO group_messages (id, group_id, user_id, body, created_at) VALUES (?, ?, ?, 'hola', ?)", `m-${who[0]}`, shared, who, AT);
      await run("INSERT INTO group_announcements (id, group_id, author_id, body, created_at) VALUES (?, ?, ?, 'aviso', ?)", `a-${who[0]}`, shared, who, AT);
      await run("INSERT INTO group_challenges (id, group_id, created_by, title, card_ids, created_at) VALUES (?, ?, ?, 'Reto', '[]', ?)", `c-${who[0]}`, shared, who, AT);
      await run("INSERT INTO sessions VALUES (?, ?, ?, ?)", `t-${who[0]}`, who, AT, AT);
      await run("INSERT INTO password_resets VALUES (?, ?, ?, ?, NULL)", `p-${who[0]}`, who, AT, AT);
      await run("INSERT INTO cache VALUES (?, '1', 9999999999)", `chat:${who}:1`);
      await run("INSERT INTO signup_attempts (email, reason, created_at) VALUES (?, 'x', ?)", who, AT);
    }
    await run("INSERT INTO teacher_students (teacher_id, student_id, updated_at) VALUES (?, ?, ?)", BEN, ANA, AT);
    // Shared streaks on both sides of the pair, and one between two others.
    for (const [a, b] of [[ANA, BEN], [ANA, CLEO], [BEN, CLEO]] as const) await run("INSERT INTO shared_streaks (a_id, b_id, asked_by, asked_at, state, time_zone) VALUES (?, ?, ?, ?, 'on', 'UTC')", a, b, b, AT);
    // Another address that ends the same way must not be taken for this one.
    await run("INSERT INTO cache VALUES (?, '1', 9999999999)", `chat:x${ANA}:1`);
    // Progress still on the card row, from before card_progress existed.
    await run("UPDATE cards SET fsrs = '{}' WHERE id = ?", card);
    const before = await traces(client, BEN);

    expect(await remove()).toEqual({ ok: true });

    await run("DELETE FROM cache WHERE key = ?", `chat:x${ANA}:1`).then((r) => expect(r.rowsAffected).toBe(1));
    expect(await traces(client, ANA)).toEqual([]);
    expect(await count(client, "SELECT COUNT(*) AS n FROM decks WHERE id = ?", mine)).toBe(0);
    expect(await count(client, "SELECT COUNT(*) AS n FROM groups WHERE name = 'Sola'")).toBe(0);
    // The word they added to Ben's deck stays there, now his, without their old progress.
    const kept = (await client.execute({ sql: "SELECT user_id, fsrs FROM cards WHERE id = ?", args: [card] })).rows[0]!;
    expect([kept.user_id, kept.fsrs]).toEqual([BEN, ""]);
    // The moderator takes the group over before the longer-standing member, with its pending invitation.
    expect((await groups.getGroup(BEN, shared))?.myRole).toBe("owner");
    expect(await count(client, "SELECT COUNT(*) AS n FROM allowed_emails WHERE email = 'nuevo@example.com' AND added_by = ?", BEN)).toBe(1);
    expect(await count(client, "SELECT COUNT(*) AS n FROM group_invites WHERE invited_by = ?", BEN)).toBe(1);
    // Ben keeps everything (the private marker they had on Ana and the streak they shared are gone).
    expect(await traces(client, BEN)).toEqual(expect.arrayContaining(before.filter((place) => !/^(teacher_students|shared_streaks)\./.test(place))));
    expect(await count(client, "SELECT COUNT(*) AS n FROM card_progress WHERE user_id = ?", BEN)).toBe(1);
    expect(await count(client, "SELECT COUNT(*) AS n FROM shared_streaks")).toBe(1);
  });

  it("hands on the shared decks other people study, and deletes the rest", async () => {
    const { client, decks, groups, remove } = await setup();
    const club = await group(groups, client, BEN, "Club", [[ANA, "member"], [CLEO, "member"]]);
    const studied = await deckWith(decks, ANA, "Estudiado");
    const ignored = await deckWith(decks, ANA, "Nadie lo estudia");
    const both = await deckWith(decks, ANA, "También de Ben");
    for (const id of [studied, ignored, both]) await groups.shareDeck(ANA, id, club, "view");
    await decks.setStudying(CLEO, studied, true);
    await decks.setStudying(CLEO, both, true);
    await decks.setStudying(BEN, both, true);

    expect(await remove()).toEqual({ ok: true });

    expect(await decks.getDeck(CLEO, studied)).toMatchObject({ studying: true, access: "view" });
    expect((await decks.listCards(CLEO, studied)).length).toBe(1);
    // Ben was not studying the first one: it is his now, but archived, so nothing new shows up in his reviews.
    expect((await decks.getDeck(BEN, studied))?.archivedAt).not.toBeNull();
    expect(await decks.getDeck(BEN, both)).toMatchObject({ access: "owner", archivedAt: null });
    expect(await decks.getDeck(CLEO, ignored)).toBeNull();
    expect(await traces(client, ANA)).toEqual([]);
  });
});

describe("downloading your data", () => {
  it("is one JSON file with the person's own things, across pages, and nobody else's email", async () => {
    const { client, decks, groups } = await setup();
    const club = await group(groups, client, BEN, "Club", [[ANA, "member"]]);
    const deck = await deckWith(decks, ANA, "Mío", [["chien", "perro"], ["chat", "gato"]]);
    await deckWith(decks, BEN, "De Ben", [["secret", "secreto"]]);
    await client.batch(
      Array.from({ length: 2300 }, (_, i) => ({
        sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at) VALUES (?, 'x', ?, ?, 3, ?)",
        args: [`r${i}`, i % 2300 === 7 ? BEN : ANA, deck, AT],
      })),
    );
    for (const [id, who, body] of [["1", ANA, "hola \"clase\""], ["2", BEN, "privado de Ben"]] as const) {
      await client.execute({ sql: "INSERT INTO group_messages (id, group_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)", args: [id, club, who, body, AT] });
    }
    await client.execute({ sql: "INSERT INTO teacher_students (teacher_id, student_id, note, updated_at) VALUES (?, ?, 'nota secreta', ?)", args: [BEN, ANA, AT] });
    await client.execute({ sql: "UPDATE users SET display_name = CASE email WHEN ? THEN ? ELSE 'Cleo' END WHERE email != ?", args: [BEN, BEN, ANA] });
    for (const [a, b, since] of [[ANA, BEN, "2026-12-19"], [ANA, CLEO, ""], [BEN, CLEO, ""]] as const) await client.execute({ sql: "INSERT INTO shared_streaks (a_id, b_id, asked_by, asked_at, state, since, time_zone) VALUES (?, ?, ?, ?, 'no', ?, 'UTC')", args: [a, b, b, AT, since] });

    let text = "";
    for await (const part of exportAccount(client, ANA)) text += part;
    const file = JSON.parse(text);
    expect(file.profile.email).toBe(ANA);
    expect(file.decks.map((d: { name: string }) => d.name)).toEqual(["Mío"]);
    expect(file.cards.map((c: { front: string }) => c.front).sort()).toEqual(["chat", "chien"]);
    expect(file.answers.length).toBe(2299);
    expect(file.messages).toEqual([{ group_name: "Club", body: "hola \"clase\"", created_at: AT }]);
    expect(file.groups).toMatchObject([{ name: "Club", role: "member" }]);
    expect(file.shared_streaks).toEqual([{ with_nickname: "", asked_at: AT, since: "2026-12-19" }, { with_nickname: "Cleo", asked_at: AT, since: "" }]);
    expect(text).not.toMatch(/ben@example|privado de Ben|secreto|nota secreta|_row|argon2/);
  });
});
