import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { actorFor, adminPost } from "../src/lib/admin";
import { runSignupLinks, readSignupLinks } from "../src/lib/admin-signups";
import { anyPass, processAuth, type AuthResult, type BlockedReason, type RegisterPass } from "../src/lib/auth-flows";
import { APP_URL } from "../src/lib/config";
import { ensureSchema } from "../src/lib/db";
import { SqlAuthStore } from "../src/lib/store";
import {
  SIGNUP_COOKIE,
  SIGNUP_LINK_LOOKUPS_PER_HOUR,
  consumeSignupLink,
  createSignupLink,
  findUsableLink,
  hashLinkToken,
  linkStatus,
  listSignupLinks,
  openSignupLink,
  revokeSignupLink,
  signupLinkPass,
  signupLinkUrl,
} from "../src/lib/signup-links";
import { hashPassword } from "../src/lib/password";

const NOT_LISTED = "This email is not on the access list yet.";
const PASSWORD = "a-strong-enough-password";
const HOUR = 3_600_000;

let client: Client;
let store: SqlAuthStore;
const now = new Date("2026-12-22T12:00:00.000Z");

beforeEach(async () => {
  client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  store = new SqlAuthStore(client);
});

const mk = (over: Partial<{ label: string; expiresAt: string | null; maxUses: number | null }> = {}) =>
  createSignupLink(client, { label: "Workshop", createdBy: "root@x.com", expiresAt: null, maxUses: null, ...over }, now);

const errorOf = (result: AuthResult) => (result.kind === "view" ? result.view.error : "");
const register = (email: string, pass: RegisterPass | undefined, extra: { signupsOpen?: boolean; onBlocked?: (e: string, r: BlockedReason) => void } = {}) =>
  processAuth(store, { stage: "register", email, password: PASSWORD, confirm: PASSWORD }, { signupsOpen: false, registerPass: pass, ...extra });
const usesOf = async (id: string) => Number((await client.execute({ sql: "SELECT uses FROM signup_links WHERE id = ?", args: [id] })).rows[0]!.uses);

describe("signup links: storage", () => {
  it("stores only the SHA-256 of the token and builds the URL from APP_URL", async () => {
    const { link, token } = await mk();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const row = (await client.execute({ sql: "SELECT * FROM signup_links WHERE id = ?", args: [link.id] })).rows[0]!;
    expect(row.token_hash).toBe(hashLinkToken(token));
    expect(row.token_hash).not.toBe(token);
    expect(JSON.stringify(Object.values(row))).not.toContain(token);
    expect(signupLinkUrl(token)).toBe(`${APP_URL}/register/${token}`);
    // the list never carries the token or its hash
    const listed = JSON.stringify(await listSignupLinks(client, now));
    expect(listed).not.toContain(token);
    expect(listed).not.toContain(hashLinkToken(token));
  });

  it("reports active / expired / revoked / used-up", async () => {
    const base = { expiresAt: null, maxUses: null, uses: 0, revokedAt: null };
    expect(linkStatus(base, now)).toBe("active");
    expect(linkStatus({ ...base, expiresAt: new Date(now.getTime() - 1).toISOString() }, now)).toBe("expired");
    expect(linkStatus({ ...base, expiresAt: new Date(now.getTime() + 1000).toISOString() }, now)).toBe("active");
    expect(linkStatus({ ...base, maxUses: 2, uses: 2 }, now)).toBe("used-up");
    expect(linkStatus({ ...base, maxUses: 2, uses: 1 }, now)).toBe("active");
    expect(linkStatus({ ...base, revokedAt: now.toISOString(), expiresAt: new Date(now.getTime() - 1).toISOString() }, now)).toBe("revoked");
  });

  it("consume enforces expiry, revocation and max uses; junk tokens never reach the database", async () => {
    const { link, token } = await mk({ maxUses: 2 });
    expect(await consumeSignupLink(client, token, now)).toBe(true);
    expect(await consumeSignupLink(client, token, now)).toBe(true);
    expect(await consumeSignupLink(client, token, now)).toBe(false);
    expect(await usesOf(link.id)).toBe(2);
    expect(await consumeSignupLink(client, "short", now)).toBe(false);
    expect(await findUsableLink(client, "x".repeat(43), now)).toBeNull();
    const timed = await mk({ expiresAt: new Date(now.getTime() + HOUR).toISOString() });
    expect(await findUsableLink(client, timed.token, now)).not.toBeNull();
    expect(await findUsableLink(client, timed.token, new Date(now.getTime() + HOUR))).toBeNull();
  });

  it("max_uses holds under two parallel consumes", async () => {
    const { link, token } = await mk({ maxUses: 1 });
    const results = await Promise.all([consumeSignupLink(client, token, now), consumeSignupLink(client, token, now)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await usesOf(link.id)).toBe(1);
  });
});

describe("signup links in processAuth", () => {
  it("lets a non-listed email register with sign-ups closed, takes one use and lists the email", async () => {
    const { link, token } = await mk();
    const pass = signupLinkPass(client, token, now);
    const first = await processAuth(store, { stage: "email", email: "New@Example.com", password: "" }, { signupsOpen: false, registerPass: pass });
    expect(first.kind === "view" && first.view.step).toBe("register");
    const result = await register("new@example.com", pass);
    expect(result.kind).toBe("authenticated");
    expect(await store.getUser("new@example.com")).not.toBeNull();
    expect(await store.isAllowed("new@example.com")).toBe(true);
    expect(await usesOf(link.id)).toBe(1);
  });

  it("works with sign-ups open too, and never applies to an email that already has an account", async () => {
    const { token } = await mk();
    const pass = signupLinkPass(client, token, now);
    expect((await register("open@example.com", pass, { signupsOpen: true })).kind).toBe("authenticated");
    await store.createUser({ email: "old@example.com", passwordHash: await hashPassword(PASSWORD), role: "member", createdAt: now.toISOString() });
    // has an account but is not on the list: still refused (a pass is only for emails without an account)
    expect(errorOf(await processAuth(store, { stage: "email", email: "old@example.com", password: "" }, { registerPass: pass }))).toBe(NOT_LISTED);
  });

  it.each([
    ["expired", { expiresAt: new Date(now.getTime() - 1000).toISOString() }],
    ["used up", { maxUses: 1 }],
  ])("a %s link does not let a stranger register", async (_name, over) => {
    const { link, token } = await mk(over);
    if ("maxUses" in over) await consumeSignupLink(client, token, now);
    const pass = signupLinkPass(client, token, now);
    const seen: [string, BlockedReason][] = [];
    const result = await register("late@example.com", pass, { onBlocked: (e, r) => void seen.push([e, r]) });
    expect(errorOf(result)).toBe(NOT_LISTED);
    expect(await store.getUser("late@example.com")).toBeNull();
    expect(seen).toEqual([["late@example.com", "link-invalid"]]);
    expect(await usesOf(link.id)).toBe("maxUses" in over ? 1 : 0);
  });

  it("a revoked link stops working at once, even for someone already holding the cookie", async () => {
    const { link, token } = await mk();
    const pass = signupLinkPass(client, token, now);
    expect((await processAuth(store, { stage: "email", email: "r@example.com", password: "" }, { signupsOpen: false, registerPass: pass })).kind).toBe("view");
    await revokeSignupLink(client, link.id, now);
    const seen: BlockedReason[] = [];
    expect(errorOf(await register("r@example.com", pass, { onBlocked: (_e, r) => void seen.push(r) }))).toBe(NOT_LISTED);
    expect(seen).toEqual(["link-invalid"]);
    expect(await store.getUser("r@example.com")).toBeNull();
  });

  it("fails neutrally when the link runs out between the check and the use", async () => {
    const { token } = await mk({ maxUses: 1 });
    const real = signupLinkPass(client, token, now);
    // allows() still says yes (a stale read), granted() then finds no use left
    const racing: RegisterPass = { ...real, allows: async () => true, granted: async (email) => (await consumeSignupLink(client, token, now), real.granted!(email)) };
    const seen: BlockedReason[] = [];
    const result = await register("race@example.com", racing, { onBlocked: (_e, r) => void seen.push(r) });
    expect(errorOf(result)).toBe(NOT_LISTED);
    expect(await store.getUser("race@example.com")).toBeNull();
    expect(await store.isAllowed("race@example.com")).toBe(false);
    expect(seen).toEqual(["link-invalid"]);
  });

  it("with max_uses 1, two parallel registrations create exactly one account", async () => {
    const { link, token } = await mk({ maxUses: 1 });
    const pass = signupLinkPass(client, token, now);
    const [a, b] = await Promise.all([register("a@example.com", pass), register("b@example.com", pass)]);
    expect([a.kind, b.kind].sort()).toEqual(["authenticated", "view"]);
    expect(await usesOf(link.id)).toBe(1);
    const accounts = (await client.execute("SELECT COUNT(*) AS n FROM users")).rows[0]!.n;
    expect(Number(accounts)).toBe(1);
  });

  it("checks both passes when both cookies exist (class join and registration link)", async () => {
    const { link, token } = await mk();
    const classPass: RegisterPass = { allows: async (e) => e === "student@example.com" };
    const both = anyPass(classPass, signupLinkPass(client, token, now));
    expect((await register("student@example.com", both)).kind).toBe("authenticated");
    // the class pass accepted: the link was not spent
    expect(await usesOf(link.id)).toBe(0);
    expect((await register("guest@example.com", both)).kind).toBe("authenticated");
    expect(await usesOf(link.id)).toBe(1);
    const dead = anyPass(classPass, { allows: async () => false, rejected: async () => true });
    expect(await dead.rejected!()).toBe(true);
    expect(await anyPass(classPass).rejected!()).toBe(false);
  });
});

describe("onBlocked", () => {
  const seen = () => {
    const calls: [string, BlockedReason][] = [];
    return { calls, onBlocked: (e: string, r: BlockedReason) => void calls.push([e, r]) };
  };

  it("reports not-allowed for an unlisted email, whatever the stage", async () => {
    for (const stage of ["email", "register", "login"] as const) {
      const s = seen();
      const result = await processAuth(store, { stage, email: "Nobody@Example.com", password: PASSWORD, confirm: PASSWORD }, { signupsOpen: true, onBlocked: s.onBlocked });
      expect(errorOf(result)).toBe(NOT_LISTED);
      expect(s.calls).toEqual([["nobody@example.com", "not-allowed"]]);
    }
  });

  it("reports signups-closed for a listed email without an account", async () => {
    await client.execute({ sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)", args: ["listed@example.com", now.toISOString(), "t"] });
    for (const stage of ["email", "register"] as const) {
      const s = seen();
      const result = await processAuth(store, { stage, email: "listed@example.com", password: PASSWORD, confirm: PASSWORD }, { signupsOpen: false, onBlocked: s.onBlocked });
      expect(errorOf(result)).toBe(NOT_LISTED);
      expect(s.calls).toEqual([["listed@example.com", "signups-closed"]]);
    }
  });

  it("is never called for an email with an account, and the visible answer is identical either way", async () => {
    await store.createUser({ email: "acct@example.com", passwordHash: await hashPassword(PASSWORD), role: "member", createdAt: now.toISOString() });
    const s = seen();
    // an account that is not on the list (removed from it)
    const withCb = await processAuth(store, { stage: "email", email: "acct@example.com", password: "" }, { onBlocked: s.onBlocked });
    const without = await processAuth(store, { stage: "email", email: "acct@example.com", password: "" }, {});
    expect(withCb).toEqual(without);
    // wrong password on a listed account
    await client.execute({ sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)", args: ["acct@example.com", now.toISOString(), "t"] });
    const wrong = await processAuth(store, { stage: "login", email: "acct@example.com", password: "not the password" }, { onBlocked: s.onBlocked });
    expect(errorOf(wrong)).toBe("Incorrect email or password.");
    expect(s.calls).toEqual([]);
  });

  it("gives the same visible answer for every reason, and survives a failing callback", async () => {
    const plain = await processAuth(store, { stage: "email", email: "x@example.com", password: "" }, { signupsOpen: true });
    const failing = await processAuth(store, { stage: "email", email: "x@example.com", password: "" }, { signupsOpen: true, onBlocked: () => Promise.reject(new Error("db down")) });
    expect(failing).toEqual(plain);
    expect(errorOf(failing)).toBe(NOT_LISTED);
  });
});

describe("/register/<token>", () => {
  it("a usable link answers with a cookie and a clean redirect, and uses nothing up", async () => {
    const { link, token } = await mk({ maxUses: 1 });
    const outcome = await openSignupLink(client, token, "203.0.113.1", now);
    expect(outcome.kind).toBe("ok");
    if (outcome.kind !== "ok") return;
    expect(outcome.cookie).toEqual({ name: SIGNUP_COOKIE, value: token, maxAge: 3600 });
    expect(outcome.location).toBe("/login");
    expect(outcome.location).not.toContain(token);
    expect(await usesOf(link.id)).toBe(0);
  });

  it("an unknown, malformed, expired, revoked or used-up link is the same neutral answer", async () => {
    const expired = await mk({ expiresAt: new Date(now.getTime() - 1000).toISOString() });
    const revoked = await mk();
    await revokeSignupLink(client, revoked.link.id, now);
    const usedUp = await mk({ maxUses: 1 });
    await consumeSignupLink(client, usedUp.token, now);
    for (const token of ["nonsense", "A".repeat(43), "", undefined, expired.token, revoked.token, usedUp.token]) {
      expect(await openSignupLink(client, token, "", now)).toEqual({ kind: "invalid" });
    }
  });

  it("rate limits lookups per IP", async () => {
    for (let i = 0; i < SIGNUP_LINK_LOOKUPS_PER_HOUR; i++) {
      expect((await openSignupLink(client, "nonsense", "198.51.100.7", now)).kind).toBe("invalid");
    }
    const { token } = await mk();
    expect((await openSignupLink(client, token, "198.51.100.7", now)).kind).toBe("limited");
    // another address is not affected
    expect((await openSignupLink(client, token, "198.51.100.8", now)).kind).toBe("ok");
  });

  it("the page sets the no-referrer header and the cookie flags", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync("src/pages/register/[token].astro", "utf8");
    expect(page).toContain('"Referrer-Policy": "no-referrer"');
    expect(page).toContain("httpOnly: true");
    expect(page).toContain('sameSite: "lax"');
    expect(page).toContain("secure: COOKIE_SECURE");
    expect(page).toContain('path: "/"');
    expect(page).not.toMatch(/Astro\.params\.token[^\n]*(redirect|Location)/);
  });
});

describe("admin: create and revoke", () => {
  const admin = actorFor("root@x.com", "admin");
  const ctx = { timeZone: "Europe/Madrid" };

  it("creates a link in hours, shows the URL once and logs it", async () => {
    const out = await runSignupLinks(client, admin, { op: "create", label: " Spring ", expiry: { kind: "hours", hours: 48 }, maxUses: 5 }, ctx, now);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const { link, url } = out.result as { link: { expiresAt: string; label: string; maxUses: number; status: string }; url: string };
    expect(url.startsWith(`${APP_URL}/register/`)).toBe(true);
    expect(link).toMatchObject({ label: "Spring", maxUses: 5, status: "active", expiresAt: new Date(now.getTime() + 48 * HOUR).toISOString() });
    const token = url.slice(url.lastIndexOf("/") + 1);
    expect(await findUsableLink(client, token, now)).not.toBeNull();
    const read = await readSignupLinks(client, admin, now);
    expect(JSON.stringify(read)).not.toContain(token);
    const log = (await client.execute("SELECT action, target FROM admin_log")).rows.map((r) => [r.action, r.target]);
    expect(log).toEqual([["signup-link.create", "Spring"]]);
  });

  it("reads a typed date and time in the admin's time zone", async () => {
    // 2026-12-31 18:00 in Madrid (UTC+1 in winter) = 17:00Z
    const out = await runSignupLinks(client, admin, { op: "create", expiry: { kind: "date", local: "2026-12-31T18:00" } }, ctx, now);
    expect(out.ok && (out.result.link as { expiresAt: string }).expiresAt).toBe("2026-12-31T17:00:00.000Z");
    const ny = await runSignupLinks(client, admin, { op: "create", expiry: { kind: "date", local: "2026-12-31T18:00" } }, { timeZone: "America/New_York" }, now);
    expect(ny.ok && (ny.result.link as { expiresAt: string }).expiresAt).toBe("2026-12-31T23:00:00.000Z");
  });

  it("creates a link that never expires", async () => {
    const out = await runSignupLinks(client, admin, { op: "create", expiry: { kind: "none" } }, ctx, now);
    expect(out.ok && (out.result.link as { expiresAt: null }).expiresAt).toBeNull();
  });

  it.each([
    [{ expiry: { kind: "hours", hours: 0 } }],
    [{ expiry: { kind: "hours", hours: 1.5 } }],
    [{ expiry: { kind: "hours", hours: "5" } }],
    [{ expiry: { kind: "hours", hours: 99999 } }],
    [{ expiry: { kind: "date", local: "2020-01-01T10:00" } }],
    [{ expiry: { kind: "date", local: "2026-02-31T10:00" } }],
    [{ expiry: { kind: "date", local: "tomorrow" } }],
    [{ expiry: { kind: "later" } }],
    [{}],
    [{ expiry: { kind: "none" }, maxUses: 0 }],
    [{ expiry: { kind: "none" }, maxUses: "many" }],
    [{ expiry: { kind: "none" }, label: "x".repeat(81) }],
  ])("refuses a bad create %j", async (body) => {
    const out = await runSignupLinks(client, admin, { op: "create", ...body }, ctx, now);
    expect(out.ok).toBe(false);
    expect((await listSignupLinks(client, now)).length).toBe(0);
  });

  it("revokes at any time, logs once, and answers 404 for an unknown id", async () => {
    const { link, token } = await mk();
    const out = await runSignupLinks(client, admin, { op: "revoke", id: link.id }, ctx, now);
    expect(out.ok && (out.result.link as { status: string }).status).toBe("revoked");
    await runSignupLinks(client, admin, { op: "revoke", id: link.id }, ctx, new Date(now.getTime() + 1000));
    expect(await findUsableLink(client, token, now)).toBeNull();
    expect((await client.execute("SELECT COUNT(*) AS n FROM admin_log WHERE action = 'signup-link.revoke'")).rows[0]!.n).toBe(1);
    const missing = await runSignupLinks(client, admin, { op: "revoke", id: "nope" }, ctx, now);
    expect(missing).toMatchObject({ ok: false, status: 404 });
    expect(await runSignupLinks(client, admin, { op: "other" }, ctx, now)).toMatchObject({ ok: false, status: 400 });
  });

  it("is for admins only", async () => {
    const member = actorFor("m@x.com", "member");
    expect(await runSignupLinks(client, member, { op: "create", expiry: { kind: "none" } }, ctx, now)).toMatchObject({ ok: false, status: 403 });
    expect(await readSignupLinks(client, member, now)).toMatchObject({ ok: false, status: 403 });
    // and the route wrapper refuses a missing or non-admin session
    const route = adminPost(async () => ({ ok: true, result: {} }));
    const call = (user: unknown) =>
      route({ request: new Request("http://x/api", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), locals: { user, timeZone: "UTC" } } as never);
    expect(((await call(undefined)) as Response).status).toBe(401);
    expect(((await call({ email: "m@x.com", role: "member" })) as Response).status).toBe(403);
    expect(((await call({ email: "a@x.com", role: "admin" })) as Response).status).toBe(200);
  });
});
