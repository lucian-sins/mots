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

export function blockMessage(ms: number): string {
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
  /**
   * Called just before the account is created through the pass (puts the email on the access list so they
   * can sign in again). Returning `false` means the pass could not be used after all (a registration link
   * ran out in between): the registration then fails with the same answer as an email that is not listed.
   */
  granted?(email: string): Promise<void | boolean>;
  /** A credential was presented but is no longer usable (an expired, revoked or used-up link). Only used to label a blocked attempt. */
  rejected?(): Promise<boolean>;
}

/** Why a sign-up for an email WITHOUT an account was refused (see `AuthOptions.onBlocked`). */
export type BlockedReason = "not-allowed" | "signups-closed" | "link-invalid";

export interface AuthOptions {
  /** Admin setting "signups_open": false = existing accounts may sign in, nobody new may register. */
  signupsOpen?: boolean;
  registerPass?: RegisterPass;
  /**
   * Told when a sign-up is refused for an email without an account, so the admin can see attempts. It
   * changes nothing the visitor sees, is never called for an email that has an account, and a failure in
   * it is ignored.
   */
  onBlocked?(email: string, reason: BlockedReason): Promise<void> | void;
}

/**
 * Several passes at once (a class join link AND a registration link): an email passes when any of them
 * allows it, `granted` goes to the allowing passes in order until one accepts, and `rejected` is true
 * when any pass reports a dead credential.
 */
export function anyPass(...passes: RegisterPass[]): RegisterPass {
  const allowing = new Map<string, RegisterPass[]>();
  return {
    allows: async (email) => {
      const yes: RegisterPass[] = [];
      for (const pass of passes) if (await pass.allows(email)) yes.push(pass);
      allowing.set(email, yes);
      return yes.length > 0;
    },
    granted: async (email) => {
      for (const pass of allowing.get(email) ?? []) {
        if ((await pass.granted?.(email)) !== false) return;
      }
      return false;
    },
    rejected: async () => {
      for (const pass of passes) if (await pass.rejected?.()) return true;
      return false;
    },
  };
}

const NOT_LISTED = "This email is not on the access list yet.";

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

  // Tell the admin about a refused sign-up. Never for an email with an account, never allowed to fail the request.
  const report = async (reason: BlockedReason): Promise<void> => {
    if (!options.onBlocked) return;
    try {
      if (await store.getUser(email)) return;
      // A dead registration link in the visitor's cookie is the more useful label.
      const dead = reason !== "link-invalid" && (await pass?.rejected?.());
      await options.onBlocked(email, dead ? "link-invalid" : reason);
    } catch {
      // Bookkeeping only.
    }
  };

  // Enforce the access list for every stage, not just the email stage: the
  // stage is client-supplied, so a direct POST must not bypass the invite gate.
  if (!(await store.isAllowed(email)) && !(await passes())) {
    await recordLoginFailure(store, email);
    await report("not-allowed");
    return view({ error: NOT_LISTED });
  }

  if (input.stage === "email") {
    const user = await store.getUser(email);
    // Sign-ups closed: an email without an account gets the same answer as one that is not
    // on the list, so the closed setting does not reveal who is on the list.
    if (!user && !signupsOpen && !(await passes())) {
      await report("signups-closed");
      return view({ error: NOT_LISTED });
    }
    return view({ step: user ? "login" : "register", email });
  }

  const user = await store.getUser(email);

  if (input.stage === "register") {
    if (!user && !signupsOpen && !(await passes())) {
      await report("signups-closed");
      return view({ error: NOT_LISTED });
    }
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
    if (await passes()) {
      // A pass that cannot be used after all (a link ran out between the check and now) refuses the
      // registration, but only when the email needed the pass: one already listed, with sign-ups open, does not.
      const granted = await pass?.granted?.(email);
      if (granted === false && (!(await store.isAllowed(email)) || !signupsOpen)) {
        await recordLoginFailure(store, email);
        await report("link-invalid");
        return view({ error: NOT_LISTED });
      }
    }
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
