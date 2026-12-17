import { describe, expect, it } from "vitest";
import {
  hashSessionToken,
  newSessionToken,
  parseCookies,
  sessionHashesEqual,
} from "../src/lib/session";

describe("session tokens", () => {
  it("are long, URL-safe and unique", () => {
    const a = newSessionToken();
    const b = newSessionToken();
    expect(a.length).toBeGreaterThanOrEqual(43);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(b).not.toBe(a);
  });

  it("hashes deterministically to 64 hex chars", () => {
    const token = newSessionToken();
    expect(hashSessionToken(token)).toBe(hashSessionToken(token));
    expect(hashSessionToken(token)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("compares hashes in constant time", () => {
    const a = hashSessionToken("token-a");
    const b = hashSessionToken("token-b");
    expect(sessionHashesEqual(a, a)).toBe(true);
    expect(sessionHashesEqual(a, b)).toBe(false);
  });

  it("parses cookie headers", () => {
    expect(parseCookies("sid=abc123; theme=dark")).toEqual({ sid: "abc123", theme: "dark" });
    expect(parseCookies('sid="quoted"')).toEqual({ sid: "quoted" });
    expect(parseCookies("a=1;broken; b=2")).toEqual({ a: "1", b: "2" });
    expect(parseCookies(null)).toEqual({});
    expect(parseCookies("")).toEqual({});
  });
});
