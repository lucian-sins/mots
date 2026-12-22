import { createClient, type Client } from "@libsql/client";
import { beforeEach, describe, expect, it } from "vitest";
import { ensureSchema } from "../src/lib/db";
import {
  ATTEMPTS_PER_DAY,
  ATTEMPT_DEDUPE_MS,
  hashIp,
  listSignupAttempts,
  recordSignupAttempt,
} from "../src/lib/signup-attempts";
import { zonedLocalToDate } from "../src/lib/time";

const DAY = 86_400_000;
const now = new Date("2026-12-22T12:00:00.000Z");
let client: Client;

beforeEach(async () => {
  client = createClient({ url: ":memory:" });
  await ensureSchema(client);
});

const rows = async () => (await client.execute("SELECT * FROM signup_attempts ORDER BY id")).rows;
const insertAt = (email: string, reason: string, at: Date) =>
  client.execute({ sql: "INSERT INTO signup_attempts (email, reason, created_at) VALUES (?, ?, ?)", args: [email, reason, at.toISOString()] });

describe("recordSignupAttempt", () => {
  it("stores the normalised email, the reason, a salted IP hash and a trimmed user agent", async () => {
    const ok = await recordSignupAttempt(client, { email: " Eve@Example.COM ", reason: "not-allowed", ip: "203.0.113.9", userAgent: "u".repeat(300) }, now);
    expect(ok).toBe(true);
    const [row] = await rows();
    expect(row).toMatchObject({ email: "eve@example.com", reason: "not-allowed", created_at: now.toISOString() });
    expect(String(row!.user_agent)).toHaveLength(160);
    expect(row!.ip_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain("203.0.113.9");
    expect(row!.ip_hash).toBe(hashIp("203.0.113.9"));
    expect(hashIp("203.0.113.9", { SIGNUP_ATTEMPT_SALT: "other" })).not.toBe(hashIp("203.0.113.9"));
    expect(hashIp("")).toBe("");
  });

  it("ignores junk emails and unknown reasons", async () => {
    expect(await recordSignupAttempt(client, { email: "not an email", reason: "not-allowed" }, now)).toBe(false);
    expect(await recordSignupAttempt(client, { email: "a@b.com", reason: "other" as never }, now)).toBe(false);
    expect(await rows()).toHaveLength(0);
  });

  it("writes at most one row per email+reason per 10 minutes", async () => {
    const input = { email: "eve@example.com", reason: "not-allowed" } as const;
    expect(await recordSignupAttempt(client, input, now)).toBe(true);
    expect(await recordSignupAttempt(client, input, new Date(now.getTime() + ATTEMPT_DEDUPE_MS - 1000))).toBe(false);
    // another reason, or another email, is its own row
    expect(await recordSignupAttempt(client, { ...input, reason: "signups-closed" }, new Date(now.getTime() + 1000))).toBe(true);
    expect(await recordSignupAttempt(client, { ...input, email: "bob@example.com" }, new Date(now.getTime() + 1000))).toBe(true);
    // after the window the same one is recorded again
    expect(await recordSignupAttempt(client, input, new Date(now.getTime() + ATTEMPT_DEDUPE_MS + 1000))).toBe(true);
    expect(await rows()).toHaveLength(4);
  });

  it("stops writing at 500 rows per day and resumes when they age out", async () => {
    const stmts = Array.from({ length: ATTEMPTS_PER_DAY }, (_, i) => ({
      sql: "INSERT INTO signup_attempts (email, reason, created_at) VALUES (?, 'not-allowed', ?)",
      args: [`u${i}@example.com`, new Date(now.getTime() - 1000 * (i + 1)).toISOString()],
    }));
    await client.batch(stmts, "write");
    expect(await recordSignupAttempt(client, { email: "late@example.com", reason: "not-allowed" }, now)).toBe(false);
    expect(await rows()).toHaveLength(ATTEMPTS_PER_DAY);
    // a day later those rows are outside the rolling 24 h
    expect(await recordSignupAttempt(client, { email: "late@example.com", reason: "not-allowed" }, new Date(now.getTime() + DAY + 10_000))).toBe(true);
  });

  it("deletes rows older than 90 days when it writes, and only then", async () => {
    await insertAt("old@example.com", "not-allowed", new Date(now.getTime() - 91 * DAY));
    await insertAt("edge@example.com", "not-allowed", new Date(now.getTime() - 89 * DAY));
    // a deduped (not written) call does not clean up
    await recordSignupAttempt(client, { email: "x@example.com", reason: "not-allowed" }, now);
    const emails = (await rows()).map((r) => r.email);
    expect(emails).toEqual(["edge@example.com", "x@example.com"]);
  });
});

describe("listSignupAttempts", () => {
  it("groups by email over the last 30 days, newest first, with first/last/count and reasons", async () => {
    await insertAt("eve@example.com", "not-allowed", new Date(now.getTime() - 5 * DAY));
    await insertAt("eve@example.com", "signups-closed", new Date(now.getTime() - 2 * DAY));
    await insertAt("eve@example.com", "not-allowed", new Date(now.getTime() - 3600_000));
    await insertAt("bob@example.com", "link-invalid", new Date(now.getTime() - 2 * 3600_000));
    await insertAt("ancient@example.com", "not-allowed", new Date(now.getTime() - 31 * DAY));
    const { groups, last24h, last7d } = await listSignupAttempts(client, now);
    expect(groups.map((g) => g.email)).toEqual(["eve@example.com", "bob@example.com"]);
    const eve = groups[0]!;
    expect(eve.count).toBe(3);
    expect(eve.reasons.sort()).toEqual(["not-allowed", "signups-closed"]);
    expect(eve.firstAt).toBe(new Date(now.getTime() - 5 * DAY).toISOString());
    expect(eve.lastAt).toBe(new Date(now.getTime() - 3600_000).toISOString());
    expect(groups[1]).toMatchObject({ count: 1, reasons: ["link-invalid"] });
    expect(last24h).toBe(2);
    expect(last7d).toBe(4);
  });

  it("marks emails that are on the list or have an account, and caps at 200 emails", async () => {
    await client.execute({ sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES ('eve@example.com', ?, 't')", args: [now.toISOString()] });
    await insertAt("eve@example.com", "signups-closed", now);
    await insertAt("bob@example.com", "not-allowed", new Date(now.getTime() - 1000));
    const { groups } = await listSignupAttempts(client, now);
    expect(groups.find((g) => g.email === "eve@example.com")).toMatchObject({ allowed: true, registered: false });
    expect(groups.find((g) => g.email === "bob@example.com")).toMatchObject({ allowed: false, registered: false });

    await client.batch(
      Array.from({ length: 230 }, (_, i) => ({
        sql: "INSERT INTO signup_attempts (email, reason, created_at) VALUES (?, 'not-allowed', ?)",
        args: [`m${i}@example.com`, new Date(now.getTime() - 60_000 * (i + 5)).toISOString()],
      })),
      "write",
    );
    expect((await listSignupAttempts(client, now)).groups).toHaveLength(200);
  });

  it("is empty with no rows", async () => {
    expect(await listSignupAttempts(client, now)).toEqual({ groups: [], last24h: 0, last7d: 0 });
  });
});

describe("zonedLocalToDate", () => {
  it("reads wall-clock time in a zone, across DST", () => {
    expect(zonedLocalToDate("2026-12-31T18:00", "Europe/Madrid")?.toISOString()).toBe("2026-12-31T17:00:00.000Z");
    expect(zonedLocalToDate("2026-07-01T18:00", "Europe/Madrid")?.toISOString()).toBe("2026-07-01T16:00:00.000Z");
    expect(zonedLocalToDate("2026-12-31T18:00", "UTC")?.toISOString()).toBe("2026-12-31T18:00:00.000Z");
  });
  it("rejects what is not a real date, time or zone", () => {
    for (const bad of ["", "2026-12-31", "2026-02-30T10:00", "2026-12-31T25:00", "2026-12-31T10:60", "x"]) expect(zonedLocalToDate(bad, "UTC")).toBeNull();
    expect(zonedLocalToDate("2026-12-31T10:00", "Not/AZone")).toBeNull();
  });
});
