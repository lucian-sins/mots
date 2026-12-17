import { describe, expect, it } from "vitest";
import { isEmail, normalizeEmail } from "../src/lib/validate";

describe("email validation", () => {
  it("normalizes by trimming and lowercasing", () => {
    expect(normalizeEmail("  You@Example.COM ")).toBe("you@example.com");
  });

  it("accepts ordinary addresses", () => {
    for (const email of ["a@b.co", "first.last+tag@example.org"]) {
      expect(isEmail(email)).toBe(true);
    }
  });

  it("rejects junk", () => {
    for (const email of ["", "a", "a@", "@b.co", "a b@c.co", "a@b", "a".repeat(300) + "@b.co"]) {
      expect(isEmail(email)).toBe(false);
    }
  });
});
