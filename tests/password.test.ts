import { describe, expect, it } from "vitest";
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  hashPassword,
  passwordProblems,
  verifyPassword,
} from "../src/lib/password";

describe("password hashing (Argon2id)", () => {
  it("produces a PHC string and verifies correctly", async () => {
    const encoded = await hashPassword("correct-horse-battery");
    expect(encoded).toMatch(/^\$argon2id\$/);
    expect(await verifyPassword("correct-horse-battery", encoded)).toBe(true);
    expect(await verifyPassword("wrong-password", encoded)).toBe(false);
  });

  it("treats malformed stored hashes as non-matching", async () => {
    expect(await verifyPassword("whatever", "not-a-hash")).toBe(false);
  });

  it("enforces the length policy", () => {
    expect(passwordProblems("short")).toContain(`at least ${PASSWORD_MIN_LENGTH} characters`);
    expect(passwordProblems("a".repeat(PASSWORD_MAX_LENGTH + 1))).toContain(
      `at most ${PASSWORD_MAX_LENGTH} characters`,
    );
    expect(passwordProblems("a-good-long-password")).toEqual([]);
  });
});
