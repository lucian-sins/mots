import { createClient, type Client } from "@libsql/client";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_URL } from "../src/lib/config";
import { ensureSchema } from "../src/lib/db";
import { mailConfigured, sendMail, type MailMessage } from "../src/lib/mail";
import { hashPassword, verifyPassword } from "../src/lib/password";
import {
  RESET_EMAIL_PER_HOUR,
  RESET_GLOBAL_PER_DAY,
  RESET_IP_PER_HOUR,
  RESET_TTL_MS,
  completePasswordReset,
  createResetToken,
  hashResetToken,
  requestPasswordReset,
  resetLink,
  verifyResetToken,
} from "../src/lib/password-reset";

let client: Client;
const ADA = "ada@x.com";
const OLD = "old password 123456";
const NEW = "brand new password 99";

async function seed() {
  client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  const hash = await hashPassword(OLD);
  for (const email of [ADA, "blocked@x.com"]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, ?, 'member', ?)",
      args: [email, hash, new Date().toISOString()],
    });
  }
  await client.execute("UPDATE users SET blocked_at = '2026-01-01T00:00:00Z' WHERE email = 'blocked@x.com'");
}

const run = (email: string, sent: MailMessage[], extra: Record<string, unknown> = {}) =>
  requestPasswordReset(
    client,
    { email, ip: "1.2.3.4", pageLocale: "en" },
    { send: async (m) => (sent.push(m), true), configured: true, minMs: 0, ...extra },
  );

beforeEach(seed);
afterEach(() => vi.unstubAllEnvs());

describe("tokens", () => {
  it("stores only the hash, verifies, expires and is single use", async () => {
    const token = await createResetToken(client, ADA, 1_000);
    const rows = (await client.execute("SELECT token_hash FROM password_resets")).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.token_hash).toBe(hashResetToken(token));
    expect(rows[0]!.token_hash).not.toBe(token);
    expect(await verifyResetToken(client, token, 2_000)).toBe(ADA);
    expect(await verifyResetToken(client, "nope", 2_000)).toBeNull();
    expect(await verifyResetToken(client, token, 1_000 + RESET_TTL_MS + 1)).toBeNull();
    expect(await completePasswordReset(client, token, NEW, NEW, 2_000)).toBe("done");
    expect(await verifyResetToken(client, token, 2_000)).toBeNull();
    expect(await completePasswordReset(client, token, NEW, NEW, 2_000)).toBe("invalid");
  });

  it("a new request invalidates older tokens of the user", async () => {
    const a = await createResetToken(client, ADA);
    const b = await createResetToken(client, ADA);
    expect(await verifyResetToken(client, a)).toBeNull();
    expect(await verifyResetToken(client, b)).toBe(ADA);
  });

  it("a typo keeps the token usable; reset ends sessions and clears failures", async () => {
    const token = await createResetToken(client, ADA);
    await client.execute({ sql: "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES ('s', ?, 'a', '2999-01-01')", args: [ADA] });
    await client.execute({ sql: "INSERT INTO login_attempts (key, count, expires_at) VALUES (?, 5, 9999999999)", args: [`${ADA}:123`] });
    expect(await completePasswordReset(client, token, "short", "short")).toEqual({ problems: expect.stringContaining("at least 12") });
    const mismatch = await completePasswordReset(client, token, NEW, NEW + "x");
    expect(mismatch).toEqual({ problems: expect.stringContaining("passwords must match") });
    expect(await completePasswordReset(client, token, NEW, NEW)).toBe("done");
    const user = (await client.execute({ sql: "SELECT password_hash FROM users WHERE email = ?", args: [ADA] })).rows[0]!;
    expect(await verifyPassword(NEW, String(user.password_hash))).toBe(true);
    expect((await client.execute("SELECT 1 FROM sessions")).rows).toHaveLength(0);
    expect((await client.execute("SELECT 1 FROM login_attempts")).rows).toHaveLength(0);
  });

  it("deletes the user's other tokens on success", async () => {
    const token = await createResetToken(client, ADA);
    await client.execute({ sql: "INSERT INTO password_resets VALUES ('other', ?, 'a', '2999-01-01', NULL)", args: [ADA] });
    await completePasswordReset(client, token, NEW, NEW);
    const left = (await client.execute("SELECT token_hash FROM password_resets")).rows;
    expect(left.map((r) => r.token_hash)).toEqual([hashResetToken(token)]);
  });

  it("a blocked user's token is invalid", async () => {
    const token = await createResetToken(client, "blocked@x.com");
    expect(await verifyResetToken(client, token)).toBeNull();
  });
});

describe("requestPasswordReset", () => {
  it("sends one email with an APP_URL link for a known user, using their locale", async () => {
    await client.execute({ sql: "UPDATE users SET ui_locale = 'es' WHERE email = ?", args: [ADA] });
    const sent: MailMessage[] = [];
    await run("  ADA@x.com ", sent);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe(ADA);
    expect(sent[0]!.subject).toContain("contraseña");
    expect(sent[0]!.text).toContain(`${APP_URL}/reset?token=`);
    expect(sent[0]!.html).toContain(`${APP_URL}/reset?token=`);
    expect(sent[0]!.html).not.toMatch(/<img/i);
  });

  it("sends nothing for unknown, blocked, invalid or unconfigured, and leaves no tokens", async () => {
    const sent: MailMessage[] = [];
    await run("nobody@x.com", sent);
    await run("blocked@x.com", sent);
    await run("not-an-email", sent);
    await run(ADA, sent, { configured: false });
    expect(sent).toHaveLength(0);
    expect((await client.execute("SELECT 1 FROM password_resets")).rows).toHaveLength(0);
  });

  it("is limited per email, per ip and globally, silently", async () => {
    const sent: MailMessage[] = [];
    for (let i = 0; i < RESET_EMAIL_PER_HOUR + 2; i++) await run(ADA, sent);
    expect(sent).toHaveLength(RESET_EMAIL_PER_HOUR);
    sent.length = 0;
    for (let i = 0; i < 12; i++) {
      await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', 'a')", args: [`k${i}@x.com`] });
      await run(`k${i}@x.com`, sent);
    }
    expect(sent).toHaveLength(RESET_IP_PER_HOUR - (RESET_EMAIL_PER_HOUR + 2)); // same ip: the ip counter already holds 5 earlier requests
    const date = new Date().toISOString().slice(0, 10);
    await client.execute({ sql: "INSERT OR REPLACE INTO cache (key, value, expires_at) VALUES (?, ?, 9999999999)", args: [`pwreset:g:${date}`, String(RESET_GLOBAL_PER_DAY)] });
    sent.length = 0;
    await requestPasswordReset(client, { email: ADA, ip: "5.5.5.5", pageLocale: "en" }, { send: async (m) => (sent.push(m), true), configured: true, minMs: 0, nowMs: Date.now() + 3 * 3600_000 });
    expect(sent).toHaveLength(0); // global daily cap reached
  });

  it("never throws when sending fails", async () => {
    await expect(run(ADA, [], { send: async () => { throw new Error("boom"); } })).resolves.toBeUndefined();
  });

  it("the link is built from APP_URL only (a hostile Host cannot change it)", () => {
    expect(resetLink("abc")).toBe(`${APP_URL}/reset?token=abc`);
    expect(resetLink.length).toBe(1); // takes no request or host argument
  });
});

describe("pages", () => {
  const read = (f: string) => readFileSync(new URL(`../src/pages/${f}`, import.meta.url), "utf8");
  it("forgot and reset show the unavailable message and send nothing when mail is off", () => {
    for (const f of ["forgot.astro", "reset.astro"]) {
      const src = read(f);
      expect(src).toContain("mailConfigured()");
      expect(src).toContain("t.recover.unavailable");
    }
    expect(read("forgot.astro")).toMatch(/else if \(available\)/); // the request only runs when configured
  });
  it("reset keeps its address from other sites without breaking its own form, and login shows the link only when configured", () => {
    // "no-referrer" makes browsers post the form with "Origin: null", which isSameOrigin refuses.
    for (const page of ["reset.astro", "join/[code].astro", "register/[token].astro"]) {
      expect(read(page)).toContain(`"Referrer-Policy", "same-origin"`);
      expect(read(page)).not.toContain(`"Referrer-Policy", "no-referrer"`);
    }
    // A strict cookie is not sent after a click in webmail, so the link looked broken.
    expect(read("reset.astro")).toContain(`httpOnly: true, secure: COOKIE_SECURE, sameSite: "lax"`);
    expect(read("login.astro")).toMatch(/recoveryOn &&/);
  });
});

describe("mail", () => {
  it("is configured only with real values", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("MAIL_FROM", "");
    expect(mailConfigured()).toBe(false);
    vi.stubEnv("RESEND_API_KEY", "replace-me");
    vi.stubEnv("MAIL_FROM", "Mots <a@b.c>");
    expect(mailConfigured()).toBe(false);
    vi.stubEnv("RESEND_API_KEY", "re_fake");
    expect(mailConfigured()).toBe(true);
    vi.stubEnv("MAIL_FROM", "Replace me");
    expect(mailConfigured()).toBe(false);
  });

  it("sendMail posts the right Resend request, and sends nothing when unconfigured", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    const msg = { to: "a@b.c", subject: "S", text: "T", html: "<p>H</p>" };
    vi.stubEnv("RESEND_API_KEY", "");
    expect(await sendMail(msg, fetchMock as unknown as typeof fetch)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    vi.stubEnv("RESEND_API_KEY", "re_fake");
    vi.stubEnv("MAIL_FROM", "Mots <no-reply@x.test>");
    expect(await sendMail(msg, fetchMock as unknown as typeof fetch)).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_fake");
    expect(JSON.parse(String(init.body))).toEqual({ from: "Mots <no-reply@x.test>", to: ["a@b.c"], subject: "S", text: "T", html: "<p>H</p>" });
    expect(await sendMail(msg, (async () => new Response("", { status: 422 })) as unknown as typeof fetch)).toBe(false);
  });
});
