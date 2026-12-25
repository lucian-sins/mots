/**
 * Shared streaks: two people who practise on the same days.
 *
 * One asks, the other accepts, and from that day on a day counts when both have practised in it. The length is worked out
 * from what they did (`review_logs`) and never stored, by the rule of one's own streak: seven days earn a missed one
 * (xp.ts). One clock counts the days of both, that of whoever asked, so the two always see the same number.
 *
 * It lasts as long as they share a class or a group (people.ts). A "no" is quiet: whoever asked keeps seeing an invitation
 * without an answer, and it runs out after some days as any other does.
 */

import type { Client, Row } from "@libsql/client";
import { bumpCounter } from "./cache";
import { ensureSchema, getDb } from "./db";
import type { GroupResult } from "./groups";
import { type NotifyDeps, notifyPerson } from "./notify";
import { type Person, faceOf, findPerson, listPeople, nicknameOf, shareGroupSql } from "./people";
import { DEFAULT_TIME_ZONE, addDaysToKey, isValidTimeZone, zonedDayKey } from "./time";
import { userKey } from "./user-key";
import { streakWithFreezes } from "./xp";

export const MAX_SHARED = 5;
/** Days that an invitation waits for its answer, and a shared streak for a day of both. */
export const WAIT_DAYS = 14;
const ASKS_PER_DAY = 20;
const DAY_MS = 86_400_000;

const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const yesterday = (day: string) => addDaysToKey(day, -1);

// -- counting -----------------------------------------------------------------------

export interface WeekDay {
  day: string;
  me: boolean;
  they: boolean;
  /** Missed, and the streak goes on all the same. */
  forgiven: boolean;
}

export interface SharedDays {
  days: number;
  /** Who has practised today. */
  me: boolean;
  they: boolean;
  /** This week, Monday to Sunday. */
  week: WeekDay[];
  /** The last day of both, or the day it began. */
  last: string;
}

/** `mine` and `theirs` are the days each of the two practised, `since` the first one that counts. */
export function countShared(mine: ReadonlySet<string>, theirs: ReadonlySet<string>, since: string, today: string): SharedDays {
  const both = new Set([...mine].filter((day) => day >= since && day <= today && theirs.has(day)));
  let days = streakWithFreezes(both, today, yesterday).streak;
  // Yesterday was missed, but there is a forgiven day for it: the streak is still there for them to go on with today.
  if (days === 0) days = Math.max(0, streakWithFreezes(new Set([...both, today]), today, yesterday).streak - 1);
  let first = today;
  for (let day = today, left = days; left > 0; day = yesterday(day)) {
    if (!both.has(day)) continue;
    first = day;
    left--;
  }
  const monday = addDaysToKey(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDaysToKey(monday, i);
    const counts = day >= since && day <= today;
    return { day, me: counts && mine.has(day), they: counts && theirs.has(day), forgiven: day > first && day < today && !both.has(day) };
  });
  return { days, me: mine.has(today), they: theirs.has(today), week, last: [since, ...both].reduce((a, b) => (b > a ? b : a)) };
}

// -- reading ------------------------------------------------------------------------

export interface SharedStreak extends SharedDays {
  key: string;
  name: string;
  face: string;
  today: string;
  /** I have already nudged them today. */
  nudged: boolean;
}

export interface Ask {
  key: string;
  name: string;
  face: string;
}

interface Pair {
  other: string;
  name: string;
  face: string;
  askedByMe: boolean;
  askedAt: string;
  state: "asked" | "no" | "on" | "over";
  since: string;
  timeZone: string;
  /** The last day I nudged them. */
  nudged: string;
}

/** The two in the order they are stored in: one row for each pair. */
const inOrder = (one: string, two: string): [string, string] => (one < two ? [one, two] : [two, one]);

function toPair(me: string, row: Row): Pair {
  const other = String(row.email);
  const zone = String(row.time_zone);
  return {
    other,
    name: nicknameOf(row.display_name),
    face: faceOf(row.avatar, other),
    askedByMe: row.asked_by === me,
    askedAt: String(row.asked_at),
    state: row.state === "asked" || row.state === "no" || row.state === "on" ? row.state : "over",
    since: String(row.since),
    timeZone: isValidTimeZone(zone) ? zone : DEFAULT_TIME_ZONE,
    nudged: String(row.nudged),
  };
}

/** The pairs of `me` with people they still share a class or a group with. */
async function pairsOf(client: Client, me: string): Promise<Pair[]> {
  const { rows } = await client.execute({
    sql: `SELECT s.asked_by, s.asked_at, s.state, s.since, s.time_zone, CASE WHEN s.a_id = ? THEN s.a_nudged ELSE s.b_nudged END AS nudged,
                 u.email, u.display_name, u.avatar
          FROM shared_streaks s JOIN users u ON u.email = CASE WHEN s.a_id = ? THEN s.b_id ELSE s.a_id END
          WHERE (s.a_id = ? OR s.b_id = ?) AND ${shareGroupSql("u.email")}
          ORDER BY s.since, s.asked_at DESC`,
    args: [me, me, me, me, me],
  });
  return rows.map((row) => toPair(me, row));
}

const waits = (pair: Pair, now: Date) => (pair.state === "asked" || pair.state === "no") && now.getTime() - Date.parse(pair.askedAt) < WAIT_DAYS * DAY_MS;

/** The running streaks among these pairs. One that has had no day of both for WAIT_DAYS is over. */
async function runningOf(client: Client, me: string, pairs: Pair[], now: Date): Promise<(SharedStreak & { other: string })[]> {
  const on = pairs.filter((pair) => pair.state === "on" && pair.since !== "");
  if (on.length === 0) return [];
  const who = [me, ...on.map((pair) => pair.other)];
  const from = on.reduce((first, pair) => (pair.since < first ? pair.since : first), on[0]!.since);
  const { rows } = await client.execute({
    // The first and the last answer of each UTC day tell all its local days: whatever the zone, only one midnight falls in it.
    sql: `SELECT user_id, MIN(reviewed_at) AS first, MAX(reviewed_at) AS last FROM review_logs
          WHERE user_id IN (${who.map(() => "?").join(", ")}) AND reviewed_at >= ? GROUP BY user_id, substr(reviewed_at, 1, 10)`,
    // A day earlier: the first day of a zone east of Greenwich begins before midnight UTC.
    args: [...who, `${yesterday(from)}T00:00:00.000Z`],
  });
  const times = new Map<string, Date[]>(who.map((user) => [user, []]));
  for (const row of rows) times.get(String(row.user_id))!.push(new Date(String(row.first)), new Date(String(row.last)));
  const known = new Map<string, Set<string>>();
  const daysOf = (user: string, timeZone: string) => {
    const id = `${timeZone} ${user}`;
    if (!known.has(id)) known.set(id, new Set(times.get(user)!.map((time) => zonedDayKey(time, timeZone))));
    return known.get(id)!;
  };
  return on.flatMap((pair) => {
    const today = zonedDayKey(now, pair.timeZone);
    const shared = countShared(daysOf(me, pair.timeZone), daysOf(pair.other, pair.timeZone), pair.since, today);
    if (addDaysToKey(shared.last, WAIT_DAYS) < today) return [];
    return [{ ...shared, other: pair.other, key: userKey(pair.other), name: pair.name, face: pair.face, today, nudged: pair.nudged === today }];
  });
}

const forBrowser = ({ other: _other, ...streak }: SharedStreak & { other: string }): SharedStreak => streak;

/** For the home page: the running ones, the oldest first, and the invitations to answer. */
export async function sharedStreaks(me: string, now = new Date(), client: Client = getDb()): Promise<{ on: SharedStreak[]; asked: Ask[] }> {
  await ensureSchema(client);
  const pairs = await pairsOf(client, me);
  const asked = pairs.filter((pair) => pair.state === "asked" && !pair.askedByMe && waits(pair, now));
  return {
    on: (await runningOf(client, me, pairs, now)).map(forBrowser),
    asked: asked.map((pair) => ({ key: userKey(pair.other), name: pair.name, face: pair.face })),
  };
}

/** How `me` stands with one person: nothing yet, invitation sent, invitation to answer, or a streak. */
export type Between = { state: "none" | "sent" | "asked" } | { state: "on"; streak: SharedStreak };

function between(pair: Pair | undefined, streak: SharedStreak | undefined, now: Date): Between {
  if (streak) return { state: "on", streak };
  if (!pair || !waits(pair, now)) return { state: "none" };
  if (pair.askedByMe) return { state: "sent" };
  // Declined: for the one who said no there is nothing any more.
  return { state: pair.state === "asked" ? "asked" : "none" };
}

export async function streakWith(me: string, other: string, now = new Date(), client: Client = getDb()): Promise<Between> {
  await ensureSchema(client);
  const pair = (await pairsOf(client, me)).find((one) => one.other === other);
  const [streak] = pair ? await runningOf(client, me, [pair], now) : [];
  return between(pair, streak && forBrowser(streak), now);
}

export interface Candidate extends Ask {
  place: string;
  sent: boolean;
}

/** Whom `me` can invite: everybody around who has neither a streak with them nor an invitation of theirs to answer. */
export async function candidates(me: string, now = new Date(), client: Client = getDb()): Promise<Candidate[]> {
  await ensureSchema(client);
  const [people, pairs] = await Promise.all([listPeople(me, client), pairsOf(client, me)]);
  const running = new Map((await runningOf(client, me, pairs, now)).map((streak) => [streak.other, forBrowser(streak)]));
  const pairWith = new Map(pairs.map((pair) => [pair.other, pair]));
  return people.flatMap((person) => {
    const { state } = between(pairWith.get(person.email), running.get(person.email), now);
    if (state === "on" || state === "asked") return [];
    return [{ key: person.key, name: person.name, face: person.face, place: person.places[0]?.name ?? "", sent: state === "sent" }];
  });
}

// -- doing --------------------------------------------------------------------------

export type StreakOp = "ask" | "accept" | "decline" | "nudge" | "end";
export const isStreakOp = (value: unknown): value is StreakOp => ["ask", "accept", "decline", "nudge", "end"].includes(value as string);

export interface StreakDeps extends NotifyDeps {
  timeZone?: string;
}

/** What `me` does about a shared streak with the person behind `key`. `reached`: a notification got to one of their devices. */
export async function doStreak(me: string, key: string, op: StreakOp, deps: StreakDeps = {}): Promise<GroupResult<{ reached: boolean }>> {
  const client = deps.client ?? getDb();
  const now = deps.now ?? new Date();
  const person = await findPerson(me, key, client);
  if (!person || person.email === me) return fail(404, "That person is not in any of your classes or groups.");
  if (op === "ask") return ask(client, me, person, now, deps);
  const pair = (await pairsOf(client, me)).find((one) => one.other === person.email);
  if (op === "accept") return accept(client, me, person, pair, now, deps);
  const [a, b] = inOrder(me, person.email);
  if (op === "decline") {
    await client.execute({ sql: "UPDATE shared_streaks SET state = 'no' WHERE a_id = ? AND b_id = ? AND asked_by = ? AND state = 'asked'", args: [a, b, person.email] });
    return { ok: true, value: { reached: false } };
  }
  if (op === "end") {
    await client.execute({ sql: "UPDATE shared_streaks SET state = 'over' WHERE a_id = ? AND b_id = ? AND state = 'on'", args: [a, b] });
    return { ok: true, value: { reached: false } };
  }
  const [streak] = pair ? await runningOf(client, me, [pair], now) : [];
  if (!streak) return fail(404, "You do not share a streak with that person.");
  if (streak.they) return fail(409, "That person has already practised today.");
  if (!streak.me) return fail(400, "Practise first today.");
  const mine = me === a ? "a_nudged" : "b_nudged";
  const first = await client.execute({ sql: `UPDATE shared_streaks SET ${mine} = ? WHERE a_id = ? AND b_id = ? AND ${mine} != ?`, args: [streak.today, a, b, streak.today] });
  if (Number(first.rowsAffected) === 0) return { ok: true, value: { reached: true } };
  return { ok: true, value: { reached: await notifyPerson(me, person.email, { kind: "nudge", days: streak.days }, { ...deps, client, now }) } };
}

const howMany = async (client: Client, user: string, now: Date) => (await runningOf(client, user, await pairsOf(client, user), now)).length;

async function ask(client: Client, me: string, person: Person, now: Date, deps: StreakDeps, again = false): Promise<GroupResult<{ reached: boolean }>> {
  const pair = (await pairsOf(client, me)).find((one) => one.other === person.email);
  const [streak] = pair ? await runningOf(client, me, [pair], now) : [];
  // Already so, or both had the same idea: then it begins.
  if (streak || (pair?.askedByMe && waits(pair, now))) return { ok: true, value: { reached: false } };
  if (pair && waits(pair, now)) return accept(client, me, person, pair, now, deps);
  if ((await howMany(client, me, now)) >= MAX_SHARED) return fail(400, `You can have at most ${MAX_SHARED} shared streaks.`);
  if ((await bumpCounter(`streak-ask:${me}:${now.toISOString().slice(0, 10)}`, (2 * DAY_MS) / 1000, client)) > ASKS_PER_DAY) return fail(429, "You have sent too many invitations today.");
  const [a, b] = inOrder(me, person.email);
  const zone = isValidTimeZone(deps.timeZone) ? deps.timeZone : DEFAULT_TIME_ZONE;
  const saved = await client.execute({
    // Only over what was read above: the other one may have asked in this very moment.
    sql: `INSERT INTO shared_streaks (a_id, b_id, asked_by, asked_at, state, since, time_zone) VALUES (?, ?, ?, ?, 'asked', '', ?)
          ON CONFLICT (a_id, b_id) DO UPDATE SET asked_by = excluded.asked_by, asked_at = excluded.asked_at, state = 'asked', since = '',
            time_zone = excluded.time_zone, a_nudged = '', b_nudged = ''
          WHERE shared_streaks.asked_at = ? AND shared_streaks.state = ?`,
    args: [a, b, me, now.toISOString(), zone, pair?.askedAt ?? "", pair?.state ?? ""],
  });
  if (Number(saved.rowsAffected) === 0) return again ? fail(409, "Something went wrong. Try again.") : ask(client, me, person, now, deps, true);
  return { ok: true, value: { reached: await notifyPerson(me, person.email, { kind: "asked" }, { ...deps, client, now }) } };
}

async function accept(client: Client, me: string, person: Person, pair: Pair | undefined, now: Date, deps: StreakDeps): Promise<GroupResult<{ reached: boolean }>> {
  if (pair?.state === "on") return { ok: true, value: { reached: false } };
  if (!pair || pair.askedByMe || !waits(pair, now)) return fail(404, "That invitation is no longer there.");
  if ((await howMany(client, me, now)) >= MAX_SHARED) return fail(400, `You can have at most ${MAX_SHARED} shared streaks.`);
  if ((await howMany(client, person.email, now)) >= MAX_SHARED) return fail(400, `That person already has ${MAX_SHARED} shared streaks.`);
  const [a, b] = inOrder(me, person.email);
  const saved = await client.execute({
    sql: "UPDATE shared_streaks SET state = 'on', since = ? WHERE a_id = ? AND b_id = ? AND asked_by = ? AND asked_at = ? AND state IN ('asked', 'no')",
    args: [zonedDayKey(now, pair.timeZone), a, b, person.email, pair.askedAt],
  });
  if (Number(saved.rowsAffected) === 0) return { ok: true, value: { reached: false } };
  return { ok: true, value: { reached: await notifyPerson(me, person.email, { kind: "accepted" }, { ...deps, client, now }) } };
}
