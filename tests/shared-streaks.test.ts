import { createClient } from "@libsql/client";
import { describe, expect, it, vi } from "vitest";
import { translateMessage } from "../src/i18n";
import { ensureSchema } from "../src/lib/db";
import { type Note, saveDevice, savePushPrefs } from "../src/lib/notify";
import { MAX_SHARED, type StreakOp, WAIT_DAYS, candidates, countShared, doStreak, sharedStreaks, streakWith } from "../src/lib/shared-streaks";
import { addDaysToKey } from "../src/lib/time";
import { userKey } from "../src/lib/user-key";
import { newServerKeys, type PushTarget, type sendPush } from "../src/lib/web-push";

const [ANA, BEN, CLEO, DAN] = ["ana@x.com", "ben@x.com", "cleo@x.com", "dan@x.com"];
const AT = "2026-12-01T10:00:00.000Z";
/** "2026-12-01".."2026-12-05" */
const days = (from: string, count: number) => Array.from({ length: count }, (_, i) => addDaysToKey(from, i));
const count = (mine: string[], theirs: string[], today: string, since = "2026-12-01") => countShared(new Set(mine), new Set(theirs), since, today);

describe("counting", () => {
  it("a day counts when both have practised, and today can still come", () => {
    const five = days("2026-12-07", 5); // Monday to Friday
    expect(count(five, five, "2026-12-11")).toMatchObject({ days: 5, me: true, they: true });
    expect(count(five, five.slice(0, 4), "2026-12-11")).toMatchObject({ days: 4, me: true, they: false });
    expect(count(five, five, "2026-12-12")).toMatchObject({ days: 5, me: false, they: false });
    expect(count(five, five, "2026-12-13").days).toBe(0);
    expect(count(days("2026-12-07", 5), days("2026-12-12", 2), "2026-12-13").days).toBe(0);
  });

  it("nothing from before it began", () => {
    const month = days("2026-12-01", 15);
    expect(count(month, month, "2026-12-15", "2026-12-14").days).toBe(2);
    const { week } = count(month, month, "2026-12-15", "2026-12-15");
    expect(week.map((d) => d.me)).toEqual([false, true, false, false, false, false, false]);
  });

  it("seven days earn a missed one", () => {
    const seven = days("2026-12-01", 7);
    const after = [...seven, ...days("2026-12-09", 2)]; // the 8th is missing
    expect(count(after, after, "2026-12-10").days).toBe(9);
    // The day after the missed one the number is still there, before anybody has practised.
    expect(count(seven, seven, "2026-12-09").days).toBe(7);
    expect(count(seven, seven, "2026-12-10").days).toBe(0);
    // With six there is nothing to forgive it with.
    const six = days("2026-12-02", 6);
    expect(count([...six, "2026-12-09"], [...six, "2026-12-09"], "2026-12-09").days).toBe(1);
    expect(count(six, six, "2026-12-09").days).toBe(0);
  });

  it("the week from Monday to Sunday, with who practised and what was forgiven", () => {
    const seven = days("2026-12-01", 7); // Tuesday 1 to Monday 7
    const mine = [...seven, "2026-12-08", "2026-12-09", "2026-12-10"];
    const theirs = [...seven, "2026-12-09"];
    const { week, days: length } = count(mine, theirs, "2026-12-10");
    expect(week.map((d) => d.day)).toEqual(days("2026-12-07", 7));
    expect(week.map((d) => [d.me, d.they, d.forgiven].map(Number).join(""))).toEqual(["110", "101", "110", "100", "000", "000", "000"]);
    expect(length).toBe(8);
  });
});

async function setup(people = [ANA, BEN, CLEO]) {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  await client.execute({ sql: "INSERT INTO groups (id, name, owner_id, created_at, kind) VALUES ('k1', 'Francés A2', ?, ?, 'class')", args: [people[0]!, AT] });
  for (const email of [...people, DAN]) {
    const name = email.split("@")[0]!;
    await client.execute({ sql: "INSERT INTO users (email, password_hash, created_at, display_name, first_name, ui_locale) VALUES (?, 'x', ?, ?, 'Secreto', 'es')", args: [email, AT, name[0]!.toUpperCase() + name.slice(1)] });
    await client.execute({ sql: "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, '2027-06-01')", args: [`s-${email}`, email, AT] });
    if (email !== DAN) await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES ('k1', ?, 'member', ?)", args: [email, AT] });
  }
  const sent: { to: string; note: Note }[] = [];
  const send = (async (target: PushTarget, note: Note) => (sent.push({ to: target.endpoint.split("/").at(-1)!, note }), "sent")) as unknown as typeof sendPush;
  let now = new Date("2026-12-14T18:00:00.000Z"); // a Monday
  const { publicKey: p256dh } = newServerKeys();
  return {
    client,
    sent,
    at: (iso: string) => (now = new Date(iso)),
    phone: (email: string) => saveDevice(email, `s-${email}`, { endpoint: `https://web.push.apple.com/${email.split("@")[0]}`, p256dh, auth: "BTBZMqHH6r4Tts7J_aSIgg" }, "Europe/Madrid", client, new Date(AT)),
    act: (me: string, op: StreakOp, other: string, timeZone = "Europe/Madrid") => doStreak(me, userKey(other), op, { client, send, now, timeZone }),
    practise: async (iso: string, ...who: string[]) => {
      for (const email of who) await client.execute({ sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at) VALUES (?, 'c', ?, 'd', 3, ?)", args: [`${email}-${iso}`, email, iso] });
    },
    home: (me: string) => sharedStreaks(me, now, client),
    state: async (me: string, other: string) => (await streakWith(me, other, now, client)).state,
    streak: async (me: string, other: string) => {
      const result = await streakWith(me, other, now, client);
      return result.state === "on" ? result.streak : null;
    },
    invitable: async (me: string) => (await candidates(me, now, client)).map((c) => `${c.name}${c.sent ? "*" : ""}`),
  };
}

describe("a shared streak", () => {
  it("is asked for, accepted, and counts from that day", async () => {
    const s = await setup();
    await s.practise("2026-12-13T10:00:00.000Z", ANA, BEN);
    expect(await s.act(ANA, "ask", BEN)).toEqual({ ok: true, value: { reached: false } });
    expect([await s.state(ANA, BEN), await s.state(BEN, ANA)]).toEqual(["sent", "asked"]);
    expect(await s.home(ANA)).toEqual({ on: [], asked: [] });
    expect((await s.home(BEN)).asked).toMatchObject([{ key: userKey(ANA), name: "Ana" }]);
    expect(await s.invitable(ANA)).toEqual(["Ben*", "Cleo"]);
    expect(await s.invitable(BEN)).toEqual(["Cleo"]);

    expect(await s.act(BEN, "accept", ANA)).toMatchObject({ ok: true });
    await s.practise("2026-12-14T19:00:00.000Z", ANA, BEN);
    s.at("2026-12-15T09:00:00.000Z");
    await s.practise("2026-12-15T08:00:00.000Z", ANA);
    expect(await s.streak(ANA, BEN)).toMatchObject({ name: "Ben", days: 1, me: true, they: false, today: "2026-12-15", nudged: false });
    expect(await s.streak(BEN, ANA)).toMatchObject({ name: "Ana", days: 1, me: false, they: true });
    expect((await s.home(ANA)).on).toMatchObject([{ key: userKey(BEN), days: 1 }]);
    expect(await s.invitable(ANA)).toEqual(["Cleo"]);
    expect(JSON.stringify([await s.home(ANA), await s.home(BEN), await candidates(ANA, new Date(AT), s.client)])).not.toMatch(/@|Secreto/);
  });

  it("begins at once when both ask", async () => {
    const s = await setup();
    await s.act(ANA, "ask", BEN);
    expect(await s.act(BEN, "ask", ANA)).toMatchObject({ ok: true });
    expect([await s.state(ANA, BEN), await s.state(BEN, ANA)]).toEqual(["on", "on"]);
    expect((await s.client.execute("SELECT COUNT(*) AS n FROM shared_streaks")).rows[0]!.n).toBe(1);
  });

  it("is only for people of the same class or group, and ends with that", async () => {
    const s = await setup();
    for (const op of ["ask", "accept", "decline", "nudge", "end"] as const) expect(await s.act(ANA, op, DAN)).toMatchObject({ ok: false, status: 404 });
    expect(await s.act(ANA, "ask", ANA)).toMatchObject({ ok: false, status: 404 });
    await s.act(ANA, "ask", BEN);
    await s.act(BEN, "accept", ANA);
    await s.client.execute({ sql: "DELETE FROM group_members WHERE user_id = ?", args: [BEN] });
    expect(await s.home(ANA)).toEqual({ on: [], asked: [] });
    expect(await s.act(ANA, "nudge", BEN)).toMatchObject({ status: 404 });
  });

  it("does not tell anybody about a no", async () => {
    const s = await setup();
    await s.phone(ANA);
    await s.act(ANA, "ask", BEN);
    expect(await s.act(BEN, "decline", ANA)).toMatchObject({ ok: true });
    expect((await s.home(BEN)).asked).toEqual([]);
    expect([await s.state(ANA, BEN), await s.state(BEN, ANA)]).toEqual(["sent", "none"]);
    // Asking again does not reach them a second time.
    await s.phone(BEN);
    await s.act(ANA, "ask", BEN);
    expect(s.sent).toEqual([]);
    expect((await s.home(BEN)).asked).toEqual([]);
    // They can change their mind.
    await s.act(BEN, "ask", ANA);
    expect(await s.state(ANA, BEN)).toBe("on");
    // Only who was asked can answer.
    await s.act(CLEO, "ask", ANA);
    expect(await s.act(CLEO, "accept", ANA)).toMatchObject({ ok: false, status: 404 });
    await s.act(CLEO, "decline", ANA);
    expect(await s.state(ANA, CLEO)).toBe("asked");
  });

  it("runs out: an invitation without an answer, a streak without days", async () => {
    const s = await setup();
    await s.act(ANA, "ask", BEN);
    await s.act(ANA, "ask", CLEO);
    await s.act(CLEO, "accept", ANA);
    s.at("2026-12-27T18:00:00.000Z");
    expect([await s.state(ANA, BEN), await s.state(ANA, CLEO)]).toEqual(["sent", "on"]);
    s.at(`2026-12-${14 + WAIT_DAYS + 1}T18:00:00.000Z`);
    expect([await s.state(ANA, BEN), await s.state(BEN, ANA), await s.state(ANA, CLEO)]).toEqual(["none", "none", "none"]);
    expect(await s.act(BEN, "accept", ANA)).toMatchObject({ ok: false, status: 404 });
    expect(await s.act(ANA, "ask", CLEO)).toMatchObject({ ok: true });
    expect(await s.state(CLEO, ANA)).toBe("asked");
  });

  it("can be ended by either, and begun again from nothing", async () => {
    const s = await setup();
    await s.act(ANA, "ask", BEN);
    await s.act(BEN, "accept", ANA);
    await s.practise("2026-12-14T19:00:00.000Z", ANA, BEN);
    expect(await s.act(BEN, "end", ANA)).toMatchObject({ ok: true });
    expect([await s.state(ANA, BEN), await s.state(BEN, ANA)]).toEqual(["none", "none"]);
    s.at("2026-12-15T18:00:00.000Z");
    await s.act(ANA, "ask", BEN);
    await s.act(BEN, "accept", ANA);
    expect((await s.streak(ANA, BEN))!.days).toBe(0);
  });

  it(`are ${MAX_SHARED} at most, for both`, async () => {
    const friends = Array.from({ length: MAX_SHARED + 1 }, (_, i) => `f${i}@x.com`);
    const s = await setup([ANA, BEN, ...friends]);
    for (const friend of friends) await s.act(ANA, "ask", friend);
    for (const friend of friends.slice(0, MAX_SHARED)) expect(await s.act(friend, "accept", ANA)).toMatchObject({ ok: true });
    expect(await s.act(friends[MAX_SHARED]!, "accept", ANA)).toMatchObject({ ok: false, error: `That person already has ${MAX_SHARED} shared streaks.` });
    expect(await s.act(ANA, "ask", BEN)).toMatchObject({ ok: false, error: `You can have at most ${MAX_SHARED} shared streaks.` });
    await s.act(BEN, "ask", ANA);
    expect(await s.act(ANA, "accept", BEN)).toMatchObject({ ok: false, error: `You can have at most ${MAX_SHARED} shared streaks.` });
    await s.act(ANA, "end", friends[0]!);
    expect(await s.act(ANA, "accept", BEN)).toMatchObject({ ok: true });
  });

  it("counts the days of both by one clock", async () => {
    const s = await setup();
    s.at("2026-12-14T10:00:00.000Z");
    await s.act(ANA, "ask", BEN, "America/New_York");
    await s.act(BEN, "accept", ANA, "Asia/Tokyo");
    // 03:00 UTC on the 15th is still the 14th in New York, and already the 15th in Tokyo.
    await s.practise("2026-12-15T03:00:00.000Z", ANA);
    await s.practise("2026-12-14T15:00:00.000Z", BEN);
    s.at("2026-12-15T03:30:00.000Z");
    for (const [me, other] of [[ANA, BEN], [BEN, ANA]] as const) expect(await s.streak(me, other)).toMatchObject({ today: "2026-12-14", days: 1, me: true, they: true });
    // One UTC day with answers on both sides of that clock's midnight, and some in between: two days.
    for (const hour of ["04:59", "05:01", "12:00", "23:00"]) await s.practise(`2026-12-15T${hour}:00.000Z`, ANA, BEN);
    s.at("2026-12-15T23:30:00.000Z");
    expect(await s.streak(ANA, BEN)).toMatchObject({ today: "2026-12-15", days: 2 });
  });
});

describe("notifications between two people", () => {
  it("tell them of an invitation, a yes and a nudge, with the nickname only", async () => {
    const s = await setup();
    await s.phone(ANA);
    await s.phone(BEN);
    expect(await s.act(ANA, "ask", BEN)).toEqual({ ok: true, value: { reached: true } });
    await s.act(BEN, "accept", ANA);
    await s.practise("2026-12-14T17:00:00.000Z", ANA, BEN);
    s.at("2026-12-15T18:00:00.000Z");
    // Not before I have practised myself.
    expect(await s.act(ANA, "nudge", BEN)).toMatchObject({ ok: false, status: 400 });
    await s.practise("2026-12-15T17:00:00.000Z", ANA);
    expect(await s.act(BEN, "nudge", ANA)).toMatchObject({ ok: false, status: 409 });
    expect(await s.act(ANA, "nudge", BEN)).toEqual({ ok: true, value: { reached: true } });
    expect((await s.streak(ANA, BEN))!.nudged).toBe(true);
    expect((await s.streak(BEN, ANA))!.nudged).toBe(false);
    await s.act(ANA, "nudge", BEN); // once a day
    expect(s.sent).toEqual([
      { to: "ben", note: { title: "Ana te invita a una racha", body: "Cuenta cada día que practiquéis los dos.", url: `/app/people/${userKey(ANA)}`, tag: `streak-${userKey(ANA)}` } },
      { to: "ana", note: { title: "Ben ha aceptado tu invitación", body: "Vuestra racha empieza hoy.", url: `/app/people/${userKey(BEN)}`, tag: `streak-${userKey(BEN)}` } },
      { to: "ben", note: { title: "Ana ya ha practicado hoy", body: "Practica tú también y seguís con la racha de 1 día.", url: "/app", tag: `streak-${userKey(ANA)}` } },
    ]);
    s.at("2026-12-16T18:00:00.000Z");
    await s.practise("2026-12-16T17:00:00.000Z", ANA);
    await s.act(ANA, "nudge", BEN);
    expect(s.sent.at(-1)!.note.body).toBe("Practica tú también y empezáis la racha.");
  });

  it("respect who does not want them", async () => {
    const s = await setup();
    await s.phone(BEN);
    await savePushPrefs(BEN, { people: false }, s.client);
    expect(await s.act(ANA, "ask", BEN)).toEqual({ ok: true, value: { reached: false } });
    expect((await s.home(BEN)).asked).toHaveLength(1);
    expect(s.sent).toEqual([]);
  });

  it("have a limit of invitations for each day", async () => {
    const many = Array.from({ length: 21 }, (_, i) => `f${i}@x.com`);
    const s = await setup([ANA, ...many]);
    for (const friend of many.slice(0, 20)) expect(await s.act(ANA, "ask", friend)).toMatchObject({ ok: true });
    expect(await s.act(ANA, "ask", many[20]!)).toMatchObject({ ok: false, status: 429 });
  });
});

describe("the requests", () => {
  it("are for who is signed in, about somebody of theirs, and say what is wrong", async () => {
    vi.stubEnv("TURSO_DATABASE_URL", ":memory:");
    const people = await import("../src/pages/api/people/index");
    const one = await import("../src/pages/api/people/[key]");
    const call = async (route: unknown, body?: object, email = ANA, key = userKey(BEN)) => {
      const request = new Request("http://localhost/api/people", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
      const response = await (route as (context: unknown) => Promise<Response>)({ request, params: { key }, locals: { user: email ? { email } : null, timeZone: "Europe/Madrid" } });
      return [response.status, await response.json()] as const;
    };
    for (const [route, body] of [[people.GET], [people.POST, { op: "told" }], [one.POST, { op: "ask" }]] as const) expect((await call(route, body, ""))[0]).toBe(401);
    expect(await call(people.GET)).toEqual([200, { people: [] }]);
    expect((await call(people.POST, { op: "x" }))[0]).toBe(400);
    expect(await call(people.POST, { op: "told" })).toEqual([200, { ok: true }]);
    expect((await call(one.POST, { op: "x" }))[0]).toBe(400);
    expect(await call(one.POST, { op: "ask" })).toEqual([404, { error: "That person is not in any of your classes or groups." }]);
    vi.unstubAllEnvs();
  });

  it("have every answer in Spanish too", () => {
    for (const text of [
      "That person is not in any of your classes or groups.",
      "You do not share a streak with that person.",
      "That person has already practised today.",
      "Practise first today.",
      `You can have at most ${MAX_SHARED} shared streaks.`,
      `That person already has ${MAX_SHARED} shared streaks.`,
      "You have sent too many invitations today.",
      "That invitation is no longer there.",
      "Something went wrong. Try again.",
    ])
      expect(translateMessage(text, "es"), text).not.toBe(text);
  });
});
