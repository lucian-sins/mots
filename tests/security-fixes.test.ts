import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BodyTooLargeError, MAX_BODY_BYTES, readBody, readCappedBytes } from "../src/lib/api";
import { ChallengeRepo } from "../src/lib/challenges";
import { ChatRepo } from "../src/lib/chat";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { limitAi } from "../src/lib/enrich";
import { GroupRepo } from "../src/lib/groups";
import { inviteAllowlistRemovable } from "../src/lib/member-rules";
import { ProgressService } from "../src/lib/progress";
import { cleanGameMode, cleanStartedAt, clampRoundCounters } from "../src/lib/round-rules";
import { safeLocalPath } from "../src/lib/safe-path";
import { safeReturn } from "../src/lib/forms";
import { StudyService, type RoundInput } from "../src/lib/study";
import { expectedUserMatches, idempotencyKey, userKey } from "../src/lib/user-key";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const OUTSIDER = "outsider@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [email, NOW.toISOString()],
    });
  }
  const decks = new DeckRepo(client);
  return {
    client,
    decks,
    groups: new GroupRepo(client),
    study: new StudyService(client, decks),
    progress: new ProgressService(client),
    challenges: new ChallengeRepo(client),
  };
}

const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/x", { method: "POST", body, headers });

// -- L1 ------------------------------------------------------------------------------------------

describe("L1: request body cap", () => {
  it("reads bodies under the limit (JSON and forms)", async () => {
    const json = await readBody(post('{"a":"b"}', { "content-type": "application/json" }));
    expect(json).toEqual({ isJson: true, data: { a: "b" } });
    const form = await readBody(post("a=1&b=%C3%A9", { "content-type": "application/x-www-form-urlencoded" }));
    expect(form).toEqual({ isJson: false, data: { a: "1", b: "é" } });
  });

  it("rejects a declared Content-Length over 1 MB before reading anything", async () => {
    const request = post("{}", { "content-type": "application/json", "content-length": String(MAX_BODY_BYTES + 1) });
    await expect(readBody(request)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("caps the stream when there is no (or a false) Content-Length", async () => {
    const big = JSON.stringify({ text: "x".repeat(MAX_BODY_BYTES + 10) });
    await expect(readBody(post(big, { "content-type": "application/json" }))).rejects.toBeInstanceOf(BodyTooLargeError);
    const lying = post(big, { "content-type": "application/json", "content-length": "10" });
    await expect(readCappedBytes(lying)).rejects.toBeInstanceOf(BodyTooLargeError);
    const form = post(`a=${"x".repeat(MAX_BODY_BYTES + 10)}`, { "content-type": "application/x-www-form-urlencoded" });
    await expect(readBody(form)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("lets a route ask for its own, larger limit (import)", async () => {
    const big = JSON.stringify({ tsv: "x".repeat(MAX_BODY_BYTES + 10) });
    const { data } = await readBody(post(big, { "content-type": "application/json" }), 2_000_000);
    expect((data.tsv as string).length).toBe(MAX_BODY_BYTES + 10);
  });

  it("does not touch the body of other content types", async () => {
    expect(await readBody(post("x".repeat(MAX_BODY_BYTES + 10), { "content-type": "text/plain" }))).toEqual({ isJson: false, data: {} });
  });
});

// -- L5 ------------------------------------------------------------------------------------------

describe("L5: return-address guard", () => {
  it("keeps local paths", () => {
    expect(safeLocalPath("/app/decks/abc?notice=ok#top", "/")).toBe("/app/decks/abc?notice=ok#top");
    expect(safeLocalPath("/", "/x")).toBe("/");
    expect(safeReturn("/app/groups", "/fallback")).toBe("/app/groups");
  });

  it("rejects backslashes, control characters, protocol-relative and absolute URLs", () => {
    for (const value of [
      "/\\evil.com",
      "/\\/evil.com",
      "\\\\evil.com",
      "//evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
      "/\r/evil.com",
      "/app\u0000",
      "https://evil.com",
      "javascript:alert(1)",
      "evil.com",
      "",
      42,
      null,
      undefined,
    ]) {
      expect(safeLocalPath(value, "/fallback")).toBe("/fallback");
      expect(safeReturn(value, "/fallback")).toBe("/fallback");
    }
  });
});

// -- H2 ------------------------------------------------------------------------------------------

describe("H2: replayed answers", () => {
  it("accepts a replay only for the account it was recorded for", () => {
    const key = userKey(ANA);
    expect(key).toMatch(/^[0-9a-f]{24}$/);
    expect(key).not.toContain("ana");
    expect(userKey(BEN)).not.toBe(key);
    expect(expectedUserMatches(post(null), key)).toBe(true); // a live request names nobody
    expect(expectedUserMatches(post(null, { "x-mots-expect-uid": key }), key)).toBe(true);
    expect(expectedUserMatches(post(null, { "x-mots-expect-uid": key }), userKey(BEN))).toBe(false);
    expect(expectedUserMatches(post(null, { "x-mots-expect-uid": key }), "")).toBe(false);
  });

  it("reads only well-formed idempotency keys", () => {
    expect(idempotencyKey(post(null, { "idempotency-key": "3F2504E0-4F89-11D3-9A0C-0305E82C3301" }))).toBe("3f2504e0-4f89-11d3-9a0c-0305e82c3301");
    expect(idempotencyKey(post(null, { "idempotency-key": "short" }))).toBe("");
    expect(idempotencyKey(post(null, { "idempotency-key": "x'; DROP TABLE" }))).toBe("");
    expect(idempotencyKey(post(null))).toBe("");
  });

  it("stores an answer with the same key once, however often it is sent", async () => {
    const { client, decks, study } = await setup();
    const deck = await decks.createDeck(ANA, { name: "Unité", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [{ text: "chat", answer: "gato" }]);
    const card = (await decks.listCards(ANA, deck.id))[0];
    const key = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";

    const first = await study.submitReview(ANA, card.id, 3, 900, NOW, { idemKey: key, xp: 10, roundId: "r1" });
    const second = await study.submitReview(ANA, card.id, 3, 900, NOW, { idemKey: key, xp: 10, roundId: "r1" });
    expect(first.ok && !("duplicate" in first)).toBe(true);
    expect(second).toMatchObject({ ok: true, duplicate: true });
    // Two copies at the same moment (message + sync + online): still one.
    const racing = await Promise.all([
      study.submitReview(ANA, card.id, 3, 900, NOW, { idemKey: "aaaaaaaa-0000-0000-0000-000000000002", xp: 10 }),
      study.submitReview(ANA, card.id, 3, 900, NOW, { idemKey: "aaaaaaaa-0000-0000-0000-000000000002", xp: 10 }),
    ]);
    expect(racing.every((r) => r.ok)).toBe(true);

    const logs = await client.execute("SELECT idem_key, xp FROM review_logs WHERE user_id = 'ana@example.com'");
    expect(logs.rows).toHaveLength(2);
    // Without a key every answer counts (practice, live answers).
    await study.submitReview(ANA, card.id, 3, 900, NOW);
    await study.submitReview(ANA, card.id, 3, 900, NOW);
    expect((await client.execute("SELECT 1 FROM review_logs")).rows).toHaveLength(4);
  });

  it("does not let one account's key block another's", async () => {
    const { client, decks, study } = await setup();
    const deck = await decks.createDeck(ANA, { name: "Unité", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [{ text: "chat", answer: "gato" }]);
    const card = (await decks.listCards(ANA, deck.id))[0];
    // Ben has no access to Ana's deck: his replay of the same key is a plain 404, not a "duplicate".
    const key = "3f2504e0-4f89-11d3-9a0c-0305e82c3301";
    await study.submitReview(ANA, card.id, 3, 900, NOW, { idemKey: key });
    const other = await study.submitReview(BEN, card.id, 3, 900, NOW, { idemKey: key });
    expect(other).toMatchObject({ ok: false, status: 404 });
  });
});

// -- M1 ------------------------------------------------------------------------------------------

describe("M1: enrichment", () => {
  it("counts AI calls against the daily limit and skips the AI when it is used up", async () => {
    const ai = vi.fn(async () => null);
    let left = 2;
    const guarded = limitAi(ai, async () => left-- > 0, () => true);
    await guarded("chat", "gato");
    await guarded("chien", "perro");
    await guarded("maison", "casa");
    expect(ai).toHaveBeenCalledTimes(2);
  });

  it("does not spend the limit when no AI is configured", async () => {
    const ai = vi.fn(async () => null);
    const allowed = vi.fn(async () => true);
    await limitAi(ai, allowed, () => false)("chat", "gato");
    expect(allowed).not.toHaveBeenCalled();
    expect(ai).not.toHaveBeenCalled();
  });
});

describe("M1: /api/decks/[id]/enrich", () => {
  const getDeck = vi.fn();
  const enrichDeck = vi.fn(async () => ({ processed: 1, remaining: 0 }));

  async function call(access: string | null) {
    vi.resetModules();
    getDeck.mockResolvedValue(access ? { id: "d1", access, mode: "fres" } : null);
    vi.doMock("../src/lib/decks", () => ({ getDeckRepo: () => ({ getDeck }) }));
    vi.doMock("../src/lib/enrich", () => ({ enrichDeck, enricherFor: () => ({}) }));
    const { POST } = await import("../src/pages/api/decks/[id]/enrich");
    const response = await POST({ locals: { user: { email: ANA } }, params: { id: "d1" } } as never);
    return response.status;
  }

  beforeEach(() => enrichDeck.mockClear());

  it("lets owners and editors enrich", async () => {
    expect(await call("owner")).toBe(200);
    expect(await call("edit")).toBe(200);
    expect(enrichDeck).toHaveBeenCalledTimes(2);
  });

  it("refuses view-only members and strangers without touching the cards", async () => {
    expect(await call("view")).toBe(403);
    expect(await call(null)).toBe(404);
    expect(enrichDeck).not.toHaveBeenCalled();
  });
});

// -- M3 ------------------------------------------------------------------------------------------

describe("M3: challenge results and 'hide my stats'", () => {
  it("leaves out members who hide their stats, like the ranking does", async () => {
    const { client, progress, groups, decks, challenges } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase", emoji: "🇫🇷" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await decks.createDeck(ANA, { name: "U", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [
      { text: "a", answer: "a1" },
      { text: "b", answer: "b1" },
      { text: "c", answer: "c1" },
    ]);
    await groups.shareDeck(ANA, deck.id, group.value.id, "view");
    const challenge = await challenges.create(ANA, group.value.id, "Reto");
    if (!challenge) throw new Error("challenge");
    const round = (id: string): RoundInput => ({
      id, deckId: "", gameMode: "mix", challengeId: challenge.id, startedAt: NOW.toISOString(),
      cards: 0, correct: 0, bestCombo: 0, newLearned: 0, genderErrors: 0,
    });
    await progress.saveRound(ANA, round("0000000000000001"), NOW);
    await progress.saveRound(BEN, round("0000000000000002"), NOW);
    expect((await progress.challengeResults(challenge.id)).map((r) => r.userId).sort()).toEqual([ANA, BEN]);

    await client.execute({ sql: "UPDATE users SET show_stats = 0 WHERE email = ?", args: [BEN] });
    expect((await progress.challengeResults(challenge.id)).map((r) => r.userId)).toEqual([ANA]);
    expect((await progress.groupRanking(group.value.id, NOW)).map((r) => r.userId)).toEqual([ANA]);
  });
});

// -- M4 / L9 -------------------------------------------------------------------------------------

describe("M4: access list after an invite goes away", () => {
  const invite = { invitedBy: ANA };
  const entry = { addedBy: ANA };

  it("rule: only the invite's own entry, for someone without an account or another invite", () => {
    expect(inviteAllowlistRemovable({ hasAccount: false, otherInvites: 0, entry, invite })).toBe(true);
    expect(inviteAllowlistRemovable({ hasAccount: true, otherInvites: 0, entry, invite })).toBe(false);
    expect(inviteAllowlistRemovable({ hasAccount: false, otherInvites: 1, entry, invite })).toBe(false);
    expect(inviteAllowlistRemovable({ hasAccount: false, otherInvites: 0, entry: null, invite })).toBe(false);
    // Added by somebody else (an admin): the invite only found it already there.
    expect(inviteAllowlistRemovable({ hasAccount: false, otherInvites: 0, entry: { addedBy: "admin@example.com" }, invite })).toBe(false);
  });

  async function invited() {
    const ctx = await setup();
    const group = await ctx.groups.createGroup(ANA, { name: "Clase", emoji: "🇫🇷" });
    if (!group.ok) throw new Error("group");
    const allowed = async (email = OUTSIDER) =>
      (await ctx.client.execute({ sql: "SELECT 1 FROM allowed_emails WHERE email = ?", args: [email] })).rows.length === 1;
    return { ...ctx, group: group.value, allowed };
  }

  it("cancelling an invite removes the address the invite added", async () => {
    const { groups, group, allowed } = await invited();
    await groups.invite(ANA, group.id, OUTSIDER);
    expect(await allowed()).toBe(true);
    await groups.cancelInvite(ANA, group.id, OUTSIDER);
    expect(await allowed()).toBe(false);
  });

  it("cancelling several invites does the same", async () => {
    const { groups, group, allowed } = await invited();
    await groups.invite(ANA, group.id, OUTSIDER);
    await groups.invite(ANA, group.id, "second@example.com");
    const result = await groups.cancelInvites(ANA, group.id, [OUTSIDER, "second@example.com"]);
    expect(result.ok && result.value.done).toHaveLength(2);
    expect(await allowed()).toBe(false);
    expect(await allowed("second@example.com")).toBe(false);
  });

  it("keeps an address an admin put on the list", async () => {
    const { client, groups, group, allowed } = await invited();
    await client.execute({
      sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
      args: [OUTSIDER, "2026-01-01T00:00:00.000Z", "admin@example.com"],
    });
    await groups.invite(ANA, group.id, OUTSIDER);
    await groups.cancelInvite(ANA, group.id, OUTSIDER);
    expect(await allowed()).toBe(true);
  });

  it("keeps the address while another group still has the person invited", async () => {
    const { groups, group, allowed } = await invited();
    const other = await groups.createGroup(ANA, { name: "Otra", emoji: "🇪🇸" });
    if (!other.ok) throw new Error("group");
    await groups.invite(ANA, group.id, OUTSIDER);
    await groups.invite(ANA, other.value.id, OUTSIDER);
    await groups.cancelInvite(ANA, group.id, OUTSIDER);
    expect(await allowed()).toBe(true);
    // The last invite goes: nobody needs the entry any more.
    await groups.cancelInvite(ANA, other.value.id, OUTSIDER);
    expect(await allowed()).toBe(false);
  });

  it("keeps the address of someone who has an account", async () => {
    const { client, groups, group, allowed } = await invited();
    await groups.invite(ANA, group.id, OUTSIDER);
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [OUTSIDER, NOW.toISOString()],
    });
    await groups.cancelInvite(ANA, group.id, OUTSIDER);
    expect(await allowed()).toBe(true);
  });

  it("deleting the group releases its pending invitees too", async () => {
    const { groups, group, allowed } = await invited();
    await groups.invite(ANA, group.id, OUTSIDER);
    expect((await groups.deleteGroup(ANA, group.id)).ok).toBe(true);
    expect(await allowed()).toBe(false);
  });
});

describe("L9: deleting a group", () => {
  it("also deletes its chat messages and challenges", async () => {
    const { client, groups, decks, challenges } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase", emoji: "🇫🇷" });
    if (!group.ok) throw new Error("group");
    const other = await groups.createGroup(ANA, { name: "Otra", emoji: "🇪🇸" });
    if (!other.ok) throw new Error("group");
    const deck = await decks.createDeck(ANA, { name: "U", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [
      { text: "a", answer: "a1" },
      { text: "b", answer: "b1" },
      { text: "c", answer: "c1" },
    ]);
    for (const g of [group.value, other.value]) {
      await groups.shareDeck(ANA, deck.id, g.id, "view");
      expect(await challenges.create(ANA, g.id, "Reto")).not.toBeNull();
      expect((await new ChatRepo(client).post(ANA, g.id, "hola")).ok).toBe(true);
    }
    const count = async (table: string, id: string) =>
      Number((await client.execute({ sql: `SELECT COUNT(*) AS n FROM ${table} WHERE group_id = ?`, args: [id] })).rows[0].n);
    expect(await count("group_messages", group.value.id)).toBe(1);

    expect((await groups.deleteGroup(ANA, group.value.id)).ok).toBe(true);
    expect(await count("group_messages", group.value.id)).toBe(0);
    expect(await count("group_challenges", group.value.id)).toBe(0);
    // Other groups are untouched.
    expect(await count("group_messages", other.value.id)).toBe(1);
    expect(await count("group_challenges", other.value.id)).toBe(1);
  });
});

// -- M7 / M2 -------------------------------------------------------------------------------------

describe("M7: rounds", () => {
  const base: RoundInput = {
    id: "0000000000000001", deckId: "", gameMode: "mix", challengeId: "", startedAt: NOW.toISOString(),
    cards: 900, correct: 900, bestCombo: 900, newLearned: 900, genderErrors: 900,
  };

  it("clamps counters to the answers that were logged", () => {
    expect(clampRoundCounters(base, 12)).toMatchObject({ cards: 12, correct: 12, bestCombo: 12, newLearned: 12, genderErrors: 12 });
    expect(clampRoundCounters({ ...base, cards: 10, correct: 20, bestCombo: 3 }, 50)).toMatchObject({ cards: 10, correct: 10, bestCombo: 3 });
    expect(clampRoundCounters(base, 0)).toMatchObject({ cards: 0, correct: 0 });
    expect(clampRoundCounters(base, 99999).cards).toBe(900);
  });

  it("cleans the game mode and the start time", () => {
    expect(cleanGameMode("survival")).toBe("survival");
    expect(cleanGameMode("x".repeat(40))).toBe("mix");
    expect(cleanGameMode("a b;--")).toBe("mix");
    expect(cleanGameMode("")).toBe("mix");
    expect(cleanStartedAt("2026-12-20T09:00:00.000Z", NOW)).toBe("2026-12-20T09:00:00.000Z");
    expect(cleanStartedAt("nonsense", NOW)).toBe(NOW.toISOString());
    expect(cleanStartedAt("2099-01-01T00:00:00.000Z", NOW)).toBe(NOW.toISOString());
    expect(cleanStartedAt("2020-01-01T00:00:00.000Z", NOW)).toBe(NOW.toISOString());
  });

  it("saves counters no larger than the logged answers, with XP from the log", async () => {
    const { client, decks, study, progress } = await setup();
    const deck = await decks.createDeck(ANA, { name: "U", mode: "fres", articleMode: "definite" });
    await decks.addCards(ANA, deck.id, [{ text: "a", answer: "a1" }, { text: "b", answer: "b1" }]);
    for (const card of await decks.listCards(ANA, deck.id)) {
      await study.submitReview(ANA, card.id, 3, 500, NOW, { roundId: base.id, xp: 10, gameMode: "choice" });
    }
    const result = await progress.saveRound(ANA, base, NOW);
    expect(result.xp).toBe(20);
    const row = (await client.execute("SELECT cards, correct, best_combo, xp FROM rounds")).rows[0];
    expect([row.cards, row.correct, row.best_combo, row.xp].map(Number)).toEqual([2, 2, 2, 20]);
  });

  it("never overwrites a round that belongs to another user", async () => {
    const { client, progress } = await setup();
    await progress.saveRound(ANA, { ...base, challengeId: "ch1", gameMode: "survival" }, NOW);
    await progress.saveRound(BEN, { ...base, challengeId: "ch-evil", gameMode: "flip" }, NOW);
    const rows = (await client.execute("SELECT user_id, challenge_id, game_mode FROM rounds")).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: ANA, challenge_id: "ch1", game_mode: "survival" });
    // The owner can still save it again (replayed offline round).
    await progress.saveRound(ANA, { ...base, challengeId: "ch1", gameMode: "mix" }, NOW);
    expect((await client.execute("SELECT game_mode FROM rounds")).rows[0].game_mode).toBe("mix");
  });
});

describe("M7: /api/rounds", () => {
  const saveRound = vi.fn(async () => ({ xp: 0 }));
  const getDeck = vi.fn();
  const getChallenge = vi.fn();
  const underLimit = vi.fn(async () => true);

  async function call(data: Record<string, unknown>, headers: Record<string, string> = {}) {
    vi.resetModules();
    vi.doMock("../src/lib/progress", () => ({ getProgress: () => ({ saveRound }) }));
    vi.doMock("../src/lib/decks", () => ({ getDeckRepo: () => ({ getDeck }) }));
    vi.doMock("../src/lib/challenges", () => ({ getChallenges: () => ({ get: getChallenge }) }));
    vi.doMock("../src/lib/request-limit", () => ({ underRequestLimit: underLimit }));
    const { POST } = await import("../src/pages/api/rounds");
    const request = new Request("http://localhost/api/rounds", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(data),
    });
    const response = await POST({ request, locals: { user: { email: ANA }, userKey: userKey(ANA), timeZone: "UTC" } } as never);
    return response.status;
  }
  const good = { id: "0000000000000001", cards: 3, correct: 2 };

  beforeEach(() => {
    saveRound.mockClear();
    getDeck.mockReset().mockResolvedValue({ id: "d1" });
    getChallenge.mockReset().mockResolvedValue({ id: "c1" });
    underLimit.mockReset().mockResolvedValue(true);
  });

  it("saves a round for a deck and challenge the user can see", async () => {
    expect(await call({ ...good, deckId: "d1", challengeId: "c1" })).toBe(200);
    expect(await call(good)).toBe(200);
    expect(saveRound).toHaveBeenCalledTimes(2);
  });

  it("refuses decks and challenges the user has no access to", async () => {
    getDeck.mockResolvedValue(null);
    expect(await call({ ...good, deckId: "someone-elses" })).toBe(404);
    getChallenge.mockResolvedValue(null);
    expect(await call({ ...good, challengeId: "other-group" })).toBe(404);
    expect(saveRound).not.toHaveBeenCalled();
  });

  it("is rate limited and ignores replays recorded for another account", async () => {
    underLimit.mockResolvedValue(false);
    expect(await call(good)).toBe(429);
    underLimit.mockResolvedValue(true);
    expect(await call(good, { "x-mots-expect-uid": userKey(BEN) })).toBe(409);
    expect(saveRound).not.toHaveBeenCalled();
  });
});

describe("M7: /api/study/review", () => {
  const submitReview = vi.fn(async (..._args: unknown[]) => ({ ok: true, due: "", scheduledDays: 0, state: 0, counted: true }));
  const underLimit = vi.fn(async () => true);

  async function call(headers: Record<string, string> = {}) {
    vi.resetModules();
    vi.doMock("../src/lib/study", () => ({ getStudy: () => ({ submitAnswer: submitReview }) }));
    vi.doMock("../src/lib/request-limit", () => ({ underRequestLimit: underLimit }));
    const { POST } = await import("../src/pages/api/study/review");
    const request = new Request("http://localhost/api/study/review", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ cardId: "c1", rating: 3 }),
    });
    const response = await POST({ request, locals: { user: { email: ANA }, userKey: userKey(ANA) } } as never);
    return response.status;
  }

  beforeEach(() => {
    submitReview.mockClear();
    underLimit.mockReset().mockResolvedValue(true);
  });

  it("passes the idempotency key on", async () => {
    expect(await call({ "idempotency-key": "3f2504e0-4f89-11d3-9a0c-0305e82c3301" })).toBe(200);
    expect(submitReview.mock.calls[0][1]).toMatchObject({ idemKey: "3f2504e0-4f89-11d3-9a0c-0305e82c3301" });
  });

  it("is rate limited and refuses answers recorded for another account", async () => {
    underLimit.mockResolvedValue(false);
    expect(await call()).toBe(429);
    underLimit.mockResolvedValue(true);
    expect(await call({ "x-mots-expect-uid": userKey(BEN) })).toBe(409);
    expect(submitReview).not.toHaveBeenCalled();
  });
});

// -- H1 ------------------------------------------------------------------------------------------

describe("H1: logout", () => {
  it("asks the browser to clear its cache and all site storage", async () => {
    vi.resetModules();
    const { POST } = await import("../src/pages/logout");
    const request = new Request("http://localhost:4321/logout", { method: "POST" });
    const response = await POST({ request, cookies: { delete: () => undefined } } as never);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("/login");
    const header = response.headers.get("clear-site-data") ?? "";
    expect(header).toContain('"cache"');
    expect(header).toContain('"storage"');
  });
});
