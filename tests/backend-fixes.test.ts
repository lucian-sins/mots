import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { processAuth } from "../src/lib/auth-flows";
import { bumpCounter } from "../src/lib/cache";
import { ensureSchema } from "../src/lib/db";
import { hashPassword } from "../src/lib/password";
import { LOGIN_MAX_ATTEMPTS } from "../src/lib/rate-limit";
import { MemoryAuthStore } from "../src/lib/store";
import { takeSynthesisSlot, TTS_MAX_NEW_PER_WINDOW } from "../src/lib/tts";

describe("#17 atomic counters", () => {
  it("bumpCounter never loses an increment under concurrency", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const values = await Promise.all(Array.from({ length: 30 }, () => bumpCounter("k", 60, client)));
    expect([...values].sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it("bumpCounter restarts an expired counter", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    await client.execute({ sql: "INSERT INTO cache (key, value, expires_at) VALUES ('old', '9', 1)", args: [] });
    expect(await bumpCounter("old", 60, client)).toBe(1);
    expect(await bumpCounter("old", 60, client)).toBe(2);
  });

  it("synthesis slots never exceed the cap when requested in parallel", async () => {
    const store = new MemoryAuthStore();
    const results = await Promise.all(
      Array.from({ length: TTS_MAX_NEW_PER_WINDOW + 20 }, () => takeSynthesisSlot(store, "a@b.co", 1_800_000_000_000)),
    );
    expect(results.filter(Boolean).length).toBe(TTS_MAX_NEW_PER_WINDOW);
  });

  it("parallel wrong passwords cannot all pass the login pre-check", async () => {
    const store = new MemoryAuthStore();
    store.addAllowed("ada@example.com");
    await store.createUser({
      email: "ada@example.com",
      passwordHash: await hashPassword("correct-horse-battery"),
      role: "member",
      createdAt: new Date().toISOString(),
    });
    const results = await Promise.all(
      Array.from({ length: LOGIN_MAX_ATTEMPTS + 5 }, () =>
        processAuth(store, { stage: "login", email: "ada@example.com", password: "wrong-wrong-wrong" }),
      ),
    );
    const verified = results.filter((r) => r.kind === "view" && r.view.error === "Incorrect email or password.");
    expect(verified.length).toBe(LOGIN_MAX_ATTEMPTS);
  });
});

// ---------------------------------------------------------------------------
// #16 size / count limits
// ---------------------------------------------------------------------------

import { ClassRepo } from "../src/lib/classes";
import { GroupRepo, MAX_GROUP_SIZE, MAX_GROUPS_PER_USER } from "../src/lib/groups";

const NOW = new Date("2026-12-20T10:00:00.000Z");
const TEACHER = "tea@x.com";

async function groupsSetup(extraUsers = 0) {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const emails = [TEACHER, "own@x.com", ...Array.from({ length: extraUsers }, (_, i) => `u${i}@x.com`)];
  for (const email of emails) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at, teacher, display_name) VALUES (?, 'x', 'member', ?, ?, ?)",
      args: [email, NOW.toISOString(), email === TEACHER ? 1 : 0, email.split("@")[0]],
    });
  }
  const groups = new GroupRepo(client);
  const classes = new ClassRepo(client, groups);
  return { client, groups, classes };
}

describe("#16 limits", () => {
  it("addStudents refuses to grow a class past the group size", async () => {
    const { classes, client } = await groupsSetup(60);
    const made = await classes.createClass(TEACHER, { name: "A", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 0 });
    if (!made.ok) throw new Error(made.error);
    const all = Array.from({ length: 60 }, (_, i) => `u${i}@x.com`);
    const first = await classes.addStudents(TEACHER, made.value.id, all.slice(0, 39));
    expect(first.ok).toBe(true);
    const second = await classes.addStudents(TEACHER, made.value.id, all.slice(39, 50));
    expect(second.ok).toBe(false);
    const n = await client.execute({ sql: "SELECT COUNT(*) AS n FROM group_members WHERE group_id = ?", args: [made.value.id] });
    expect(Number(n.rows[0].n)).toBeLessThanOrEqual(MAX_GROUP_SIZE);
  });

  it("parallel invites cannot overshoot the group size", async () => {
    const { groups, client } = await groupsSetup(60);
    const made = await groups.createGroup("own@x.com", { name: "G" });
    if (!made.ok) throw new Error(made.error);
    const id = made.value.id;
    for (let i = 0; i < MAX_GROUP_SIZE - 3; i++) {
      await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)", args: [id, `u${i}@x.com`, NOW.toISOString()] });
    }
    await Promise.all(Array.from({ length: 8 }, (_, i) => groups.invite("own@x.com", id, `u${40 + i}@x.com`)));
    const n = await client.execute({ sql: "SELECT COUNT(*) AS n FROM group_members WHERE group_id = ?", args: [id] });
    expect(Number(n.rows[0].n)).toBeLessThanOrEqual(MAX_GROUP_SIZE);
  });

  it("createClass respects the per-user group limit", async () => {
    const { classes } = await groupsSetup();
    const input = { name: "C", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 0 };
    for (let i = 0; i < MAX_GROUPS_PER_USER; i++) expect((await classes.createClass(TEACHER, input)).ok).toBe(true);
    expect(await classes.createClass(TEACHER, input)).toMatchObject({ ok: false, status: 400 });
  });
});

// ---------------------------------------------------------------------------
// #13 / #14 cards
// ---------------------------------------------------------------------------

import { DeckRepo } from "../src/lib/decks";

describe("#13 editing the French side drops stale word data", () => {
  it("resets pos, lemma, family and the French gender even when the form forwards the old values", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const deck = await repo.createDeck("a@x.com", { name: "D", mode: "esfr", articleMode: "definite" });
    await repo.addCards("a@x.com", deck.id, [
      { text: "gato", answer: "chat", targetGender: "m", sourceGender: "m", pos: "noun", lemma: "chat", family: "chat", plural: "chats", femForm: "chatte", ipa: "[ʃa]", exampleFr: "Le chat dort." },
    ]);
    const card = (await repo.listCards("a@x.com", deck.id))[0];
    // The edit form always submits every derived field with its current value.
    const updated = await repo.updateCard("a@x.com", card.id, {
      answer: "manger", ipa: "[ʃa]", plural: "chats", femForm: "chatte", exampleFr: "Le chat dort.", exampleEs: "",
      sourceGender: "m", targetGender: "m",
    });
    expect(updated).toMatchObject({ answer: "manger", pos: "", lemma: "", family: "", plural: "", femForm: "", ipa: "", exampleFr: "", targetGender: "" });
    // Spanish-side gender is not touched.
    expect(updated?.sourceGender).toBe("m");
    const stored = (await repo.listCards("a@x.com", deck.id))[0];
    expect(stored).toMatchObject({ pos: "", lemma: "", family: "", plural: "", targetGender: "" });
  });

  it("keeps a derived value the user really changed in the same edit", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const deck = await repo.createDeck("a@x.com", { name: "D", mode: "esfr", articleMode: "definite" });
    await repo.addCards("a@x.com", deck.id, [{ text: "gato", answer: "chat", plural: "chats", pos: "noun" }]);
    const card = (await repo.listCards("a@x.com", deck.id))[0];
    const updated = await repo.updateCard("a@x.com", card.id, { answer: "cheval", plural: "chevaux" });
    expect(updated).toMatchObject({ plural: "chevaux", pos: "" });
  });
});

describe("#14 addCards keeps Spanish audio and credits", () => {
  it("duplicateDeck preserves audioUrlEs, credits and the retry timestamp", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const deck = await repo.createDeck("a@x.com", { name: "D", mode: "esfr", articleMode: "definite" });
    await repo.addCards("a@x.com", deck.id, [
      {
        text: "gato", answer: "chat",
        audioUrl: "https://upload.wikimedia.org/a.mp3", audioUrlEs: "https://upload.wikimedia.org/b.mp3",
        audioCredit: "Alice", audioCreditEs: "Bob", audioCheckedAt: "2026-12-01T00:00:00.000Z",
      },
    ]);
    const copy = await repo.duplicateDeck("a@x.com", deck.id, "Copy");
    const card = (await repo.listCards("a@x.com", copy!.id))[0];
    expect(card).toMatchObject({
      audioUrl: "https://upload.wikimedia.org/a.mp3", audioUrlEs: "https://upload.wikimedia.org/b.mp3",
      audioCredit: "Alice", audioCreditEs: "Bob", audioCheckedAt: "2026-12-01T00:00:00.000Z",
    });
  });
});

// ---------------------------------------------------------------------------
// #15 orphans and visibility
// ---------------------------------------------------------------------------

import { ChatRepo } from "../src/lib/chat";
import { ProgressService } from "../src/lib/progress";
import { ReadingRepo } from "../src/lib/readings";

async function sharedSetup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of ["ana@x.com", "ben@x.com"]) {
    await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at, display_name) VALUES (?, 'x', 'member', ?, ?)", args: [email, NOW.toISOString(), email.split("@")[0]] });
  }
  const decks = new DeckRepo(client);
  const groups = new GroupRepo(client);
  const group = await groups.createGroup("ana@x.com", { name: "G" });
  if (!group.ok) throw new Error(group.error);
  const gid = group.value.id;
  await groups.invite("ana@x.com", gid, "ben@x.com");
  const deck = await decks.createDeck("ana@x.com", { name: "D", mode: "esfr", articleMode: "definite" });
  await decks.addCards("ana@x.com", deck.id, [1, 2, 3, 4, 5, 6].map((i) => ({ text: `es${i}`, answer: `fr${i}` })));
  expect(await groups.shareDeck("ana@x.com", deck.id, gid, "view")).toMatchObject({ ok: true });
  await decks.setStudying("ben@x.com", deck.id, true);
  const cards = await decks.listCards("ben@x.com", deck.id);
  const due = new Date(NOW.getTime() + 3600_000).toISOString();
  for (const card of cards) {
    await client.execute({
      sql: "INSERT INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at) VALUES (?, ?, 'fwd', '{\"stability\":1}', ?, ?)",
      args: ["ben@x.com", card.id, due, due],
    });
  }
  return { client, decks, groups, gid, deck, progress: new ProgressService(client), readings: new ReadingRepo(client) };
}

describe("#15 no data of decks the user can no longer see", () => {
  it("progress and readings ignore a stale user_decks row after losing access", async () => {
    const { client, progress, readings, gid, deck } = await sharedSetup();
    const before = await progress.getProgress("ben@x.com", NOW);
    expect(before.mastery.learning).toBe(6);
    expect(await readings.deckOptions("ben@x.com")).toMatchObject([{ studied: 6, eligible: true }]);
    expect(before.forecast.reduce((a, d) => a + d.count, 0)).toBe(6);
    // Membership vanishes without the user_decks cleanup (old data / other code paths).
    await client.execute({ sql: "DELETE FROM group_members WHERE group_id = ? AND user_id = 'ben@x.com'", args: [gid] });
    const after = await progress.getProgress("ben@x.com", NOW);
    expect(after.mastery).toEqual({ fresh: 0, learning: 0, memorized: 0 });
    expect(after.forecast.reduce((a, d) => a + d.count, 0)).toBe(0);
    expect(await readings.deckOptions("ben@x.com")).toEqual([]);
    expect(await readings.create("ben@x.com", { deckId: deck.id })).toBe("no-deck");
  });

  it("leaving a group removes the studying rows of decks that are no longer shared with the member", async () => {
    const { client, groups, gid, deck } = await sharedSetup();
    expect(await groups.leave("ben@x.com", gid)).toMatchObject({ ok: true });
    const rows = await client.execute({ sql: "SELECT 1 FROM user_decks WHERE user_id = 'ben@x.com' AND deck_id = ?", args: [deck.id] });
    expect(rows.rows).toHaveLength(0);
  });

  it("keeps the studying row when another group still shares the deck", async () => {
    const { client, groups, gid, deck } = await sharedSetup();
    const other = await groups.createGroup("ana@x.com", { name: "H" });
    if (!other.ok) throw new Error(other.error);
    await groups.invite("ana@x.com", other.value.id, "ben@x.com");
    await groups.shareDeck("ana@x.com", deck.id, other.value.id, "view");
    await groups.leave("ben@x.com", gid);
    const rows = await client.execute({ sql: "SELECT 1 FROM user_decks WHERE user_id = 'ben@x.com' AND deck_id = ?", args: [deck.id] });
    expect(rows.rows).toHaveLength(1);
  });

  it("deleting a group removes every member's studying row of its decks", async () => {
    const { client, groups, gid, deck } = await sharedSetup();
    expect(await groups.deleteGroup("ana@x.com", gid)).toMatchObject({ ok: true });
    const rows = await client.execute({ sql: "SELECT 1 FROM user_decks WHERE deck_id = ? AND user_id <> 'ana@x.com'", args: [deck.id] });
    expect(rows.rows).toHaveLength(0);
  });

  it("deleting a deck removes its activity rows", async () => {
    const { client, decks, deck } = await sharedSetup();
    expect((await client.execute({ sql: "SELECT 1 FROM group_activity WHERE ref_id = ?", args: [deck.id] })).rows.length).toBeGreaterThan(0);
    await decks.deleteDeck("ana@x.com", deck.id);
    expect((await client.execute({ sql: "SELECT 1 FROM group_activity WHERE ref_id = ?", args: [deck.id] })).rows).toHaveLength(0);
  });

  it("the word of the day is posted again after it was deleted", async () => {
    const { client, gid } = await sharedSetup();
    const chat = new ChatRepo(client);
    const first = await chat.list("ana@x.com", gid);
    if (!first.ok) throw new Error("list failed");
    const word = first.value.find((m) => m.kind === "word");
    expect(word).toBeTruthy();
    await client.execute({ sql: "UPDATE group_messages SET deleted_at = ? WHERE id = ?", args: [new Date().toISOString(), word!.id] });
    const second = await chat.list("ana@x.com", gid);
    if (!second.ok) throw new Error("list failed");
    expect(second.value.some((m) => m.kind === "word")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// #28 day buckets for half-hour / 45-minute zones
// ---------------------------------------------------------------------------

describe("#28 local day buckets", () => {
  it.each([
    ["Asia/Kolkata", "2026-12-10T18:45:00.000Z", "2026-12-11"],
    ["Asia/Kolkata", "2026-12-10T18:15:00.000Z", "2026-12-10"],
    ["Asia/Kathmandu", "2026-12-10T18:20:00.000Z", "2026-12-11"],
    ["Asia/Kathmandu", "2026-12-10T18:10:00.000Z", "2026-12-10"],
    ["America/St_Johns", "2026-12-11T03:45:00.000Z", "2026-12-11"],
    ["America/St_Johns", "2026-12-11T03:15:00.000Z", "2026-12-10"],
  ])("%s: a review at %s counts on %s", async (zone, at, expectedDay) => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    await client.execute({
      sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at) VALUES ('r1', 'c', 'a@x.com', 'd', 3, ?)",
      args: [at],
    });
    const progress = new ProgressService(client);
    const result = await progress.getProgress("a@x.com", new Date("2026-12-11T12:00:00.000Z"), zone);
    const counted = result.heatmap.filter((d) => d.count > 0);
    expect(counted).toEqual([{ day: expectedDay, count: 1 }]);
  });
});

// ---------------------------------------------------------------------------
// #12 teacher search / #27 nicknames
// ---------------------------------------------------------------------------

import { ProfileRepo, isNicknameTaken } from "../src/lib/profiles";
import { underRequestLimit } from "../src/lib/request-limit";

describe("#12 teacher user search", () => {
  it("finds a user beyond the first 5000 and follows profile edits", async () => {
    const { client, groups, classes } = await groupsSetup(0);
    const rows = Array.from({ length: 6000 }, (_, i) => ({
      sql: "INSERT INTO users (email, password_hash, role, created_at, display_name) VALUES (?, 'x', 'member', ?, ?)",
      args: [`bulk${i}@x.com`, NOW.toISOString(), `Zed${String(i).padStart(4, "0")}`],
    }));
    await client.batch(rows, "write");
    void groups;
    const last = await classes.searchUsers(TEACHER, "zed5999");
    expect(last.ok && last.value.map((u) => u.email)).toEqual(["bulk5999@x.com"]);

    const profiles = new ProfileRepo(client);
    expect(await profiles.update("bulk5999@x.com", { displayName: "Ñandú Rápido" })).toBeNull();
    const renamed = await classes.searchUsers(TEACHER, "nandu rapido");
    expect(renamed.ok && renamed.value.map((u) => u.email)).toEqual(["bulk5999@x.com"]);
    const old = await classes.searchUsers(TEACHER, "zed5999");
    expect(old.ok && old.value).toEqual([]);
  });

  it("finds a real name set through the profile step", async () => {
    const { client, classes } = await groupsSetup(1);
    const profiles = new ProfileRepo(client);
    expect(await profiles.update("u0@x.com", { firstName: "Inés", lastName: "Gómez" })).toBeNull();
    const hit = await classes.searchUsers(TEACHER, "ines gomez");
    expect(hit.ok && hit.value.map((u) => u.email)).toEqual(["u0@x.com"]);
  });

  it("underRequestLimit is a per-user, per-minute cap", async () => {
    const client = createClient({ url: ":memory:" });
    const now = 1_800_000_000_000;
    const results: boolean[] = [];
    for (let i = 0; i < 5; i++) results.push(await underRequestLimit("a@x.com", "s", 3, now, client));
    expect(results).toEqual([true, true, true, false, false]);
    expect(await underRequestLimit("b@x.com", "s", 3, now, client)).toBe(true);
    expect(await underRequestLimit("a@x.com", "s", 3, now + 60_000, client)).toBe(true);
  });
});

describe("#27 nicknames", () => {
  it("two parallel saves of the same nickname cannot both win", async () => {
    const { client } = await groupsSetup(2);
    const profiles = new ProfileRepo(client);
    const results = await Promise.all([
      profiles.update("u0@x.com", { displayName: "Maria" }),
      profiles.update("u1@x.com", { displayName: "MARIA" }),
    ]);
    expect(results.filter((r) => r === null)).toHaveLength(1);
    const rows = await client.execute("SELECT COUNT(*) AS n FROM users WHERE display_name IN ('Maria', 'MARIA')");
    expect(Number(rows.rows[0].n)).toBe(1);
  });

  it("isNicknameTaken is case-insensitive and ignores the user's own name", async () => {
    const { client } = await groupsSetup(1);
    const profiles = new ProfileRepo(client);
    expect(await profiles.update("u0@x.com", { displayName: "Élodie" })).toBeNull();
    expect(await isNicknameTaken("élodie", "own@x.com", client)).toBe(true);
    expect(await isNicknameTaken("élodie", "u0@x.com", client)).toBe(false);
    // a legacy row without the folded key is still seen
    await client.execute("UPDATE users SET display_name = 'Legacy', nick_key = '', search_fold = '' WHERE email = 'own@x.com'");
    expect(await isNicknameTaken("LEGACY", "u0@x.com", client)).toBe(true);
  });

  it("getMany does not truncate at 200 people", async () => {
    const { client } = await groupsSetup(0);
    const emails = Array.from({ length: 250 }, (_, i) => `p${i}@x.com`);
    await client.batch(
      emails.map((email, i) => ({
        sql: "INSERT INTO users (email, password_hash, role, created_at, display_name) VALUES (?, 'x', 'member', ?, ?)",
        args: [email, NOW.toISOString(), `Name${i}`],
      })),
      "write",
    );
    const map = await new ProfileRepo(client).getMany(emails);
    expect(emails.filter((e, i) => map.get(e)?.displayName !== `Name${i}`)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// #1 lookup: result cache, single flight, bounded concurrency
// ---------------------------------------------------------------------------

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Kaikki, entryUrl, type Fetcher } from "../src/lib/kaikki";

const FIXTURE_DIR = fileURLToPath(new URL("./fixtures/kaikki/", import.meta.url));
const FIXTURES: Record<string, string> = {
  [entryUrl("fr", "fr", "bonjour")]: "fr_Francais_bonjour.jsonl",
  [entryUrl("es", "fr", "bonjour")]: "es_Frances_bonjour.jsonl",
  [entryUrl("es", "es", "hola")]: "es_Espanol_hola.jsonl",
};

function slowFetcher(delayMs = 5) {
  const state = { calls: 0, inFlight: 0, maxInFlight: 0 };
  const fetcher: Fetcher = async (url) => {
    state.calls++;
    state.inFlight++;
    state.maxInFlight = Math.max(state.maxInFlight, state.inFlight);
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    state.inFlight--;
    const name = FIXTURES[url];
    return name ? readFileSync(join(FIXTURE_DIR, name), "utf8") : null;
  };
  return { state, fetcher };
}

describe("#1 /api/lookup cost", () => {
  it("a repeated lookup is one cache read and no external fetch", async () => {
    const client = createClient({ url: ":memory:" });
    const { state, fetcher } = slowFetcher(0);
    const kaikki = new Kaikki(client, fetcher);
    const first = await kaikki.lookup("bonjour", "fres");
    const calls = state.calls;
    let statements = 0;
    const execute = client.execute.bind(client);
    client.execute = ((...a: Parameters<typeof execute>) => {
      statements++;
      return execute(...a);
    }) as typeof execute;
    const second = await new Kaikki(client, fetcher).lookup("bonjour", "fres");
    expect(second).toEqual(first);
    expect(state.calls).toBe(calls);
    expect(statements).toBeLessThanOrEqual(3); // schema probe + the one result read
  });

  it("identical in-flight lookups share one run", async () => {
    const baseline = slowFetcher();
    await new Kaikki(createClient({ url: ":memory:" }), baseline.fetcher).lookup("bonjour", "fres");
    const shared = slowFetcher();
    const kaikki = new Kaikki(createClient({ url: ":memory:" }), shared.fetcher);
    const results = await Promise.all(Array.from({ length: 6 }, () => kaikki.lookup("bonjour", "fres")));
    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
    expect(shared.state.calls).toBe(baseline.state.calls);
  });

  it("external fetches run at most 6 at a time", async () => {
    const { state, fetcher } = slowFetcher();
    await new Kaikki(createClient({ url: ":memory:" }), fetcher).lookup("bonjour", "fres");
    expect(state.calls).toBeGreaterThan(6);
    expect(state.maxInFlight).toBeLessThanOrEqual(6);
  });
});

// ---------------------------------------------------------------------------
// #11 emails stay private
// ---------------------------------------------------------------------------

import { runMemberBulk } from "../src/lib/bulk";
import { toPublicMessage } from "../src/lib/chat";
import { userKey } from "../src/lib/user-key";

describe("#11 member emails are not exposed", () => {
  it("a missing nickname never falls back to the email in members, activity, decks or ranking", async () => {
    const { client, groups, gid, deck } = await sharedSetup();
    await client.execute("UPDATE users SET display_name = ''");
    const members = await groups.listMembers("ben@x.com", gid);
    expect(members.every((m) => !m.displayName.includes("@"))).toBe(true);
    const activity = await groups.listActivity("ben@x.com", gid);
    expect(activity.every((a) => !a.displayName.includes("@"))).toBe(true);
    const shared = await groups.listGroupDecks("ben@x.com", gid);
    expect(shared.every((d) => !d.ownerName.includes("@"))).toBe(true);
    const ranking = await new ProgressService(client).groupRanking(gid);
    expect(ranking.every((r) => !r.displayName.includes("@"))).toBe(true);
    expect(deck.id).toBeTruthy();
  });

  it("chat messages go to the browser with an opaque author id", () => {
    const message = toPublicMessage({ id: "1", userId: "ben@x.com", body: "hi", kind: "text", refId: "", createdAt: "" });
    expect(message.userId).toBe(userKey("ben@x.com"));
    expect(JSON.stringify(message)).not.toContain("ben@x.com");
    expect(toPublicMessage({ id: "2", userId: "mots", body: "w", kind: "word", refId: "", createdAt: "" }).userId).toBe("mots");
  });

  it("the owner can remove a member by opaque key (single and bulk)", async () => {
    const { groups, gid, client } = await sharedSetup();
    const key = userKey("ben@x.com");
    expect(await groups.resolveMemberRefs(gid, [key, "ana@x.com", "nobody"])).toEqual(
      new Map([[key, "ben@x.com"], ["ana@x.com", "ana@x.com"], ["nobody", "nobody"]]),
    );
    const outcome = await runMemberBulk(groups, "ana@x.com", gid, { op: "remove", ids: [key] });
    expect(outcome).toMatchObject({ ok: true, result: { done: [key], skipped: [] } });
    const left = await client.execute({ sql: "SELECT 1 FROM group_members WHERE group_id = ? AND user_id = 'ben@x.com'", args: [gid] });
    expect(left.rows).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// #29 small fixes
// ---------------------------------------------------------------------------

import { BodyTooLargeError, readFormData } from "../src/lib/api";

describe("#29 small fixes", () => {
  it("challengeResults.rounds counts rounds, not the best number of correct answers", async () => {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    await client.execute("INSERT INTO users (email, password_hash, role, created_at) VALUES ('a@x.com', 'x', 'member', '2026-12-20T00:00:00.000Z')");
    for (const [id, correct, xp] of [["r1", 9, 50], ["r2", 7, 40]] as const) {
      await client.execute({
        sql: "INSERT INTO rounds (id, user_id, game_mode, challenge_id, started_at, ended_at, correct, xp) VALUES (?, 'a@x.com', 'mix', 'ch', 't', 't', ?, ?)",
        args: [id, correct, xp],
      });
    }
    const [row] = await new ProgressService(client).challengeResults("ch");
    expect(row).toMatchObject({ xp: 50, rounds: 2 });
  });

  it("readFormData parses small forms and rejects oversized bodies", async () => {
    const small = new Request("http://x/", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "email=a%40b.co&password=pw" });
    expect((await readFormData(small)).get("email")).toBe("a@b.co");
    const big = new Request("http://x/", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "a=" + "x".repeat(200_000) });
    await expect(readFormData(big)).rejects.toBeInstanceOf(BodyTooLargeError);
  });
});
