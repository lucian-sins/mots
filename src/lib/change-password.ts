/**
 * Change your own password while signed in. The current password is checked again (a session left open
 * on a shared computer is not enough), guesses share the sign-in limit, and every OTHER session ends.
 */

import type { Client } from "@libsql/client";
import { blockMessage } from "./auth-flows";
import { hashPassword, passwordProblems, verifyPassword } from "./password";
import { clearLoginFailures, reserveLoginAttempt } from "./rate-limit";
import type { AuthStore } from "./store";

export interface ChangePasswordInput {
  email: string;
  current: string;
  next: string;
  confirm: string;
  /** Hash of the session making the change: the only one that stays signed in. */
  keepTokenHash: string;
}

export type ChangePasswordOutcome = { ok: true } | { ok: false; status: number; error: string };

export async function changePassword(client: Client, store: AuthStore, input: ChangePasswordInput): Promise<ChangePasswordOutcome> {
  const problems = passwordProblems(input.next);
  if (input.confirm !== input.next) problems.push("passwords must match");
  if (problems.length > 0) return { ok: false, status: 400, error: `Password must be ${problems.join(", ")}.` };

  // Reserved before the slow check, as at sign-in, so parallel guesses cannot get past the limit.
  const wait = await reserveLoginAttempt(store, input.email);
  if (wait !== null) return { ok: false, status: 429, error: blockMessage(wait) };
  const user = await store.getUser(input.email);
  if (!user || !(await verifyPassword(input.current, user.passwordHash))) {
    return { ok: false, status: 400, error: "The current password is not correct." };
  }

  const passwordHash = await hashPassword(input.next);
  await client.batch(
    [
      { sql: "UPDATE users SET password_hash = ? WHERE email = ?", args: [passwordHash, input.email] },
      { sql: "DELETE FROM sessions WHERE user_id = ? AND token_hash != ?", args: [input.email, input.keepTokenHash] },
      // A recovery link asked for before the change must not undo it.
      { sql: "DELETE FROM password_resets WHERE user_id = ?", args: [input.email] },
    ],
    "write",
  );
  await clearLoginFailures(store, input.email);
  return { ok: true };
}
