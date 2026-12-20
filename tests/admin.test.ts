import { createClient } from "@libsql/client";
import { describe, expect, it, vi } from "vitest";
import {
  actorFor,
  adminPost,
  canManage,
  canSetRole,
  isSuperuser,
  listAllowlist,
  listUsers,
  parseEmailList,
  recentLog,
  runAllowlist,
  runSettings,
  runUserAction,
  superuserEmail,
  userActionProblem,
  type Actor,
  type UserAction,
} from "../src/lib/admin";
import {
  DEFAULT_TTS_MONTHLY_CHARS,
  SETTING_DEFAULTS,
  getAppSettings,
  getTtsUsage,
  parseSettings,
  saveSettings,
  usageKey,
  validateSettingsPatch,
} from "../src/lib/app-settings";
import { processAuth } from "../src/lib/auth-flows";
import { ensureSchema } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { MemoryAuthStore, SqlAuthStore } from "../src/lib/store";
import { TtsError, getOrCreateAudio, handleAudioRequest, prepareText } from "../src/lib/tts";

const member: Actor = { email: "mia@x.com", role: "member", superuser: false };
const admin: Actor = { email: "ada@x.com", role: "admin", superuser: false };
const root: Actor = { email: "root@x.com", role: "member", superuser: true };
const ENV = { MOTS_SUPERUSER_EMAIL: "  Root@X.com " };

describe("parseEmailList", () => {
  it("splits on commas, semicolons, spaces and newlines, lowercases and dedupes", () => {
    const parsed = parseEmailList("Ana@X.com, luis@x.com;\n  ana@x.com\tpepe@x.com  ");
    expect(parsed.valid).toEqual(["ana@x.com", "luis@x.com", "pepe@x.com"]);
    expect(parsed.duplicates).toEqual(["ana@x.com"]);
    expect(parsed.invalid).toEqual([]);
  });

  it("reports invalid entries with a reason and strips <brackets>", () => {
    const parsed = parseEmailList(`<ok@x.com> nope, a@b, ${"a".repeat(260)}@x.com`);
    expect(parsed.valid).toEqual(["ok@x.com"]);
    expect(parsed.invalid.map((entry) => entry.reason)).toEqual(["format", "format", "long"]);
    expect(parsed.invalid[0].value).toBe("nope");
  });

  it("returns nothing for blank text", () => {
    expect(parseEmailList(" \n ,; ")).toEqual({ valid: [], invalid: [], duplicates: [] });
  });
});

describe("superuser from the environment", () => {
  it("trims and lowercases, never stored", () => {
    expect(superuserEmail(ENV)).toBe("root@x.com");
    expect(isSuperuser("ROOT@x.com", ENV)).toBe(true);
    expect(isSuperuser("other@x.com", ENV)).toBe(false);
    expect(actorFor("root@x.com", "member", ENV)).toEqual({ email: "root@x.com", role: "member", superuser: true });
  });

  it("unset or blank means nobody is superuser (admins still work)", () => {
    expect(superuserEmail({})).toBe("");
    expect(isSuperuser("", {})).toBe(false);
    expect(isSuperuser("root@x.com", { MOTS_SUPERUSER_EMAIL: "   " })).toBe(false);
    expect(canManage(actorFor("ada@x.com", "admin", {}))).toBe(true);
  });
});

describe("permissions", () => {
  it("canManage: admins and the superuser, not members or nobody", () => {
    expect(canManage(member)).toBe(false);
    expect(canManage(admin)).toBe(true);
    expect(canManage(root)).toBe(true);
    expect(canManage(null)).toBe(false);
    expect(canManage(undefined)).toBe(false);
  });

  it("canSetRole: the superuser only", () => {
    expect(canSetRole(member)).toBe(false);
    expect(canSetRole(admin)).toBe(false);
    expect(canSetRole(root)).toBe(true);
    expect(canSetRole(null)).toBe(false);
  });

  const plain = { email: "bea@x.com", role: "member" as const, superuser: false };
  const other = { email: "otto@x.com", role: "admin" as const, superuser: false };
  const top = { email: "root@x.com", role: "member" as const, superuser: true };
  const each: UserAction[] = ["block", "unblock", "sign-out", "reset-password"];

  it("a member can do nothing", () => {
    for (const action of [...each, "set-role" as const]) {
      expect(userActionProblem(member, plain, action)).toBe("forbidden");
    }
  });

  it("an admin manages plain members but not roles, other admins or the superuser", () => {
    for (const action of each) {
      expect(userActionProblem(admin, plain, action)).toBeNull();
      expect(userActionProblem(admin, other, action)).toBe("protected");
      expect(userActionProblem(admin, top, action)).toBe("protected");
    }
    expect(userActionProblem(admin, plain, "set-role")).toBe("forbidden");
    expect(userActionProblem(admin, admin, "block")).toBe("protected");
    expect(userActionProblem(admin, admin, "sign-out")).toBeNull();
  });

  it("the superuser does everything except block or demote themself", () => {
    for (const action of each) {
      expect(userActionProblem(root, plain, action)).toBeNull();
      expect(userActionProblem(root, other, action)).toBeNull();
    }
    expect(userActionProblem(root, plain, "set-role")).toBeNull();
    expect(userActionProblem(root, other, "set-role")).toBeNull();
    expect(userActionProblem(root, top, "block")).toBe("protected");
    expect(userActionProblem(root, top, "set-role")).toBe("protected");
    expect(userActionProblem(root, top, "reset-password")).toBeNull();
    expect(userActionProblem(root, top, "sign-out")).toBeNull();
  });
});

describe("blocked users", () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const session = (userId: string) => ({ tokenHash: `t-${userId}`, userId, createdAt: new Date().toISOString(), expiresAt: future });

  it("session lookup rejects (and forgets) the session of a blocked account — memory store", async () => {
    const store = new MemoryAuthStore();
    const base = { email: "bo@x.com", passwordHash: "h", role: "admin" as const, createdAt: new Date().toISOString() };
    await store.createUser(base);
    await store.createSession(session("bo@x.com"));
    expect((await store.getSession("t-bo@x.com"))?.role).toBe("admin");
    await store.deleteUser("bo@x.com");
    await store.createUser({ ...base, blockedAt: new Date().toISOString() });
    expect(await store.getSession("t-bo@x.com")).toBeNull();
    expect(await store.getSession("t-bo@x.com")).toBeNull();
  });

  it("session lookup rejects a blocked account — SQL store", async () => {
    const client = createClient({ url: ":memory:" });
    const store = new SqlAuthStore(client);
    await store.createUser({ email: "bo@x.com", passwordHash: "h", role: "member", createdAt: new Date().toISOString() });
    await store.createSession(session("bo@x.com"));
    expect((await store.getSession("t-bo@x.com"))?.role).toBe("member");
    await client.execute("UPDATE users SET blocked_at = '2026-01-01T00:00:00Z' WHERE email = 'bo@x.com'");
    expect(await store.getSession("t-bo@x.com")).toBeNull();
    expect((await client.execute("SELECT 1 FROM sessions")).rows).toHaveLength(0);
    expect((await store.getUser("bo@x.com"))?.blockedAt).toBe("2026-01-01T00:00:00Z");
  });

  it("login is refused with a neutral message and no session", async () => {
    const store = new MemoryAuthStore();
    store.addAllowed("bo@x.com");
    const password = "a-strong-enough-password";
    await store.createUser({ email: "bo@x.com", passwordHash: await hashPassword(password), role: "member", createdAt: "2026-01-01", blockedAt: "2026-02-01" });
    const right = await processAuth(store, { stage: "login", email: "bo@x.com", password });
    expect(right.kind).toBe("view");
    expect(right.kind === "view" && right.view.error).toBe("This account cannot sign in right now.");
    // A wrong password gets the usual message: nothing is revealed without the password.
    const wrong = await processAuth(store, { stage: "login", email: "bo@x.com", password: "not-the-password-xx" });
    expect(wrong.kind === "view" && wrong.view.error).toBe("Incorrect email or password.");
  });

  it("closed sign-ups answer like 'not on the list' and still let existing accounts in", async () => {
    const store = new MemoryAuthStore();
    store.addAllowed("new@x.com");
    store.addAllowed("old@x.com");
    const password = "a-strong-enough-password";
    await store.createUser({ email: "old@x.com", passwordHash: await hashPassword(password), role: "member", createdAt: "2026-01-01" });
    const closed = { signupsOpen: false };
    const fresh = await processAuth(store, { stage: "email", email: "new@x.com", password: "" }, closed);
    expect(fresh.kind === "view" && fresh.view.error).toBe("This email is not on the access list yet.");
    const direct = await processAuth(store, { stage: "register", email: "new@x.com", password, confirm: password }, closed);
    expect(direct.kind).toBe("view");
    expect(await store.getUser("new@x.com")).toBeNull();
    const existing = await processAuth(store, { stage: "login", email: "old@x.com", password }, closed);
    expect(existing.kind).toBe("authenticated");
    // Default (open) is unchanged.
    const open = await processAuth(store, { stage: "email", email: "new@x.com", password: "" });
    expect(open.kind === "view" && open.view.step).toBe("register");
  });
});

describe("app settings", () => {
  it("has defaults and falls back on junk", () => {
    expect(SETTING_DEFAULTS).toEqual({ signupsOpen: true, announcement: "", ttsEnabled: true, ttsMonthlyChars: 450_000 });
    expect(DEFAULT_TTS_MONTHLY_CHARS).toBe(450_000);
    expect(parseSettings({})).toEqual(SETTING_DEFAULTS);
    expect(parseSettings({ signups_open: "maybe", tts_monthly_chars: "-5", tts_enabled: "x" })).toEqual(SETTING_DEFAULTS);
    expect(parseSettings({ signups_open: "0", tts_enabled: "0", tts_monthly_chars: "1000", announcement: "Hola" })).toEqual({
      signupsOpen: false,
      announcement: "Hola",
      ttsEnabled: false,
      ttsMonthlyChars: 1000,
    });
  });

  it("validates updates: right types and ranges only", () => {
    expect(validateSettingsPatch({ signupsOpen: false, ttsMonthlyChars: 5000, announcement: "  a   b " })).toEqual({
      signups_open: "0",
      tts_monthly_chars: "5000",
      announcement: "a b",
    });
    expect(validateSettingsPatch({})).toBeNull();
    expect(validateSettingsPatch({ signupsOpen: "no" })).toBeNull();
    expect(validateSettingsPatch({ ttsMonthlyChars: -1 })).toBeNull();
    expect(validateSettingsPatch({ ttsMonthlyChars: 1.5 })).toBeNull();
    expect(validateSettingsPatch({ announcement: "x".repeat(281) })).toBeNull();
  });

  it("reads through a cache that a save invalidates", async () => {
    const client = createClient({ url: ":memory:" });
    expect(await getAppSettings(client)).toEqual(SETTING_DEFAULTS);
    await client.execute("INSERT INTO app_settings (key, value, updated_at, updated_by) VALUES ('announcement', 'late', 'now', 'sql')");
    expect((await getAppSettings(client)).announcement).toBe(""); // still cached
    await saveSettings(client, { announcement: "Hola", signups_open: "0" }, "ada@x.com");
    const after = await getAppSettings(client);
    expect(after.announcement).toBe("Hola");
    expect(after.signupsOpen).toBe(false);
    // The cache expires by itself for other server instances.
    await client.execute("UPDATE app_settings SET value = 'later' WHERE key = 'announcement'");
    expect((await getAppSettings(client, Date.now() + 31_000)).announcement).toBe("later");
  });
});

describe("TTS monthly cap and switch", () => {
  const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 1, 2, 3]);
  const env = { AZURE_SPEECH_KEY: "test-key-0123456789", AZURE_SPEECH_REGION: "westeurope" };
  const setup = () => {
    const client = createClient({ url: ":memory:" });
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(MP3, { status: 200 }));
    return { client, fetchMock, deps: { env, client, fetch: fetchMock, store: new MemoryAuthStore() } };
  };
  const june = Date.UTC(2026, 5, 10);
  const len = (text: string) => prepareText(text, "fr", "word", env).text.length;

  it("counts only new clips, stops synthesising at the cap, serves the cache, resets next month", async () => {
    const { client, fetchMock, deps } = setup();
    await saveSettings(client, { tts_monthly_chars: String(len("bonjour") + 3) }, "ada@x.com");

    await getOrCreateAudio("bonjour", "fr", { ...deps, now: () => june });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await getTtsUsage(client, june)).toBe(len("bonjour"));
    expect(usageKey(june)).toBe("tts_chars:2026-06");

    await expect(getOrCreateAudio("au revoir", "fr", { ...deps, now: () => june })).rejects.toMatchObject({ code: "quota" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await getTtsUsage(client, june)).toBe(len("bonjour")); // nothing counted for the refused clip

    const again = await getOrCreateAudio("bonjour", "fr", { ...deps, now: () => june });
    expect(again.cached).toBe(true); // cache hits are free and still served
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const july = Date.UTC(2026, 6, 1, 0, 0, 1);
    expect(await getTtsUsage(client, july)).toBe(0);
    await getOrCreateAudio("au revoir", "fr", { ...deps, now: () => july });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("answers 429 over the cap through the route, and 404 when switched off", async () => {
    const { client, deps } = setup();
    await saveSettings(client, { tts_monthly_chars: "0" }, "ada@x.com");
    const capped = await handleAudioRequest(new URLSearchParams({ lang: "fr", text: "bonjour" }), "ada@x.com", { ...deps, now: () => june });
    expect(capped.status).toBe(429);

    await saveSettings(client, { tts_enabled: "0" }, "ada@x.com");
    const off = await handleAudioRequest(new URLSearchParams({ lang: "fr", text: "bonjour" }), "ada@x.com", { ...deps, now: () => june });
    expect(off.status).toBe(404);
    const probe = await handleAudioRequest(new URLSearchParams({ probe: "1" }), "ada@x.com", { ...deps, now: () => june });
    expect(probe.status).toBe(404);
    expect(new TtsError("quota", "x").code).toBe("quota");
  });
});

describe("admin writes", () => {
  async function world() {
    const client = createClient({ url: ":memory:" });
    await ensureSchema(client);
    const hash = await hashPassword("old-password-123");
    const mk = (email: string, role = "member") =>
      client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, ?, ?, ?)", args: [email, hash, role, "2026-01-01"] });
    await mk("mia@x.com");
    await mk("bea@x.com");
    await mk("ada@x.com", "admin");
    await mk("otto@x.com", "admin");
    await mk("root@x.com");
    for (const email of ["bea@x.com", "otto@x.com"]) {
      await client.execute({ sql: "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", args: [`s-${email}`, email, "2026-01-01", "2099-01-01"] });
    }
    return client;
  }
  const actions = async (client: ReturnType<typeof createClient>) => (await recentLog(client)).map((row) => row.action);

  it("members get 403 on every write and nothing is logged", async () => {
    const client = await world();
    expect((await runAllowlist(client, member, { op: "add", emails: ["z@x.com"] }, ENV))).toMatchObject({ ok: false, status: 403 });
    expect((await runUserAction(client, member, { op: "block", email: "bea@x.com" }, ENV))).toMatchObject({ ok: false, status: 403 });
    expect((await runSettings(client, member, { signupsOpen: false }))).toMatchObject({ ok: false, status: 403 });
    expect(await recentLog(client)).toEqual([]);
    expect(await listAllowlist(client)).toEqual([]);
  });

  it("an admin adds pasted emails, removes some and undoes the removal; each write is logged", async () => {
    const client = await world();
    const added = await runAllowlist(client, admin, { op: "add", emails: ["Ana@x.com, luis@x.com\nbea@x.com nope"] }, ENV);
    expect(added).toMatchObject({ ok: true, result: { added: ["ana@x.com", "luis@x.com", "bea@x.com"], existing: [] } });
    const again = await runAllowlist(client, admin, { op: "add", emails: ["ana@x.com"] }, ENV);
    expect(again).toMatchObject({ ok: true, result: { added: [], existing: ["ana@x.com"] } });

    const list = await listAllowlist(client);
    expect(list.find((row) => row.email === "bea@x.com")?.registered).toBe(true);
    expect(list.find((row) => row.email === "ana@x.com")).toMatchObject({ registered: false, addedBy: "ada@x.com" });

    const removed = await runAllowlist(client, admin, { op: "remove", emails: ["ana@x.com", "ghost@x.com", "ada@x.com", "root@x.com"] }, ENV);
    expect(removed.ok && (removed.result.removed as { email: string }[]).map((r) => r.email)).toEqual(["ana@x.com"]);
    expect(removed.ok && removed.result.skipped).toEqual([
      { email: "ghost@x.com", reason: "missing" },
      { email: "ada@x.com", reason: "protected" },
      { email: "root@x.com", reason: "protected" },
    ]);

    const restored = await runAllowlist(client, admin, { op: "restore", items: removed.ok ? removed.result.removed : [] }, ENV);
    expect(restored).toMatchObject({ ok: true, result: { restored: ["ana@x.com"] } });
    expect((await listAllowlist(client)).map((r) => r.email)).toContain("ana@x.com");
    expect(await actions(client)).toEqual(["allowlist.restore", "allowlist.remove", "allowlist.add"]);
  });

  it("rejects more than 200 items and bad bodies", async () => {
    const client = await world();
    const many = Array.from({ length: 201 }, (_, i) => `u${i}@x.com`);
    expect(await runAllowlist(client, admin, { op: "add", emails: many }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runAllowlist(client, admin, { op: "remove", emails: many }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runAllowlist(client, admin, { op: "restore", items: many.map((email) => ({ email })) }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runAllowlist(client, admin, { op: "add", emails: ["nope"] }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runAllowlist(client, admin, { op: "explode" }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runUserAction(client, admin, { op: "block", email: "nobody@x.com" }, ENV)).toMatchObject({ ok: false, status: 404 });
  });

  it("an admin blocks (ending sessions) and unblocks a member; blocked users cannot sign in", async () => {
    const client = await world();
    expect(await runUserAction(client, admin, { op: "block", email: "bea@x.com" }, ENV)).toMatchObject({ ok: true });
    expect((await client.execute("SELECT 1 FROM sessions WHERE user_id = 'bea@x.com'")).rows).toHaveLength(0);
    const store = new SqlAuthStore(client);
    expect((await store.getUser("bea@x.com"))?.blockedAt).toBeTruthy();
    expect((await listUsers(client, ENV)).find((u) => u.email === "bea@x.com")?.blocked).toBe(true);
    expect(await runUserAction(client, admin, { op: "unblock", email: "bea@x.com" }, ENV)).toMatchObject({ ok: true });
    expect((await store.getUser("bea@x.com"))?.blockedAt).toBeNull();
    expect(await actions(client)).toEqual(["user.unblock", "user.block"]);
  });

  it("an admin cannot touch the superuser or other admins, nor change roles", async () => {
    const client = await world();
    for (const op of ["block", "sign-out", "reset-password"]) {
      expect(await runUserAction(client, admin, { op, email: "root@x.com" }, ENV)).toMatchObject({ ok: false, status: 403 });
      expect(await runUserAction(client, admin, { op, email: "otto@x.com" }, ENV)).toMatchObject({ ok: false, status: 403 });
    }
    expect(await runUserAction(client, admin, { op: "set-role", email: "bea@x.com", role: "admin" }, ENV)).toMatchObject({
      ok: false,
      status: 403,
      error: "Only the superuser can change roles.",
    });
    const role = (await client.execute("SELECT role FROM users WHERE email = 'bea@x.com'")).rows[0].role;
    expect(role).toBe("member");
    expect(await recentLog(client)).toEqual([]);
  });

  it("the superuser makes and unmakes admins but cannot block or demote themself", async () => {
    const client = await world();
    expect(await runUserAction(client, root, { op: "set-role", email: "bea@x.com", role: "admin" }, ENV)).toMatchObject({ ok: true, result: { role: "admin" } });
    expect(await runUserAction(client, root, { op: "set-role", email: "otto@x.com", role: "member" }, ENV)).toMatchObject({ ok: true });
    expect(await runUserAction(client, root, { op: "set-role", email: "bea@x.com", role: "owner" }, ENV)).toMatchObject({ ok: false, status: 400 });
    expect(await runUserAction(client, root, { op: "block", email: "root@x.com" }, ENV)).toMatchObject({ ok: false, status: 403 });
    expect(await runUserAction(client, root, { op: "set-role", email: "root@x.com", role: "admin" }, ENV)).toMatchObject({ ok: false, status: 403 });
    const roles = (await client.execute("SELECT email, role FROM users WHERE email IN ('bea@x.com','otto@x.com')")).rows.map((r) => `${r.email}:${r.role}`).sort();
    expect(roles).toEqual(["bea@x.com:admin", "otto@x.com:member"]);
  });

  it("reset-password sets a temporary password shown once, ends sessions and clears login failures", async () => {
    const client = await world();
    await client.execute("INSERT INTO login_attempts (key, count, expires_at) VALUES ('bea@x.com:123', 5, 99999999999)");
    await client.execute("INSERT INTO login_attempts (key, count, expires_at) VALUES ('bea@x.comx:1', 5, 99999999999)");
    const result = await runUserAction(client, admin, { op: "reset-password", email: "bea@x.com" }, ENV);
    expect(result.ok).toBe(true);
    const temporary = result.ok ? String(result.result.temporaryPassword) : "";
    expect(temporary).toMatch(/^[A-Za-z0-9]{16}$/);
    const hash = String((await client.execute("SELECT password_hash FROM users WHERE email = 'bea@x.com'")).rows[0].password_hash);
    expect(await verifyPassword(temporary, hash)).toBe(true);
    expect(await verifyPassword("old-password-123", hash)).toBe(false);
    expect(hash).not.toContain(temporary);
    expect((await client.execute("SELECT 1 FROM sessions WHERE user_id = 'bea@x.com'")).rows).toHaveLength(0);
    expect((await client.execute("SELECT key FROM login_attempts")).rows.map((r) => r.key)).toEqual(["bea@x.comx:1"]);
    const log = await recentLog(client);
    expect(log[0]).toMatchObject({ action: "user.reset-password", target: "bea@x.com", actor: "ada@x.com" });
    expect(JSON.stringify(log)).not.toContain(temporary);
  });

  it("settings updates are validated, stored and logged", async () => {
    const client = await world();
    expect(await runSettings(client, admin, { ttsMonthlyChars: "lots" })).toMatchObject({ ok: false, status: 400 });
    const ok = await runSettings(client, admin, { signupsOpen: false, announcement: "Hola" });
    expect(ok).toMatchObject({ ok: true, result: { settings: { signupsOpen: false, announcement: "Hola" }, ttsUsed: 0 } });
    expect((await recentLog(client))[0]).toMatchObject({ action: "settings.update", actor: "ada@x.com" });
  });
});

describe("adminPost route guard", () => {
  const route = adminPost(async () => ({ ok: true, result: { done: true } }));
  const call = (user: unknown, body: unknown = { op: "x" }, type = "application/json") =>
    route({
      request: new Request("http://localhost/api/admin/x", { method: "POST", headers: { "Content-Type": type }, body: JSON.stringify(body) }),
      locals: { user },
    } as never) as Promise<Response>;

  it("401 signed out, 403 for members, 400 for non-JSON, 200 for admins", async () => {
    expect((await call(undefined)).status).toBe(401);
    expect((await call({ email: "mia@x.com", role: "member", isSuperuser: false })).status).toBe(403);
    expect((await call({ email: "ada@x.com", role: "admin", isSuperuser: false }, {}, "text/plain")).status).toBe(400);
    expect((await call({ email: "ada@x.com", role: "admin", isSuperuser: false })).status).toBe(200);
  });
});
