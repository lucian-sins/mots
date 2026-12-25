import { createDecipheriv, createECDH, createHmac, createPublicKey, randomBytes, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { createClient } from "@libsql/client";
import { describe, expect, it, vi } from "vitest";
import { ClassAccessRepo } from "../src/lib/class-access";
import { ClassRepo } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { type Note, TEACHER_PUSHES_PER_DAY, forgetDevice, getPushPrefs, hasPush, notifyClasses, notifyMyself, notifyReminder, notifyStudent, saveDevice, savePushPrefs, sendDailyReminders } from "../src/lib/notify";
import { userKey } from "../src/lib/user-key";
import { type PushOutcome, type PushTarget, areBrowserKeys, encryptPush, isPushEndpoint, newServerKeys, sendPush, serverKeys, vapidHeader } from "../src/lib/web-push";

const b = (text: string) => Buffer.from(text, "base64url");
const [TEA, OTHER, ANA, BEN] = ["tea@x.com", "other@x.com", "ana@x.com", "ben@x.com"];
/** 19:30 in Madrid. */
const NOW = new Date("2026-12-20T18:30:00.000Z");

function browser(name: string) {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const auth = randomBytes(16);
  return { ecdh, secret: auth, endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: ecdh.getPublicKey("base64url"), auth: auth.toString("base64url") };
}

/** What the browser does with a message. */
function open(body: Buffer, to: ReturnType<typeof browser>): string {
  const mac = (key: Buffer, ...parts: (Buffer | string)[]) => parts.reduce((h, p) => h.update(p), createHmac("sha256", key)).digest();
  const sender = body.subarray(21, 86);
  const ikm = mac(mac(to.secret, to.ecdh.computeSecret(sender)), "WebPush: info\0", to.ecdh.getPublicKey(), sender, "\x01");
  const prk = mac(body.subarray(0, 16), ikm);
  const d = createDecipheriv("aes-128-gcm", mac(prk, "Content-Encoding: aes128gcm\0\x01").subarray(0, 16), mac(prk, "Content-Encoding: nonce\0\x01").subarray(0, 12));
  d.setAuthTag(body.subarray(-16));
  const plain = Buffer.concat([d.update(body.subarray(86, -16)), d.final()]);
  expect(plain.at(-1)).toBe(2);
  return plain.subarray(0, -1).toString("utf8");
}

describe("web push", () => {
  it("encrypts exactly as the example of RFC 8291", () => {
    const body = encryptPush(
      { p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4", auth: "BTBZMqHH6r4Tts7J_aSIgg" },
      "When I grow up, I want to be a watermelon",
      { privateKey: b("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), salt: b("DGv6ra1nlYgDCS1FRnbzlw") },
    );
    expect(body.toString("base64url")).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });

  it("only the browser it is for can read it", () => {
    const to = browser("a");
    const text = JSON.stringify({ title: "Nuevo examen: ¡Más café!" });
    expect(open(encryptPush(to, text), to)).toBe(text);
    expect(() => open(encryptPush(browser("b"), text), to)).toThrow();
  });

  it("signs who sends it", () => {
    const keys = newServerKeys();
    const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(vapidHeader("https://web.push.apple.com/abc", keys, NOW.getTime()))!;
    const [head, claims, signature] = token!.split(".");
    expect(key).toBe(keys.publicKey);
    expect(JSON.parse(b(claims!).toString())).toMatchObject({ aud: "https://web.push.apple.com", exp: NOW.getTime() / 1000 + 43_200 });
    const pub = createPublicKey({ key: { ...keys.jwk, d: undefined } as never, format: "jwk" });
    expect(verify("sha256", Buffer.from(`${head}.${claims}`), { key: pub, dsaEncoding: "ieee-p1363" }, b(signature!))).toBe(true);
  });

  it("only calls the push services of the browsers", async () => {
    for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/x", "https://db5p.notify.windows.com/w/?token=x"])
      expect(isPushEndpoint(ok), ok).toBe(true);
    for (const bad of ["http://fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "https://fcm.googleapis.com.evil.com/x", "https://evilpush.apple.com/x", "https://a@web.push.apple.com/x", "https://127.0.0.1/x", "x", null])
      expect(isPushEndpoint(bad), String(bad)).toBe(false);
    const fetchImpl = vi.fn();
    expect(await sendPush({ ...browser("a"), endpoint: "https://10.0.0.1/x" }, {}, newServerKeys(), { ttl: 1 }, fetchImpl as never)).toBe("gone");
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(areBrowserKeys(browser("a").p256dh, browser("a").auth)).toBe(true);
    expect(areBrowserKeys(Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 1)]).toString("base64url"), browser("a").auth)).toBe(false);
  });

  it("knows a browser that is gone from one that failed", async () => {
    const answer = (status: number) => sendPush(browser("a"), { title: "x" }, newServerKeys(), { ttl: 60 }, (async () => new Response(null, { status })) as never);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect([await answer(201), await answer(410), await answer(404), await answer(500), await answer(302)]).toEqual(["sent", "gone", "gone", "failed", "failed"]);
    warn.mockRestore();
  });
});

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [TEA, OTHER, ANA, BEN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, created_at, teacher, first_name, display_name, ui_locale) VALUES (?, 'x', ?, ?, ?, ?, ?)",
      args: [email, "2026-01-01T00:00:00.000Z", email === TEA || email === OTHER ? 1 : 0, email.split("@")[0]!, email.split("@")[0]!, email === BEN ? "en" : "es"],
    });
    await client.execute({ sql: "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)", args: [`s-${email}`, email, "2026-12-01T00:00:00.000Z", "2027-01-01T00:00:00.000Z"] });
  }
  const classes = new ClassRepo(client);
  const made = await classes.createClass(TEA, { name: "A1", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 3 });
  if (!made.ok) throw new Error(made.error);
  const classId = made.value.id;
  await classes.addStudents(TEA, classId, [ANA, BEN]);
  const on = (user: string, name = user.split("@")[0]!, zone = "Europe/Madrid") => saveDevice(user, `s-${user}`, browser(name), zone, client, new Date("2026-12-19T10:00:00.000Z"));
  const sent: { to: string; note: Note }[] = [];
  let outcome: PushOutcome = "sent";
  const send = (async (target: PushTarget, note: Note) => {
    sent.push({ to: target.endpoint.split("/").at(-1)!, note });
    return outcome;
  }) as unknown as typeof sendPush;
  return { client, classId, on, sent, deps: { client, send, now: NOW }, answer: (o: PushOutcome) => (outcome = o) };
}

const MESSAGE = { kind: "message", body: "Mañana  no hay clase" } as const;

describe("notifications of a class", () => {
  it("reach the students who have them on, in their language, once each", async () => {
    const s = await setup();
    expect(await notifyClasses(TEA, [s.classId], MESSAGE, s.deps)).toBe(0);
    await s.on(ANA);
    await s.on(ANA, "ana-laptop");
    await s.on(BEN);
    await s.on(TEA);
    expect(await notifyClasses(TEA, [s.classId], { kind: "test", ids: { [s.classId]: "t1" }, title: "La maison", dueAt: "2026-12-22" }, s.deps)).toBe(2);
    expect(s.sent.map((m) => m.to).sort()).toEqual(["ana", "ana-laptop", "ben"]);
    expect(s.sent.find((m) => m.to === "ana")!.note).toMatchObject({ title: "Nuevo examen: La maison", url: "/app/test/t1", body: expect.stringMatching(/^tea · A1 · hasta el /) });
    expect(s.sent.find((m) => m.to === "ben")!.note.title).toBe("New test: La maison");
    s.sent.length = 0;
    await notifyClasses(TEA, [s.classId], MESSAGE, s.deps);
    expect(s.sent[0]!.note).toMatchObject({ title: "tea · A1", body: "Mañana no hay clase", url: `/app/groups/${s.classId}` });
  });

  it("never go out for somebody else's class", async () => {
    const s = await setup();
    await s.on(ANA);
    expect(await notifyClasses(OTHER, [s.classId], MESSAGE, s.deps)).toBe(0);
    expect(await notifyClasses(ANA, [s.classId], MESSAGE, s.deps)).toBe(0);
    expect(await notifyStudent(OTHER, userKey(ANA), "hola", s.deps)).toMatchObject({ ok: false, status: 404 });
    expect(s.sent).toEqual([]);
  });

  it("stop with the session, a block or the person's own choice", async () => {
    const s = await setup();
    await s.on(ANA);
    await s.on(BEN);
    await savePushPrefs(BEN, { classes: false }, s.client);
    expect(await notifyClasses(TEA, [s.classId], MESSAGE, s.deps)).toBe(1);
    expect(await notifyClasses(TEA, [s.classId], { kind: "live", id: "g1", title: "x" }, s.deps)).toBe(2);
    await s.client.execute({ sql: "DELETE FROM sessions WHERE user_id = ?", args: [ANA] });
    await s.client.execute({ sql: "UPDATE users SET blocked_at = '2026-12-19' WHERE email = ?", args: [BEN] });
    expect(await notifyClasses(TEA, [s.classId], { kind: "live", id: "g1", title: "x" }, s.deps)).toBe(0);
    expect(await hasPush(ANA, s.client, NOW)).toBe(false);
  });

  it("to one student say when they cannot arrive", async () => {
    const s = await setup();
    expect(await notifyStudent(TEA, userKey(ANA), " ", s.deps)).toMatchObject({ status: 400 });
    expect(await notifyStudent(TEA, userKey(ANA), "hola", s.deps)).toMatchObject({ status: 400 });
    await s.on(ANA);
    expect(await notifyStudent(TEA, userKey(ANA), "a".repeat(900), s.deps)).toEqual({ ok: true });
    expect(s.sent[0]!.note.body).toHaveLength(300);
    s.answer("failed");
    expect(await notifyStudent(TEA, userKey(ANA), "hola", s.deps)).toMatchObject({ status: 502 });
    s.answer("gone");
    await notifyStudent(TEA, userKey(ANA), "hola", s.deps);
    expect(await hasPush(ANA, s.client, NOW)).toBe(false);
    // Just added: Google may still say it does not know it.
    await saveDevice(ANA, `s-${ANA}`, browser("new"), "Europe/Madrid", s.client, NOW);
    expect(await notifyStudent(TEA, userKey(ANA), "hola", s.deps)).toMatchObject({ status: 502 });
    expect(await hasPush(ANA, s.client, NOW)).toBe(true);
  });

  it("have a limit for each teacher and day", async () => {
    const s = await setup();
    await s.on(ANA);
    for (let i = 0; i < TEACHER_PUSHES_PER_DAY; i++) await notifyClasses(TEA, [s.classId], MESSAGE, s.deps);
    expect(s.sent).toHaveLength(TEACHER_PUSHES_PER_DAY);
    expect(await notifyClasses(TEA, [s.classId], MESSAGE, s.deps)).toBe(0);
    expect(await notifyStudent(TEA, userKey(ANA), "hola", s.deps)).toMatchObject({ status: 429 });
  });

  it("remind about a deck or a test, and never break what was done", async () => {
    const s = await setup();
    await s.on(ANA);
    const item = { kind: "test", id: "t1", title: "Repaso", dueAt: "", className: "A1" } as const;
    expect(await notifyReminder(TEA, [ANA, BEN], item, s.deps)).toBe(1);
    expect(s.sent[0]!.note).toMatchObject({ title: "Examen pendiente: Repaso", url: "/app/test/t1" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const broken = { ...s.deps, send: (async () => Promise.reject(new Error("x"))) as unknown as typeof sendPush };
    expect(await notifyReminder(TEA, [ANA], item, broken)).toBe(0);
    warn.mockRestore();
  });
});

describe("devices and choices", () => {
  it("a browser belongs to whoever turned it on last", async () => {
    const s = await setup();
    const shared = browser("shared");
    await saveDevice(ANA, `s-${ANA}`, shared, "Europe/Madrid", s.client);
    await saveDevice(BEN, `s-${BEN}`, shared, "Europe/Madrid", s.client);
    expect([await hasPush(ANA, s.client, NOW), await hasPush(BEN, s.client, NOW)]).toEqual([false, true]);
    await forgetDevice(ANA, shared.endpoint, s.client);
    expect(await hasPush(BEN, s.client, NOW)).toBe(true);
    await forgetDevice(BEN, shared.endpoint, s.client);
    expect(await notifyMyself(BEN, s.deps)).toMatchObject({ ok: false });
    expect(await saveDevice(BEN, "s", { ...shared, endpoint: "https://evil.test/x" }, "Europe/Madrid", s.client)).toMatchObject({ status: 400 });
  });

  it("keep the last ten and one key pair for good", async () => {
    const s = await setup();
    for (let i = 0; i < 12; i++) await s.on(ANA, `d${i}`);
    expect((await s.client.execute("SELECT endpoint FROM push_devices")).rows).toHaveLength(10);
    const [one, two] = await Promise.all([serverKeys(s.client), serverKeys(s.client)]);
    expect(one).toEqual(two);
  });

  it("only take sensible choices", async () => {
    const s = await setup();
    expect(await savePushPrefs(ANA, { live: false, hour: 3, daily: "no" }, s.client)).toEqual({ classes: true, live: false, people: true, daily: true, hour: 19 });
    await savePushPrefs(ANA, { hour: 8, people: false }, s.client);
    expect(await getPushPrefs(ANA, s.client)).toEqual({ classes: true, live: false, people: false, daily: true, hour: 8 });
  });
});

describe("the daily reminder", () => {
  async function withDeck() {
    const s = await setup();
    const decks = new DeckRepo(s.client);
    const { id } = await decks.createDeck(TEA, { name: "Básico", mode: "esfr", articleMode: "none" });
    await decks.addCards(TEA, id, [{ text: "perro", answer: "chien" }, { text: "gato", answer: "chat" }]);
    await new ClassAccessRepo(s.client).assignDeck(TEA, id, [s.classId], "");
    for (const user of [ANA, BEN]) await decks.setStudying(user, id, true);
    const card = (await decks.listCards(TEA, id))[0]!.id;
    return { ...s, deckId: id, card };
  }
  const at = (hour: string, day = "20") => new Date(`2026-12-${day}T${hour}:05:00.000Z`);

  it("goes out once a day, at each person's hour where they live", async () => {
    const s = await withDeck();
    await s.on(ANA);
    await s.on(BEN, "ben", "America/New_York");
    const run = (now: Date) => sendDailyReminders({ ...s.deps, now });
    expect(await run(at("17"))).toBe(0); // 18:05 in Madrid
    expect(await run(at("18"))).toBe(1);
    expect(s.sent.map((m) => m.to)).toEqual(["ana"]);
    expect(s.sent[0]!.note).toMatchObject({ title: "Es hora de repasar", url: "/app" });
    expect(await run(at("18"))).toBe(0);
    expect(await run(at("19"))).toBe(0);
    expect(await run(at("00", "21"))).toBe(1); // 19:05 in New York
    expect(await run(at("18", "21"))).toBe(1);
  });

  it("says nothing to who has studied, has nothing to study or does not want it", async () => {
    const s = await withDeck();
    await s.on(ANA);
    await s.on(OTHER); // no decks
    await s.on(BEN);
    await savePushPrefs(BEN, { daily: false }, s.client);
    await s.client.execute({
      sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, correct, duration_ms) VALUES ('r', ?, ?, ?, 3, ?, 1, 1000)",
      args: [s.card, ANA, s.deckId, "2026-12-20T09:00:00.000Z"],
    });
    expect(await sendDailyReminders(s.deps)).toBe(0);
    expect(s.sent).toEqual([]);
  });
});

it("only an admin can ask for a test notification", async () => {
  vi.stubEnv("TURSO_DATABASE_URL", ":memory:");
  const { POST } = await import("../src/pages/api/push");
  const ask = (role: "admin" | "member", isSuperuser = false) =>
    POST({
      request: new Request("http://localhost/api/push", { method: "POST", headers: { "Content-Type": "application/json", cookie: "sid=x" }, body: '{"op":"check"}' }),
      locals: { user: { email: ANA, role, isSuperuser }, timeZone: "UTC" },
    } as never) as Promise<Response>;
  expect((await ask("member")).status).toBe(403);
  // Allowed, but with no device to send it to.
  expect([(await ask("admin")).status, (await ask("member", true)).status]).toEqual([502, 502]);
  vi.unstubAllEnvs();
});

it("a tap only opens pages of the app", () => {
  const sandbox: { self: { MotsRules?: { noteOf(raw: unknown): Note } } } = { self: {} };
  runInNewContext(readFileSync(new URL("../public/sw-rules.js", import.meta.url), "utf8"), sandbox);
  const { noteOf } = sandbox.self.MotsRules!;
  expect(noteOf({ title: "Hola", body: "x", tag: "t", url: "/app/test/a-1" })).toEqual({ title: "Hola", body: "x", tag: "t", url: "/app/test/a-1" });
  for (const url of ["https://evil.test", "//evil.test", "/app//../logout?x", "/appx", "javascript:1", 4]) expect(noteOf({ url }).url).toBe("/app");
  expect(noteOf(null)).toEqual({ title: "Mots", body: "", tag: "", url: "/app" });
});
