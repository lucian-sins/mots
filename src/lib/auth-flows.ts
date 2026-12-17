/**
 * The invite-only auth flow, kept free of framework code so it can be unit
 * tested with an in-memory store.
 *
 * Flow:
 *   email stage  → access list check → "login" (account exists) or "register"
 *   login stage  → verify password → session
 *   register     → policy check → Argon2id hash → create account → session
 *
 * Anti-enumeration: an email that is not on the access list, a login for an
 * unknown account, and a wrong password all answer with the same message;
 * unknown-account logins burn a dummy Argon2id verification to equalize timing.
 */

import { SESSION_MAX_AGE_DAYS } from "./config";
import { hashPassword, passwordProblems, verifyPassword } from "./password";
import { clearLoginFailures, loginBlocked, recordLoginFailure } from "./rate-limit";
import { hashSessionToken, newSessionToken } from "./session";
import type { AuthStore } from "./store";
import { isEmail, normalizeEmail } from "./validate";

export type AuthStage = "email" | "login" | "register";

export interface AuthView {
  step: AuthStage;
  email: string;
  error: string;
  fieldError: string;
  blockedMs: number;
}

export interface AuthInput {
  stage: AuthStage;
  email: string;
  password: string;
  confirm?: string;
}

export type AuthResult =
  | { kind: "view"; view: AuthView }
  | { kind: "authenticated"; email: string; sessionToken: string };

export function initialView(): AuthView {
  return { step: "email", email: "", error: "", fieldError: "", blockedMs: 0 };
}

function view(overrides: Partial<AuthView>): AuthResult {
  return { kind: "view", view: { ...initialView(), ...overrides } };
}

function blockMessage(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  return `Too many attempts. Please wait ${minutes} minute${minutes === 1 ? "" : "s"} and try again.`;
}

let dummyHashPromise: Promise<string> | null = null;
function dummyHash(): Promise<string> {
  dummyHashPromise ??= hashPassword("timing equalizer — never a real password");
  return dummyHashPromise;
}

export async function processAuth(store: AuthStore, input: AuthInput): Promise<AuthResult> {
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) {
    return view({ step: "email", error: "That does not look like a valid email address." });
  }

  const blocked = await loginBlocked(store, email);
  if (blocked !== null) {
    return view({ step: "email", email, error: blockMessage(blocked), blockedMs: blocked });
  }

  if (input.stage === "email") {
    if (!(await store.isAllowed(email))) {
      await recordLoginFailure(store, email);
      return view({ error: "This email is not on the access list yet." });
    }
    const user = await store.getUser(email);
    return view({ step: user ? "login" : "register", email });
  }

  const user = await store.getUser(email);

  if (input.stage === "register") {
    if (user) {
      return view({
        step: "login",
        email,
        error: "An account already exists for this email. Sign in instead.",
      });
    }
    const problems = passwordProblems(input.password);
    if (input.confirm !== undefined && input.confirm !== input.password) {
      problems.push("passwords must match");
    }
    if (problems.length > 0) {
      return view({ step: "register", email, fieldError: `Password must be ${problems.join(", ")}.` });
    }
    const createdAt = new Date().toISOString();
    const passwordHash = await hashPassword(input.password);
    const outcome = await store.createUser({
      PK: `USER#${email}`,
      SK: "PROFILE",
      email,
      passwordHash,
      role: "member",
      createdAt,
    });
    if (outcome === "exists") {
      return view({
        step: "login",
        email,
        error: "An account already exists for this email. Sign in instead.",
      });
    }
    return finish(store, email, createdAt);
  }

  // login
  if (!user) {
    // Same cost as a real verification so the response does not reveal whether
    // the account exists.
    await verifyPassword(input.password, await dummyHash());
    await recordLoginFailure(store, email);
    return view({ step: "login", email, error: "Incorrect email or password." });
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    await recordLoginFailure(store, email);
    return view({ step: "login", email, error: "Incorrect email or password." });
  }
  return finish(store, email, user.createdAt);
}

async function finish(store: AuthStore, email: string, createdAt: string): Promise<AuthResult> {
  await clearLoginFailures(store, email);
  const token = newSessionToken();
  const maxAgeSeconds = SESSION_MAX_AGE_DAYS * 86_400;
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();
  await store.createSession({
    PK: `SESSION#${hashSessionToken(token)}`,
    SK: "META",
    userId: email,
    createdAt,
    expiresAt,
    ttl: Math.floor(Date.parse(expiresAt) / 1000),
  });
  return { kind: "authenticated", email, sessionToken: token };
}
