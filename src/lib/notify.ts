/**
 * Notifications on phones and computers: who has them on, what each person wants, and what is sent.
 *
 * A browser belongs to the session that turned them on: signing out, a new password or a blocked account
 * ends them there, because nothing is ever sent to a browser whose session is over.
 */

import type { Client } from "@libsql/client";
import { type Dict, type Locale, fmt, formatDate, getDict, plural } from "../i18n";
import { bumpCounter } from "./cache";
import { ensureSchema, getDb } from "./db";
import type { GroupResult } from "./groups";
import { nicknameOf } from "./people";
import { getProgress, ProgressService } from "./progress";
import { fullNameOf } from "./real-name";
import { StudyService } from "./study";
import { DEFAULT_TIME_ZONE, isValidTimeZone, zonedDayKey, zonedHour } from "./time";
import { userKey } from "./user-key";
import { type PushTarget, areBrowserKeys, isPushEndpoint, sendPush, serverKeys } from "./web-push";

export const MAX_DEVICES = 10;
/** A message that only goes out as a notification must fit in one. */
export const MAX_PUSH_TEXT = 300;
/** Messages and events of one teacher in a day. */
export const TEACHER_PUSHES_PER_DAY = 60;
/** The reminder goes out at the chosen hour or, if the clock missed it, up to this many hours later. */
const DAILY_LATE_HOURS = 2;
const AT_ONCE = 20;
/** Google answers "gone" for some seconds about a browser that has just been added: too soon to believe it. */
const NEW_DEVICE_MS = 10 * 60_000;
export const DAILY_HOURS = Array.from({ length: 16 }, (_, i) => i + 7);

const fail = (status: number, error: string) => ({ ok: false as const, status, error });
const marks = (n: number) => Array.from({ length: n }, () => "?").join(", ");

export interface PushPrefs {
  /** Decks, tests, reminders and messages of my classes. */
  classes: boolean;
  live: boolean;
  /** Shared streaks: invitations and nudges. */
  people: boolean;
  daily: boolean;
  hour: number;
}
export const PUSH_DEFAULTS: PushPrefs = { classes: true, live: true, people: true, daily: true, hour: 19 };

export interface Note {
  title: string;
  body: string;
  /** Where a tap goes, inside the app. */
  url: string;
  /** A newer one with the same tag takes its place on the phone. */
  tag: string;
}

export interface NotifyDeps {
  client?: Client;
  send?: typeof sendPush;
  now?: Date;
}

// ---------------------------------------------------------------------------
// Devices and choices
// ---------------------------------------------------------------------------

export async function saveDevice(
  userId: string,
  sessionHash: string,
  input: { endpoint: unknown; p256dh: unknown; auth: unknown },
  timeZone: string,
  client: Client = getDb(),
  at = new Date(),
): Promise<GroupResult> {
  await ensureSchema(client);
  if (!isPushEndpoint(input.endpoint) || !areBrowserKeys(input.p256dh, input.auth)) return fail(400, "This browser cannot get notifications.");
  const now = at.toISOString();
  await client.batch(
    [
      {
        // The same browser with another account now: it only gets the notifications of whoever is signed in.
        sql: `INSERT INTO push_devices (endpoint, user_id, p256dh, auth, session_hash, time_zone, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
                session_hash = excluded.session_hash, time_zone = excluded.time_zone, updated_at = excluded.updated_at`,
        args: [input.endpoint, userId, String(input.p256dh), String(input.auth), sessionHash, timeZone, now],
      },
      {
        sql: `DELETE FROM push_devices WHERE user_id = ? AND endpoint NOT IN
                (SELECT endpoint FROM push_devices WHERE user_id = ? ORDER BY updated_at DESC, endpoint LIMIT ${MAX_DEVICES})`,
        args: [userId, userId],
      },
    ],
    "write",
  );
  return { ok: true };
}

export async function forgetDevice(userId: string, endpoint: unknown, client: Client = getDb()): Promise<void> {
  await ensureSchema(client);
  await client.execute({ sql: "DELETE FROM push_devices WHERE user_id = ? AND endpoint = ?", args: [userId, typeof endpoint === "string" ? endpoint : ""] });
}

export async function getPushPrefs(userId: string, client: Client = getDb()): Promise<PushPrefs> {
  await ensureSchema(client);
  const row = (await client.execute({ sql: "SELECT classes, live, people, daily, hour FROM push_prefs WHERE user_id = ?", args: [userId] })).rows[0];
  return row ? { classes: Number(row.classes) === 1, live: Number(row.live) === 1, people: Number(row.people) === 1, daily: Number(row.daily) === 1, hour: Number(row.hour) } : PUSH_DEFAULTS;
}

export async function savePushPrefs(userId: string, input: Record<string, unknown>, client: Client = getDb()): Promise<PushPrefs> {
  const before = await getPushPrefs(userId, client);
  const flag = (key: "classes" | "live" | "people" | "daily") => (typeof input[key] === "boolean" ? (input[key] as boolean) : before[key]);
  const prefs: PushPrefs = {
    classes: flag("classes"),
    live: flag("live"),
    people: flag("people"),
    daily: flag("daily"),
    hour: DAILY_HOURS.includes(input.hour as number) ? (input.hour as number) : before.hour,
  };
  await client.execute({
    sql: `INSERT INTO push_prefs (user_id, classes, live, people, daily, hour) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT (user_id) DO UPDATE SET classes = excluded.classes, live = excluded.live, people = excluded.people, daily = excluded.daily, hour = excluded.hour`,
    args: [userId, Number(prefs.classes), Number(prefs.live), Number(prefs.people), Number(prefs.daily), prefs.hour],
  });
  return prefs;
}

// ---------------------------------------------------------------------------
// Sending
// ---------------------------------------------------------------------------

type Kind = "classes" | "live" | "people" | "daily" | "any";
interface Device extends PushTarget {
  userId: string;
  locale: Locale;
  timeZone: string;
  updatedAt: number;
}

/** Browsers that may get this kind of notification now (`userIds` null = everybody's). */
async function devicesFor(client: Client, userIds: string[] | null, kind: Kind, now: Date): Promise<Device[]> {
  const out: Device[] = [];
  const want = kind === "any" ? "1" : `COALESCE(f.${kind}, 1)`;
  const ids = userIds ? [...new Set(userIds)] : null;
  for (let i = 0; i < (ids ? ids.length : 1); i += 200) {
    const some = ids?.slice(i, i + 200) ?? [];
    const { rows } = await client.execute({
      sql: `SELECT d.endpoint, d.p256dh, d.auth, d.user_id, d.time_zone, d.updated_at, u.ui_locale
            FROM push_devices d
            JOIN sessions s ON s.token_hash = d.session_hash AND s.user_id = d.user_id AND s.expires_at > ?
            JOIN users u ON u.email = d.user_id AND COALESCE(u.blocked_at, '') = ''
            LEFT JOIN push_prefs f ON f.user_id = d.user_id
            WHERE ${want} = 1 ${ids ? `AND d.user_id IN (${marks(some.length)})` : ""}
            ORDER BY d.updated_at DESC`,
      args: [now.toISOString(), ...some],
    });
    for (const row of rows) {
      const zone = String(row.time_zone);
      out.push({
        endpoint: String(row.endpoint),
        p256dh: String(row.p256dh),
        auth: String(row.auth),
        userId: String(row.user_id),
        locale: row.ui_locale === "en" ? "en" : "es",
        timeZone: isValidTimeZone(zone) ? zone : DEFAULT_TIME_ZONE,
        updatedAt: Date.parse(String(row.updated_at)),
      });
    }
  }
  return out;
}

/** Sends to every device; browsers that are gone are forgotten. Answers with the people reached. */
async function deliver(client: Client, devices: Device[], note: (device: Device) => Note, options: { ttl: number; urgent?: boolean }, deps: NotifyDeps): Promise<Set<string>> {
  const reached = new Set<string>();
  if (devices.length === 0) return reached;
  const keys = await serverKeys(client);
  const send = deps.send ?? sendPush;
  const gone: string[] = [];
  const old = (deps.now ?? new Date()).getTime() - NEW_DEVICE_MS;
  for (let i = 0; i < devices.length; i += AT_ONCE) {
    await Promise.all(
      devices.slice(i, i + AT_ONCE).map(async (device) => {
        const outcome = await send(device, note(device), keys, options);
        if (outcome === "sent") reached.add(device.userId);
        else if (outcome === "gone" && device.updatedAt < old) gone.push(device.endpoint);
      }),
    );
  }
  for (let i = 0; i < gone.length; i += 200) {
    const some = gone.slice(i, i + 200);
    await client.execute({ sql: `DELETE FROM push_devices WHERE endpoint IN (${marks(some.length)})`, args: some });
  }
  return reached;
}

const short = (text: string, max = MAX_PUSH_TEXT) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};
const DAY = 86_400;

/** What a teacher's class hears about. `ids` gives the test of each class (one test each). */
export type ClassEvent =
  | { kind: "message"; body: string }
  | { kind: "deck"; id: string; title: string; dueAt?: string }
  | { kind: "decks"; count: number }
  | { kind: "test"; ids: Record<string, string>; title: string; dueAt?: string }
  | { kind: "live"; id: string; title: string };

interface Recipient {
  classId: string;
  className: string;
}

function classNote(t: Dict["push"], locale: Locale, event: ClassEvent, to: Recipient, teacher: string): Note {
  const from = `${teacher} · ${to.className}`;
  const due = "dueAt" in event && event.dueAt ? ` · ${fmt(t.due, { date: formatDate(event.dueAt, locale) })}` : "";
  switch (event.kind) {
    case "message":
      return { title: from, body: short(event.body), url: `/app/groups/${to.classId}`, tag: `message-${crypto.randomUUID()}` };
    case "deck":
      return { title: fmt(t.newDeck, { title: event.title }), body: from + due, url: `/app/decks/${event.id}`, tag: `deck-${event.id}` };
    case "decks":
      return { title: fmt(t.newDecks, { n: event.count }), body: from, url: "/app", tag: `decks-${to.classId}` };
    case "test":
      return { title: fmt(t.newTest, { title: event.title }), body: from + due, url: `/app/test/${event.ids[to.classId] ?? ""}`, tag: `test-${event.ids[to.classId] ?? ""}` };
    case "live":
      return { title: t.live, body: fmt(t.liveBody, { class: to.className, title: event.title }), url: `/app/live/${event.id}`, tag: "live" };
  }
}

const underCap = async (teacherId: string, client: Client, now: Date) =>
  (await bumpCounter(`push:${teacherId}:${now.toISOString().slice(0, 10)}`, 2 * DAY, client)) <= TEACHER_PUSHES_PER_DAY;

async function teacherName(client: Client, teacherId: string): Promise<string> {
  const row = (await client.execute({ sql: "SELECT first_name, last_name, display_name FROM users WHERE email = ?", args: [teacherId] })).rows[0];
  return fullNameOf(row?.first_name, row?.last_name) || String(row?.display_name ?? "").trim() || "Mots";
}

/** Students of this teacher's active classes, once each, with the first of the classes they are in. */
async function studentsOf(client: Client, teacherId: string, classIds: string[] | null): Promise<Map<string, Recipient>> {
  const { rows } = await client.execute({
    sql: `SELECT s.user_id, g.id, g.name FROM groups g
          JOIN group_members t ON t.group_id = g.id AND t.user_id = ? AND t.role IN ('owner', 'moderator')
          JOIN users u ON u.email = t.user_id AND u.teacher = 1
          JOIN group_members s ON s.group_id = g.id AND s.role = 'member'
          WHERE g.kind = 'class' AND g.archived_at = '' ${classIds ? `AND g.id IN (${marks(classIds.length)})` : ""}
          ORDER BY g.created_at, g.id`,
    args: [teacherId, ...(classIds ?? [])],
  });
  const out = new Map<string, Recipient>();
  for (const row of rows) if (!out.has(String(row.user_id))) out.set(String(row.user_id), { classId: String(row.id), className: String(row.name) });
  return out;
}

/**
 * Tell the students of these classes. For things that have just been done, so it never fails them:
 * the answer is how many people it reached (0 too when nobody has notifications on).
 */
export async function notifyClasses(teacherId: string, classIds: string[], event: ClassEvent, deps: NotifyDeps = {}): Promise<number> {
  const client = deps.client ?? getDb();
  const now = deps.now ?? new Date();
  try {
    await ensureSchema(client);
    const students = classIds.length > 0 ? await studentsOf(client, teacherId, classIds) : new Map<string, Recipient>();
    if (students.size === 0) return 0;
    const devices = await devicesFor(client, [...students.keys()], event.kind === "live" ? "live" : "classes", now);
    if (devices.length === 0 || !(await underCap(teacherId, client, now))) return 0;
    const teacher = await teacherName(client, teacherId);
    const live = event.kind === "live";
    const reached = await deliver(
      client,
      devices,
      (d) => classNote(getDict(d.locale).push, d.locale, event, students.get(d.userId)!, teacher),
      // A game that has ended is of no use; the rest can wait for a phone that is off.
      { ttl: live ? 600 : 3 * DAY, urgent: live },
      { ...deps, client },
    );
    return reached.size;
  } catch {
    console.warn("push: class notification failed");
    return 0;
  }
}

/** Decks that have just been given to a class (`shareDeck` says which): one notification, however many there are. */
export async function notifyShared(teacherId: string, classId: string, deckIds: string[], deps: NotifyDeps = {}): Promise<number> {
  if (deckIds.length === 0) return 0;
  if (deckIds.length > 1) return notifyClasses(teacherId, [classId], { kind: "decks", count: deckIds.length }, deps);
  const id = deckIds[0]!;
  const row = (await (deps.client ?? getDb()).execute({ sql: "SELECT name FROM decks WHERE id = ?", args: [id] })).rows[0];
  return notifyClasses(teacherId, [classId], { kind: "deck", id, title: String(row?.name ?? "") }, deps);
}

/** The reminder for these students (the caller has worked out who they are, see teacher-mail.ts). */
export async function notifyReminder(
  teacherId: string,
  students: string[],
  item: { kind: "deck" | "test"; id: string; title: string; dueAt: string; className: string },
  deps: NotifyDeps = {},
): Promise<number> {
  const client = deps.client ?? getDb();
  const now = deps.now ?? new Date();
  try {
    const devices = students.length > 0 ? await devicesFor(client, students, "classes", now) : [];
    if (devices.length === 0 || !(await underCap(teacherId, client, now))) return 0;
    const teacher = await teacherName(client, teacherId);
    const reached = await deliver(
      client,
      devices,
      ({ locale }) => {
        const t = getDict(locale).push;
        return {
          title: fmt(item.kind === "deck" ? t.remindDeck : t.remindTest, { title: item.title }),
          body: `${teacher} · ${item.className}${item.dueAt ? ` · ${fmt(t.due, { date: formatDate(item.dueAt, locale) })}` : ""}`,
          url: item.kind === "deck" ? `/app/decks/${item.id}` : `/app/test/${item.id}`,
          tag: `${item.kind}-${item.id}`,
        };
      },
      { ttl: DAY },
      { ...deps, client },
    );
    return reached.size;
  } catch {
    console.warn("push: reminder failed");
    return 0;
  }
}

/** A message from a teacher to one of their own students, by the opaque key of the student page. */
export async function notifyStudent(teacherId: string, key: unknown, text: unknown, deps: NotifyDeps = {}): Promise<GroupResult> {
  const client = deps.client ?? getDb();
  const now = deps.now ?? new Date();
  await ensureSchema(client);
  const body = typeof text === "string" ? text.trim() : "";
  if (!body) return fail(400, "Write a message.");
  const student = [...(await studentsOf(client, teacherId, null))].find(([email]) => userKey(email) === key);
  if (!student) return fail(404, "That student is not in any of your classes.");
  const devices = await devicesFor(client, [student[0]], "classes", now);
  if (devices.length === 0) return fail(400, "That student does not have notifications on.");
  if (!(await underCap(teacherId, client, now))) return fail(429, "You have sent too many notifications today.");
  const teacher = await teacherName(client, teacherId);
  const note: Note = { title: `${teacher} · ${student[1].className}`, body: short(body), url: "/app", tag: `message-${crypto.randomUUID()}` };
  const reached = await deliver(client, devices, () => note, { ttl: 3 * DAY }, { ...deps, client });
  return reached.size > 0 ? { ok: true } : fail(502, "The notification could not be sent. Try again in a moment.");
}

/** What one person hears about another: only ever these fixed texts, with the nickname of whoever did it. */
export type PersonEvent = { kind: "asked" } | { kind: "accepted" } | { kind: "nudge"; days: number };

/** Something about a shared streak (shared-streaks.ts decides who may do what). True when it reached one of their devices. */
export async function notifyPerson(from: string, to: string, event: PersonEvent, deps: NotifyDeps = {}): Promise<boolean> {
  const client = deps.client ?? getDb();
  try {
    const devices = await devicesFor(client, [to], "people", deps.now ?? new Date());
    if (devices.length === 0) return false;
    const row = (await client.execute({ sql: "SELECT display_name FROM users WHERE email = ?", args: [from] })).rows[0];
    const key = userKey(from);
    const reached = await deliver(
      client,
      devices,
      ({ locale }) => {
        const dict = getDict(locale);
        const t = dict.push;
        const name = nicknameOf(row?.display_name) || dict.groups.someone;
        if (event.kind === "asked") return { title: fmt(t.streakAsked, { name }), body: t.streakAskedBody, url: `/app/people/${key}`, tag: `streak-${key}` };
        if (event.kind === "accepted") return { title: fmt(t.streakAccepted, { name }), body: t.streakAcceptedBody, url: `/app/people/${key}`, tag: `streak-${key}` };
        const body = event.days > 0 ? fmt(t.nudgeBody, { days: plural(dict.plurals.days, event.days) }) : t.nudgeStart;
        return { title: fmt(t.nudge, { name }), body, url: "/app", tag: `streak-${key}` };
      },
      // A nudge is about today; the others can wait for a phone that is off.
      { ttl: event.kind === "nudge" ? 6 * 3600 : 3 * DAY },
      { ...deps, client },
    );
    return reached.size > 0;
  } catch {
    console.warn("push: a notification between two people failed");
    return false;
  }
}

/** Can this student get a teacher's notification right now? */
export async function hasPush(userId: string, client: Client = getDb(), now = new Date()): Promise<boolean> {
  await ensureSchema(client);
  return (await devicesFor(client, [userId], "classes", now)).length > 0;
}

/** "Send me one": to the devices of the person who asks. */
export async function notifyMyself(userId: string, deps: NotifyDeps = {}): Promise<GroupResult> {
  const client = deps.client ?? getDb();
  await ensureSchema(client);
  const devices = await devicesFor(client, [userId], "any", deps.now ?? new Date());
  const reached = await deliver(
    client,
    devices,
    ({ locale }) => ({ title: getDict(locale).push.testTitle, body: getDict(locale).push.testBody, url: "/app", tag: "check" }),
    { ttl: 60, urgent: true },
    { ...deps, client },
  );
  return reached.size > 0 ? { ok: true } : fail(502, "The notification could not be sent. Try again in a moment.");
}

// ---------------------------------------------------------------------------
// The daily reminder
// ---------------------------------------------------------------------------

/**
 * Called every hour. Each person hears at most once a day, around the hour they chose where they live,
 * and only when there is something to study and they have not studied yet. Calling it twice is harmless.
 */
export async function sendDailyReminders(deps: NotifyDeps = {}): Promise<number> {
  const client = deps.client ?? getDb();
  const now = deps.now ?? new Date();
  await ensureSchema(client);
  const byPerson = new Map<string, Device[]>();
  for (const device of await devicesFor(client, null, "daily", now)) byPerson.set(device.userId, [...(byPerson.get(device.userId) ?? []), device]);
  if (byPerson.size === 0) return 0;
  const chosen = new Map(
    (await client.execute("SELECT user_id, hour, daily_day FROM push_prefs")).rows.map((row) => [String(row.user_id), { hour: Number(row.hour), day: String(row.daily_day) }]),
  );
  const due = [...byPerson].filter(([user, devices]) => {
    // The device used last knows where they are.
    const { timeZone } = devices[0]!;
    const late = zonedHour(now, timeZone) - (chosen.get(user)?.hour ?? PUSH_DEFAULTS.hour);
    return late >= 0 && late <= DAILY_LATE_HOURS && chosen.get(user)?.day !== zonedDayKey(now, timeZone);
  });
  const progress = deps.client ? new ProgressService(client) : getProgress();
  const study = new StudyService(client);
  let sent = 0;
  for (let i = 0; i < due.length; i += 10) {
    await Promise.all(
      due.slice(i, i + 10).map(async ([user, devices]) => {
        try {
          const { timeZone } = devices[0]!;
          const [today, counts] = await Promise.all([progress.getTodaySummary(user, now, timeZone), study.deckCounts(user, now)]);
          const waiting = [...counts.values()].reduce((n, c) => n + c.due, 0);
          const fresh = [...counts.values()].reduce((n, c) => n + c.fresh, 0);
          if (today.doneToday > 0 || waiting + fresh === 0) return;
          const day = zonedDayKey(now, timeZone);
          const claimed = await client.execute({
            sql: `INSERT INTO push_prefs (user_id, daily_day) VALUES (?, ?)
                  ON CONFLICT (user_id) DO UPDATE SET daily_day = excluded.daily_day WHERE push_prefs.daily_day != excluded.daily_day`,
            args: [user, day],
          });
          if (Number(claimed.rowsAffected) === 0) return;
          const reached = await deliver(
            client,
            devices,
            ({ locale }) => {
              const t = getDict(locale).push;
              return {
                title: today.streak > 0 ? fmt(t.dailyStreak, { days: plural(getDict(locale).plurals.days, today.streak) }) : t.daily,
                body: waiting > 0 ? plural(t.dailyDue, waiting) : t.dailyNew,
                url: "/app",
                tag: "daily",
              };
            },
            { ttl: 4 * 3600 },
            { ...deps, client },
          );
          sent += reached.size;
        } catch {
          console.warn("push: one daily reminder failed");
        }
      }),
    );
  }
  return sent;
}
