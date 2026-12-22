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
import { clearLoginFailures, loginBlocked, recordLoginFailure, reserveLoginAttempt } from "./rate-limit";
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

/**
 * A scoped pass for somebody WITHOUT an account (a pending class enrolment, or a valid class join
 * link): it stands in for the access-list entry and for the "sign-ups closed" setting, for that email only.
 * It is never asked about an email that already has an account.
 */
export interface RegisterPass {
  allows(email: string): Promise<boolean>;
  /** Called just before the account is created through the pass (puts the email on the access list so they can sign in again). */
  granted?(email: string): Promise<void>;
}

export interface AuthOptions {
  /** Admin setting "signups_open": false = existing accounts may sign in, nobody new may register. */
  signupsOpen?: boolean;
  registerPass?: RegisterPass;
}

export async function processAuth(
  store: AuthStore,
  input: AuthInput,
  options: AuthOptions = {},
): Promise<AuthResult> {
  const signupsOpen = options.signupsOpen ?? true;
  const pass = options.registerPass;
  const email = normalizeEmail(input.email);
  if (!isEmail(email)) {
    return view({ step: "email", error: "That does not look like a valid email address." });
  }

  const blocked = await loginBlocked(store, email);
  if (blocked !== null) {
    return view({ step: "email", email, error: blockMessage(blocked), blockedMs: blocked });
  }

  // The pass only ever applies to an email without an account, and is asked at most once.
  let passed: boolean | undefined;
  const passes = async (): Promise<boolean> => {
    if (!pass) return false;
    passed ??= !(await store.getUser(email)) && (await pass.allows(email));
    return passed;
  };

  // Enforce the access list for every stage, not just the email stage: the
  // stage is client-supplied, so a direct POST must not bypass the invite gate.
  if (!(await store.isAllowed(email)) && !(await passes())) {
    await recordLoginFailure(store, email);
    return view({ error: "This email is not on the access list yet." });
  }

  if (input.stage === "email") {
    const user = await store.getUser(email);
    // Sign-ups closed: an email without an account gets the same answer as one that is not
    // on the list, so the closed setting does not reveal who is on the list.
    if (!user && !signupsOpen && !(await passes())) return view({ error: "This email is not on the access list yet." });
    return view({ step: user ? "login" : "register", email });
  }

  const user = await store.getUser(email);

  if (input.stage === "register") {
    if (!user && !signupsOpen && !(await passes())) return view({ error: "This email is not on the access list yet." });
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
    if (await passes()) await pass?.granted?.(email);
    const outcome = await store.createUser({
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
    return finish(store, email);
  }

  // login. Reserve the attempt first (atomic), so parallel guesses cannot all pass the pre-check
  // above; the reservation is the failure count, and a success clears it.
  const reserved = await reserveLoginAttempt(store, email);
  if (reserved !== null) {
    return view({ step: "email", email, error: blockMessage(reserved), blockedMs: reserved });
  }
  if (!user) {
    // Same cost as a real verification so the response does not reveal whether
    // the account exists.
    await verifyPassword(input.password, await dummyHash());
    return view({ step: "login", email, error: "Incorrect email or password." });
  }
  const ok = await verifyPassword(input.password, user.passwordHash);
  if (!ok) {
    return view({ step: "login", email, error: "Incorrect email or password." });
  }
  // Blocked by an admin. Only someone who knows the password learns this, so it does not
  // reveal which accounts exist; no session is created.
  if (user.blockedAt) {
    await clearLoginFailures(store, email);
    return view({ step: "login", email, error: "This account cannot sign in right now." });
  }
  return finish(store, email);
}

async function finish(store: AuthStore, email: string): Promise<AuthResult> {
  await clearLoginFailures(store, email);
  const token = newSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_MAX_AGE_DAYS * 86_400 * 1000).toISOString();
  await store.createSession({
    tokenHash: hashSessionToken(token),
    userId: email,
    createdAt: now.toISOString(),
    expiresAt,
  });
  return { kind: "authenticated", email, sessionToken: token };
}
