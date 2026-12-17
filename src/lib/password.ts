/**
 * Password hashing with Argon2id, and the password policy.
 *
 * Parameters (OWASP-aligned, tuned for the Amplify compute runtime):
 *   memory 64 MiB, 3 iterations, 1 lane, 32-byte output, 16-byte salt.
 */

import { hash, verify } from "@node-rs/argon2";
import type { Algorithm } from "@node-rs/argon2";

const ARGON2_OPTIONS = {
  // Algorithm.Argon2id — the enum is ambient const and cannot be used as a
  // value under verbatimModuleSyntax, so the underlying value is written out.
  algorithm: 2 as Algorithm,
  memoryCost: 65536, // KiB = 64 MiB
  timeCost: 3,
  parallelism: 1,
  outputLen: 32,
} as const;

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;

/** Hash a password. Returns the PHC string (starts with `$argon2id$`). */
export function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

/** Constant-time verification against a stored PHC string. */
export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  try {
    return await verify(encoded, password);
  } catch {
    return false; // malformed stored hash never "matches"
  }
}

/** Human-readable policy violations, or an empty array when the password is fine. */
export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) {
    problems.push(`at least ${PASSWORD_MIN_LENGTH} characters`);
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    problems.push(`at most ${PASSWORD_MAX_LENGTH} characters`);
  }
  return problems;
}
