import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { processAuth } from "../src/lib/auth-flows";
import { defaultAvatar, parseAvatar, serializeAvatar } from "../src/lib/avatar";
import { ensureSchema } from "../src/lib/db";
import { profileStepRedirect } from "../src/lib/profile-gate";
import {
  NICKNAME_ERRORS,
  ProfileRepo,
  isNicknameTaken,
  nicknameFromEmail,
  nicknameProblem,
  normalizeNickname,
} from "../src/lib/profiles";
import { hashSessionToken } from "../src/lib/session";
import { MemoryAuthStore, SqlAuthStore } from "../src/lib/store";

const ANA = "ana@example.com";
const BEN = "ben@example.com";

async function setup(names: Record<string, string> = {}) {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at, display_name) VALUES (?, 'x', 'member', ?, ?)",
      args: [email, new Date().toISOString(), names[email] ?? ""],
    });
  }
  return { client, profiles: new ProfileRepo(client) };
}

describe("nickname rules", () => {
  it("normalizes whitespace and unicode", () => {
    expect(normalizeNickname("  Ana   María \t ")).toBe("Ana María");
    expect(normalizeNickname("Cafe\u0301")).toBe("Café");
  });

  it("enforces 2–24 characters", () => {
    expect(nicknameProblem("a")).toBe("length");
    expect(nicknameProblem(" a ")).toBe("length");
    expect(nicknameProblem("ab")).toBeNull();
    expect(nicknameProblem("a".repeat(24))).toBeNull();
    expect(nicknameProblem("a".repeat(25))).toBe("length");
  });

  it("allows letters, digits, space and . _ - (accents too); rejects the rest", () => {
    expect(nicknameProblem("María-José_99.x")).toBeNull();
    expect(nicknameProblem("Zoë et Léa")).toBeNull();
    expect(nicknameProblem("ana@home")).toBe("chars");
    expect(nicknameProblem("ana!")).toBe("chars");
    expect(nicknameProblem("ana 😀")).toBe("chars");
    expect(nicknameProblem("<b>x</b>")).toBe("chars");
  });
});

describe("nickname uniqueness", () => {
  it("is case-insensitive including accents, and excludes the own email", async () => {
    const { client } = await setup({ [ANA]: "Émile" });
    expect(await isNicknameTaken("émile", BEN, client)).toBe(true);
    expect(await isNicknameTaken("ÉMILE", BEN, client)).toBe(true);
    expect(await isNicknameTaken("Emile", BEN, client)).toBe(false);
    expect(await isNicknameTaken("émile", ANA, client)).toBe(false);
  });
});

describe("nicknameFromEmail", () => {
  const free = () => false;
  it("removes invalid characters and pads short names", async () => {
    expect(await nicknameFromEmail("ana+test!@x.com", free)).toBe("anatest");
    expect(await nicknameFromEmail("a@x.com", free)).toBe("a1");
    expect(await nicknameFromEmail("+++@x.com", free)).toBe("user");
  });
  it("cuts to 24 characters", async () => {
    const name = await nicknameFromEmail(`${"a".repeat(40)}@x.com`, free);
    expect(name).toBe("a".repeat(24));
  });
  it("adds a numeric suffix on collisions", async () => {
    const taken = new Set(["ana", "ana2"]);
    expect(await nicknameFromEmail(ANA, (n) => taken.has(n))).toBe("ana3");
    const long = "b".repeat(24);
    const name = await nicknameFromEmail(`${long}@x.com`, (n) => n === long);
    expect(name).toBe(`${"b".repeat(23)}2`);
    expect(nicknameProblem(name)).toBeNull();
  });
});

describe("ProfileRepo.update nickname handling", () => {
  it("rejects a taken name but still saves avatar and level", async () => {
    const { profiles } = await setup({ [BEN]: "Ben" });
    const avatar = serializeAvatar({ ...defaultAvatar("m"), hair: "afro" });
    const error = await profiles.update(ANA, { displayName: "ben", avatar, level: "B1" });
    expect(error).toBe(NICKNAME_ERRORS.taken);
    const saved = await profiles.get(ANA);
    expect(saved.displayName).toBe("");
    expect(saved.level).toBe("B1");
    expect(parseAvatar(saved.avatar).hair).toBe("afro");
  });

  it("rejects invalid names and saves valid ones normalized", async () => {
    const { profiles } = await setup();
    expect(await profiles.update(ANA, { displayName: "x" })).toBe(NICKNAME_ERRORS.length);
    expect(await profiles.update(ANA, { displayName: "no@pe" })).toBe(NICKNAME_ERRORS.chars);
    expect(await profiles.update(ANA, { displayName: "  Ana   Ruiz " })).toBeNull();
    expect((await profiles.get(ANA)).displayName).toBe("Ana Ruiz");
  });

  it("does not re-validate an unchanged legacy name", async () => {
    const { profiles } = await setup({ [ANA]: "legacy name with a very long and weird ¡¡ title" });
    const legacy = (await profiles.get(ANA)).displayName;
    expect(await profiles.update(ANA, { displayName: legacy, level: "A2" })).toBeNull();
    expect((await profiles.get(ANA)).level).toBe("A2");
  });
});

describe("completeProfileStep", () => {
  const avatar = serializeAvatar({ ...defaultAvatar("f"), hair: "bun" });

  it("start saves nickname + avatar and sets profile_done_at", async () => {
    const { profiles, client } = await setup();
    expect(await profiles.needsProfileStep(ANA)).toBe(true);
    expect(await profiles.completeProfileStep(ANA, { firstName: "Ana", lastName: "Ruiz", nickname: " Ana  R ", avatar, skip: false })).toBeNull();
    const saved = await profiles.get(ANA);
    expect(saved.displayName).toBe("Ana R");
    expect(parseAvatar(saved.avatar).hair).toBe("bun");
    expect(await profiles.needsProfileStep(ANA)).toBe(false);
    const row = await client.execute({ sql: "SELECT profile_done_at FROM users WHERE email = ?", args: [ANA] });
    expect(Number.isNaN(Date.parse(String(row.rows[0].profile_done_at)))).toBe(false);
  });

  it("start with an invalid or taken nickname saves nothing", async () => {
    const { profiles } = await setup({ [BEN]: "Ben" });
    expect(await profiles.completeProfileStep(ANA, { firstName: "Ana", lastName: "Ruiz", nickname: "BEN", avatar, skip: false })).toBe(NICKNAME_ERRORS.taken);
    expect(await profiles.completeProfileStep(ANA, { firstName: "Ana", lastName: "Ruiz", nickname: "!", avatar, skip: false })).toBe(NICKNAME_ERRORS.length);
    const saved = await profiles.get(ANA);
    expect(saved.displayName).toBe("");
    expect(saved.avatar).toBe("");
    expect(await profiles.needsProfileStep(ANA)).toBe(true);
  });

  it("skip derives a nickname from the email, keeps the avatar, avoids collisions", async () => {
    const { profiles } = await setup({ [BEN]: "ana" });
    expect(await profiles.completeProfileStep(ANA, { firstName: "Ana", lastName: "Ruiz", nickname: "", avatar, skip: true })).toBeNull();
    const saved = await profiles.get(ANA);
    expect(saved.displayName).toBe("ana2");
    expect(parseAvatar(saved.avatar).hair).toBe("bun");
    expect(await profiles.needsProfileStep(ANA)).toBe(false);
  });

  it("skip keeps a valid current name", async () => {
    const { profiles } = await setup({ [ANA]: "Anita" });
    await profiles.completeProfileStep(ANA, { firstName: "Ana", lastName: "Ruiz", nickname: "", avatar, skip: true });
    expect((await profiles.get(ANA)).displayName).toBe("Anita");
  });
});

describe("profileStepRedirect", () => {
  it("sends unfinished users from app pages to the welcome page", () => {
    expect(profileStepRedirect("/app", false)).toBe("/app/welcome");
    expect(profileStepRedirect("/app/decks", false)).toBe("/app/welcome");
  });
  it("exempts the welcome page, APIs, other paths and finished users", () => {
    expect(profileStepRedirect("/app/welcome", false)).toBeNull();
    expect(profileStepRedirect("/api/profile", false)).toBeNull();
    expect(profileStepRedirect("/application", false)).toBeNull();
    expect(profileStepRedirect("/login", false)).toBeNull();
    expect(profileStepRedirect("/app", true)).toBeNull();
  });
});

describe("session lookup carries the profile flag", () => {
  it("SQL store: unset for new registrations, set after the step", async () => {
    const client = createClient({ url: ":memory:" });
    const store = new SqlAuthStore(client);
    await client.execute({
      sql: "INSERT INTO allowed_emails (email, created_at, added_by) VALUES (?, ?, ?)",
      args: [ANA, new Date().toISOString(), "test"],
    });
    const result = await processAuth(store, {
      stage: "register",
      email: ANA,
      password: "correct horse battery staple",
      confirm: "correct horse battery staple",
    });
    if (result.kind !== "authenticated") throw new Error("register failed");
    const hash = hashSessionToken(result.sessionToken);
    expect((await store.getSession(hash))?.profileDone).toBe(false);
    await new ProfileRepo(client).completeProfileStep(ANA, { firstName: "Ana", lastName: "Ruiz", nickname: "Ana", avatar: "", skip: false });
    expect((await store.getSession(hash))?.profileDone).toBe(true);
  });

  it("memory store: unset by default, set via helper", async () => {
    const store = new MemoryAuthStore();
    store.addAllowed(ANA);
    const result = await processAuth(store, {
      stage: "register",
      email: ANA,
      password: "correct horse battery staple",
      confirm: "correct horse battery staple",
    });
    if (result.kind !== "authenticated") throw new Error("register failed");
    const hash = hashSessionToken(result.sessionToken);
    expect((await store.getSession(hash))?.profileDone).toBe(false);
    store.markProfileDone(ANA);
    expect((await store.getSession(hash))?.profileDone).toBe(true);
  });
});
