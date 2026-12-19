import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { processAuth, type AuthResult } from "../src/lib/auth-flows";
import { hashSessionToken } from "../src/lib/session";
import { SqlAuthStore } from "../src/lib/store";

function makeStore() {
  const client = createClient({ url: ":memory:" });
  return { client, store: new SqlAuthStore(client) };
}

const tokenOf = (result: AuthResult) =>
  result.kind === "authenticated" ? result.sessionToken : "";

describe("SqlAuthStore (libSQL)", () => {
  it("creates the schema on first use and enforces the access list", async () => {
    const { client, store } = makeStore();
    expect(await store.isAllowed("ada@example.com")).toBe(false);

    await client.execute({
      sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
      args: ["ada@example.com", new Date().toISOString(), "test"],
    });
    expect(await store.isAllowed("ada@example.com")).toBe(true);
    expect(await store.getUser("ada@example.com")).toBeNull();
  });

  it("creates users atomically: second insert reports 'exists' without overwriting", async () => {
    const { store } = makeStore();
    const base = { email: "a@b.co", role: "member" as const, createdAt: new Date().toISOString() };
    expect(await store.createUser({ ...base, passwordHash: "hash-1" })).toBe("created");
    expect(await store.createUser({ ...base, passwordHash: "hash-2" })).toBe("exists");
    const user = await store.getUser("a@b.co");
    expect(user?.passwordHash).toBe("hash-1");
    expect(user?.role).toBe("member");

    await store.deleteUser("a@b.co");
    expect(await store.getUser("a@b.co")).toBeNull();
  });

  it("stores sessions by token hash and drops expired ones", async () => {
    const { store } = makeStore();
    const future = new Date(Date.now() + 60_000).toISOString();
    await store.createSession({
      tokenHash: "abc",
      userId: "a@b.co",
      createdAt: new Date().toISOString(),
      expiresAt: future,
    });
    expect((await store.getSession("abc"))?.userId).toBe("a@b.co");

    await store.createSession({
      tokenHash: "old",
      userId: "a@b.co",
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    });
    expect(await store.getSession("old")).toBeNull();

    await store.deleteSession("abc");
    expect(await store.getSession("abc")).toBeNull();
  });

  it("counts and clears login attempts, ignoring expired windows", async () => {
    const { client, store } = makeStore();
    const future = Math.floor(Date.now() / 1000) + 3600;
    expect(await store.getLoginAttempts("key")).toBe(0);
    expect(await store.incrementLoginAttempts("key", future)).toBe(1);
    expect(await store.incrementLoginAttempts("key", future)).toBe(2);
    expect(await store.getLoginAttempts("key")).toBe(2);

    await client.execute({
      sql: "INSERT INTO login_attempts (key, count, expires_at) VALUES (?, ?, ?)",
      args: ["expired", 5, Math.floor(Date.now() / 1000) - 60],
    });
    expect(await store.getLoginAttempts("expired")).toBe(0);

    await store.clearLoginAttempts("key");
    expect(await store.getLoginAttempts("key")).toBe(0);
  });

  it("runs the whole invite-only auth flow against SQL", async () => {
    const { client, store } = makeStore();
    await client.execute({
      sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
      args: ["c@example.com", new Date().toISOString(), "test"],
    });

    const registered = await processAuth(store, {
      stage: "register",
      email: "c@example.com",
      password: "a-strong-enough-password",
      confirm: "a-strong-enough-password",
    });
    expect(registered.kind).toBe("authenticated");
    const session = await store.getSession(hashSessionToken(tokenOf(registered)));
    expect(session?.userId).toBe("c@example.com");

    const login = await processAuth(store, {
      stage: "login",
      email: "c@example.com",
      password: "a-strong-enough-password",
    });
    expect(login.kind).toBe("authenticated");
  });
});
