import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { changePassword } from "../src/lib/change-password";
import { ensureSchema } from "../src/lib/db";
import { hashPassword, verifyPassword } from "../src/lib/password";
import { LOGIN_IP_MAX_POSTS, LOGIN_MAX_ATTEMPTS, loginIpBlocked } from "../src/lib/rate-limit";
import { SqlAuthStore } from "../src/lib/store";
import { getDict, translateMessage } from "../src/i18n";

vi.mock("astro:middleware", () => ({ defineMiddleware: (fn: unknown) => fn }));

const OLD = "old password 123";
const NEW = "new password 456";
const email = "ana@example.com";
const inAnHour = () => new Date(Date.now() + 3_600_000).toISOString();

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const store = new SqlAuthStore(client);
  await store.createUser({ email, passwordHash: await hashPassword(OLD), role: "member", createdAt: new Date().toISOString() });
  for (const tokenHash of ["here", "phone"]) {
    await store.createSession({ tokenHash, userId: email, createdAt: new Date().toISOString(), expiresAt: inAnHour() });
  }
  return { client, store };
}

describe("change password", () => {
  let ctx: Awaited<ReturnType<typeof setup>>;
  beforeEach(async () => {
    ctx = await setup();
  });
  const change = (over: object = {}) =>
    changePassword(ctx.client, ctx.store, { email, current: OLD, next: NEW, confirm: NEW, keepTokenHash: "here", ...over });

  it("sets the new password and ends every other session", async () => {
    await ctx.store.createSession({ tokenHash: "bob", userId: "bob@example.com", createdAt: "", expiresAt: inAnHour() });
    expect(await change()).toEqual({ ok: true });
    expect(await verifyPassword(NEW, (await ctx.store.getUser(email))!.passwordHash)).toBe(true);
    expect(await ctx.store.getSession("here")).not.toBeNull();
    expect(await ctx.store.getSession("phone")).toBeNull();
    expect(await ctx.store.getSession("bob")).not.toBeNull();
  });

  it("needs the right current password, a valid new one and a matching confirmation", async () => {
    expect(await change({ current: "wrong" })).toMatchObject({ ok: false, status: 400 });
    expect(await change({ next: "short", confirm: "short" })).toMatchObject({ ok: false, status: 400 });
    expect(await change({ confirm: "different one" })).toMatchObject({ ok: false, status: 400 });
    expect(await verifyPassword(OLD, (await ctx.store.getUser(email))!.passwordHash)).toBe(true);
    expect(await ctx.store.getSession("phone")).not.toBeNull();
  });

  it("limits guesses, even when the last one is right", async () => {
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) await change({ current: `wrong ${i}` });
    expect(await change()).toMatchObject({ ok: false, status: 429 });
  });

  it("has a Spanish message", () => {
    expect(translateMessage("The current password is not correct.", "es")).toBe("La contraseña actual no es correcta.");
  });
});

describe("sign-in housekeeping", () => {
  it("a sign-in deletes expired sessions and counters, and nothing else", async () => {
    const { client, store } = await setup();
    const past = new Date(Date.now() - 1000).toISOString();
    await client.execute({ sql: "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ('dead', ?, ?, ?)", args: [email, past, past] });
    await store.incrementLoginAttempts("old", 1);
    await store.incrementLoginAttempts("live", Math.floor(Date.now() / 1000) + 600);
    await store.createSession({ tokenHash: "new", userId: email, createdAt: past, expiresAt: inAnHour() });
    const hashes = (await client.execute("SELECT token_hash FROM sessions ORDER BY 1")).rows.map((r) => r.token_hash);
    expect(hashes).toEqual(["here", "new", "phone"]);
    expect((await client.execute("SELECT key FROM login_attempts")).rows.map((r) => r.key)).toEqual(["live"]);
  });

  it("limits sign-in posts per IP and per window; an unknown IP is not limited", async () => {
    const { client } = await setup();
    const now = 1_800_000_000_000;
    for (let i = 0; i < LOGIN_IP_MAX_POSTS; i++) expect(await loginIpBlocked(client, "1.2.3.4", now)).toBeNull();
    expect(await loginIpBlocked(client, "1.2.3.4", now)).toBeGreaterThan(0);
    expect(await loginIpBlocked(client, "5.6.7.8", now)).toBeNull();
    expect(await loginIpBlocked(client, "", now)).toBeNull();
    expect(await loginIpBlocked(client, "1.2.3.4", now + 15 * 60_000)).toBeNull();
  });
});

describe("middleware", () => {
  it("a malformed time zone cookie falls back instead of failing the page", async () => {
    const { onRequest } = (await import("../src/middleware")) as unknown as { onRequest: (c: unknown, n: () => Promise<Response>) => Promise<Response> };
    const { DEFAULT_TIME_ZONE } = await import("../src/lib/time");
    for (const [cookie, zone] of [["tz=%", DEFAULT_TIME_ZONE], ["tz=%25", DEFAULT_TIME_ZONE], ["tz=America%2FBogota", "America/Bogota"]]) {
      const locals: Record<string, unknown> = {};
      const request = new Request("http://localhost/login", { headers: { cookie } });
      const response = await onRequest({ request, locals }, async () => new Response("ok"));
      expect(response.status).toBe(200);
      expect(locals.timeZone).toBe(zone);
    }
  });
});

it("error pages have text in both languages", () => {
  for (const locale of ["es", "en"] as const) expect(Object.values(getDict(locale).status).every((s) => s.length > 5)).toBe(true);
});
