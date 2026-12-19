import { describe, expect, it } from "vitest";
import { processAuth, type AuthResult } from "../src/lib/auth-flows";
import { LOGIN_MAX_ATTEMPTS } from "../src/lib/rate-limit";
import { hashSessionToken } from "../src/lib/session";
import { MemoryAuthStore } from "../src/lib/store";

function storeWith(email: string): MemoryAuthStore {
  const store = new MemoryAuthStore();
  store.addAllowed(email);
  return store;
}

const viewOf = (result: AuthResult) => (result.kind === "view" ? result.view : null);
const tokenOf = (result: AuthResult) =>
  result.kind === "authenticated" ? result.sessionToken : "";

describe("invite-only auth flow", () => {
  it("denies emails outside the access list", async () => {
    const result = await processAuth(new MemoryAuthStore(), {
      stage: "email",
      email: "nobody@example.com",
      password: "",
    });
    expect(viewOf(result)?.error).toContain("not on the access list");
  });

  it("does not let a direct register POST bypass the access list", async () => {
    const store = new MemoryAuthStore();
    const result = await processAuth(store, {
      stage: "register",
      email: "intruder@example.com",
      password: "a-strong-enough-password",
      confirm: "a-strong-enough-password",
    });
    expect(viewOf(result)?.error).toContain("not on the access list");
    expect(await store.getUser("intruder@example.com")).toBeNull();
  });

  it("registers with a strong password, then logs in", async () => {
    const store = storeWith("ada@example.com");

    // Email stage: no account yet → register step.
    const first = await processAuth(store, {
      stage: "email",
      email: "ADA@example.com",
      password: "",
    });
    expect(viewOf(first)?.step).toBe("register");
    expect(viewOf(first)?.email).toBe("ada@example.com"); // normalized

    // Weak password rejected.
    const weak = await processAuth(store, {
      stage: "register",
      email: "ada@example.com",
      password: "short",
      confirm: "short",
    });
    expect(viewOf(weak)?.fieldError).toBeTruthy();

    // Mismatched confirmation rejected.
    const mismatch = await processAuth(store, {
      stage: "register",
      email: "ada@example.com",
      password: "a-strong-enough-password",
      confirm: "different-password",
    });
    expect(viewOf(mismatch)?.fieldError).toContain("match");

    // Successful registration stores an argon2id hash, never the password.
    const registered = await processAuth(store, {
      stage: "register",
      email: "ada@example.com",
      password: "a-strong-enough-password",
      confirm: "a-strong-enough-password",
    });
    expect(registered.kind).toBe("authenticated");
    const user = await store.getUser("ada@example.com");
    expect(user?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user?.passwordHash).not.toContain("a-strong-enough-password");
    expect(user?.role).toBe("member");

    // Second visit: login step.
    const again = await processAuth(store, { stage: "email", email: "ada@example.com", password: "" });
    expect(viewOf(again)?.step).toBe("login");

    // Wrong password: same generic message, counted against the limit.
    const bad = await processAuth(store, {
      stage: "login",
      email: "ada@example.com",
      password: "wrong-password-123",
    });
    expect(viewOf(bad)?.error).toContain("Incorrect");

    // Correct password: authenticated with a fresh session token.
    const good = await processAuth(store, {
      stage: "login",
      email: "ada@example.com",
      password: "a-strong-enough-password",
    });
    expect(good.kind).toBe("authenticated");
    expect(hashSessionToken(tokenOf(good))).toMatch(/^[0-9a-f]{64}$/);
  });

  it("stores the session under the token hash with a future expiry", async () => {
    const store = storeWith("b@example.com");
    const result = await processAuth(store, {
      stage: "register",
      email: "b@example.com",
      password: "password-long-enough",
      confirm: "password-long-enough",
    });
    const session = await store.getSession(hashSessionToken(tokenOf(result)));
    expect(session?.userId).toBe("b@example.com");
    expect(Date.parse(session!.expiresAt)).toBeGreaterThan(Date.now());
    expect(Date.parse(session!.createdAt)).toBeLessThanOrEqual(Date.now());
  });

  it("rate-limits after repeated failures", async () => {
    const store = storeWith("c@example.com");
    await processAuth(store, {
      stage: "register",
      email: "c@example.com",
      password: "password-long-enough",
    });
    for (let i = 0; i < LOGIN_MAX_ATTEMPTS; i++) {
      await processAuth(store, {
        stage: "login",
        email: "c@example.com",
        password: "nope-nope-nope",
      });
    }
    const blocked = await processAuth(store, {
      stage: "login",
      email: "c@example.com",
      password: "password-long-enough",
    });
    expect(viewOf(blocked)?.error).toContain("Too many attempts");
  });

  it("answers a login for an unknown email like a wrong password", async () => {
    const store = storeWith("d@example.com");
    const result = await processAuth(store, {
      stage: "login",
      email: "d@example.com",
      password: "whatever-123456",
    });
    expect(viewOf(result)?.error).toContain("Incorrect");
  });

  it("does not let a second registration race overwrite an account", async () => {
    const store = storeWith("e@example.com");
    const first = await processAuth(store, {
      stage: "register",
      email: "e@example.com",
      password: "first-password-ok",
      confirm: "first-password-ok",
    });
    expect(first.kind).toBe("authenticated");
    const second = await processAuth(store, {
      stage: "register",
      email: "e@example.com",
      password: "second-password-ok",
      confirm: "second-password-ok",
    });
    expect(viewOf(second)?.step).toBe("login");
    expect(viewOf(second)?.error).toContain("already exists");
    const user = await store.getUser("e@example.com");
    // First password still verifies: nothing was overwritten.
    const { verifyPassword } = await import("../src/lib/password");
    expect(await verifyPassword("first-password-ok", user!.passwordHash)).toBe(true);
  });
});
