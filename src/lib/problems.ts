/**
 * What goes wrong in the app: written down once per problem, and told to the owner by email.
 *
 *   server   a page or an API call broke
 *   browser  a script broke on somebody's device (scripts/problems.ts)
 *   service  something the app depends on does not answer (dictionary, AI, voice, email)
 *   copy     the nightly copy: `failed`, or `less` data in it than the night before (backup.ts)
 *
 * The owner is MOTS_SUPERUSER_EMAIL. One email per problem; another only a week later, or when a problem
 * marked as solved comes back. Nothing personal is kept or sent: addresses, codes and what follows a "?"
 * are cut out first. Reporting never throws and never changes what the visitor gets.
 */

import { createHash } from "node:crypto";
import type { Client } from "@libsql/client";
import type { APIContext, MiddlewareNext } from "astro";
import { DEFAULT_LOCALE, fmt, getDict, type Locale } from "../i18n";
import { superuserEmail } from "./admin";
import { bumpCounter } from "./cache";
import { APP_URL, IS_PROD } from "./config";
import { ensureSchema, getDb } from "./db";
import { mailConfigured, sendMail, type MailMessage } from "./mail";
import { getUserLocale } from "./prefs";

export type ProblemSource = "server" | "browser" | "service" | "copy";
export type ProblemKind = keyof ReturnType<typeof getDict>["problems"]["what"];

export interface Problem {
  source: ProblemSource;
  /** Route or page, with ids as [id]. For `copy`: failed | less. */
  place: string;
  error: unknown;
  /** The browser's own stack, when `error` is only its message. */
  stack?: string;
  /** Device, version: anything that helps and is not personal. */
  about?: string;
  /** Opaque id of the person (user-key.ts), only to count how many people it happens to. */
  person?: string;
}

export interface ProblemDeps {
  client?: Client;
  now?: Date;
  send?: (message: MailMessage, idempotencyKey: string) => Promise<boolean>;
  /** Who is told. Default: the superuser, in production, when email is set up. */
  owner?: string;
}

const DAY_MS = 86_400_000;
const MAIL_AGAIN_MS = 7 * DAY_MS;
const FORGET_MS = 60 * DAY_MS;
/** Passwords and teachers share the same daily allowance of emails (100). */
const MAILS_PER_DAY = 8;
/** Longer than this to write a line down: the database does not answer. */
const REPORT_MS = 5_000;
const ALARM_MS = 10 * 60_000;

/** One hiccup on one phone, or of a dictionary, is not worth an email. */
const BROWSER_TIMES = 3;
const BROWSER_PEOPLE = 2;
const SERVICE_TIMES_A_DAY = 10;

// ---------------------------------------------------------------------------
// Text without anything personal
// ---------------------------------------------------------------------------

export function clean(text: string, max: number): string {
  return text
    // Not the "@" of a package in the path of a file.
    .replace(/[^\s@<>"'()=/:]+@[^\s@<>"'()/:]+\.[a-z]{2,}/gi, "[email]")
    .replace(/((?:https?|file):\/\/[^\s?#"')]*)[?#][^\s"')]*/gi, "$1")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{13,}\b/gi, "[id]")
    .replace(/\b(?=[\w-]*\d)[\w-]{28,}\b/g, "[code]")
    .trim()
    .slice(0, max);
}

/** /app/decks/3f2b…/edit?x=1 → /app/decks/[id]/edit */
export function placeOf(path: string): string {
  const parts = path.split(/[?#]/)[0]!.split("/").map((part) => (part.length >= 8 && /\d/.test(part) ? "[id]" : part));
  return clean(parts.join("/"), 120) || "/";
}

/** "iPhone · Safari 26" from a user agent. */
export function deviceOf(userAgent: string | null): string {
  const ua = userAgent ?? "";
  const system = /iPhone|iPad|Android|Windows|Macintosh|CrOS|Linux/.exec(ua)?.[0] ?? "";
  // Edge, Opera and Samsung's say "Chrome" too, before their own name.
  const browser =
    (/(?:Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS)\/\d+/.exec(ua) ?? /Chrome\/\d+/.exec(ua))?.[0].replace("/", " ") ??
    (/Safari\//.test(ua) ? `Safari ${/Version\/([\d.]+)/.exec(ua)?.[1] ?? ""}`.trim() : /iPhone OS [\d_]+/.exec(ua)?.[0] ?? "");
  return [system, browser].filter(Boolean).join(" · ");
}

const saidBy = (error: unknown): string => (error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? "")) || "?";

/**
 * The same problem has the same id whatever numbers its text carries, so it is one row and one email.
 * A service that does not answer is one problem per place, whatever it said this time.
 */
export function problemId(source: ProblemSource, place: string, message: string): string {
  const same = source === "service" ? "" : message.toLowerCase().replace(/\d+/g, "0");
  return createHash("sha256").update([source, place, same].join("|")).digest("hex").slice(0, 16);
}

export const kindOf = (source: ProblemSource, place: string): ProblemKind =>
  source === "copy" ? (place === "less" ? "copy-less" : "copy-failed") : source;

// ---------------------------------------------------------------------------
// The email
// ---------------------------------------------------------------------------

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildProblemMail(locale: Locale, kind: ProblemKind, place = "", message = ""): Omit<MailMessage, "to"> {
  const t = getDict(locale).problems;
  const link = `${APP_URL}/app/admin?tab=status`;
  const facts = [
    ...(place && !kind.startsWith("copy") ? [fmt(t.where, { place })] : []),
    ...(message ? [fmt(t.says, { message: message.slice(0, 300) })] : []),
  ];
  const [before, after] = [[`${t.what[kind]}. ${t.explain[kind]}`], kind === "test" ? [] : [t.help, t.once]];
  return {
    subject: `Mots: ${t.what[kind]}`,
    text: `${[...before, ...facts, link, ...after].join("\n\n")}\n`,
    html: `<!doctype html><html lang="${locale}"><body style="font-family:system-ui,sans-serif;line-height:1.5;color:#1e1b16">${before.map((p) => `<p>${escape(p)}</p>`).join("")}${facts.length > 0 ? `<p style="font-family:ui-monospace,monospace;font-size:13px;color:#5c564c">${facts.map(escape).join("<br>")}</p>` : ""}<p><a href="${escape(link)}">${escape(t.open)}</a></p>${after.length > 0 ? `<hr style="border:0;border-top:1px solid #e6dfd0"><p style="font-size:13px;color:#5c564c">${after.map(escape).join("<br>")}</p>` : ""}</body></html>`,
  };
}

/** Who gets the emails, or "" when nobody does. */
export function alertsTo(): string {
  return IS_PROD && mailConfigured() ? superuserEmail() : "";
}

const send = (deps: ProblemDeps) => deps.send ?? ((message: MailMessage, key: string) => sendMail(message, fetch, key));

/** "Send me one to try": does the owner's inbox take these emails? */
export async function sendTestAlert(deps: ProblemDeps = {}): Promise<boolean> {
  const owner = deps.owner ?? alertsTo();
  if (!owner) return false;
  const locale = (await getUserLocale(owner, deps.client ?? getDb())) ?? DEFAULT_LOCALE;
  return send(deps)({ to: owner, ...buildProblemMail(locale, "test") }, `problem-test-${(deps.now ?? new Date()).getTime()}`);
}

// ---------------------------------------------------------------------------
// Writing a problem down
// ---------------------------------------------------------------------------

const justNow = new Map<string, number>();
let lastAlarm = 0;

/** A page that breaks a hundred times a second is one write a second, not a hundred. */
function tooSoon(id: string, nowMs: number): boolean {
  if (Math.abs(nowMs - (justNow.get(id) ?? 0)) < 1000) return true;
  if (justNow.size > 500) justNow.clear();
  justNow.set(id, nowMs);
  return false;
}

/** Writes it down; the email to send about it, or null when none is due. */
async function write(id: string, problem: Problem, message: string, client: Client, now: Date, owner: string): Promise<MailMessage | null> {
  await ensureSchema(client);
  const { source, place } = problem;
  const at = now.toISOString();
  const stack = problem.stack ?? (problem.error instanceof Error ? (problem.error.stack ?? "") : "");
  const detail = clean([problem.about ?? "", stack.split("\n").slice(0, 8).join("\n")].filter(Boolean).join("\n"), 2000);
  const [, written] = await client.batch(
    [
      { sql: "DELETE FROM app_problems WHERE last_at < ?", args: [new Date(now.getTime() - FORGET_MS).toISOString()] },
      {
        // A solved problem that comes back starts again from one.
        sql: `INSERT INTO app_problems (id, source, place, message, detail, first_at, last_at) VALUES (?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT (id) DO UPDATE SET
                message = excluded.message, detail = excluded.detail, last_at = excluded.last_at,
                count = CASE WHEN app_problems.solved_at = '' THEN app_problems.count + 1 ELSE 1 END,
                people = CASE WHEN app_problems.solved_at = '' THEN app_problems.people ELSE 0 END,
                first_at = CASE WHEN app_problems.solved_at = '' THEN app_problems.first_at ELSE excluded.first_at END,
                mailed_at = CASE WHEN app_problems.solved_at = '' THEN app_problems.mailed_at ELSE '' END,
                solved_at = ''
              RETURNING count, people, first_at`,
        args: [id, source, place, message, detail, at, at],
      },
    ],
    "write",
  );
  const row = written?.rows[0];
  const count = Number(row?.count ?? 1);
  let people = Number(row?.people ?? 0);
  if (problem.person && (await bumpCounter(`problem:${id}:${String(row?.first_at)}:${problem.person}`, FORGET_MS / 1000, client)) === 1) {
    await client.execute({ sql: "UPDATE app_problems SET people = people + 1 WHERE id = ?", args: [id] });
    people++;
  }

  if (!owner) return null;
  const day = at.slice(0, 10);
  if (source === "browser" && count < BROWSER_TIMES && people < BROWSER_PEOPLE) return null;
  if (source === "service" && (await bumpCounter(`problem:${id}:${day}`, 2 * 86_400, client)) < SERVICE_TIMES_A_DAY) return null;
  const claimed = await client.execute({
    sql: "UPDATE app_problems SET mailed_at = ? WHERE id = ? AND mailed_at < ?",
    args: [at, id, new Date(now.getTime() - MAIL_AGAIN_MS).toISOString()],
  });
  if (Number(claimed.rowsAffected) === 0) return null;
  if ((await bumpCounter(`problem-mails:${day}`, 2 * 86_400, client)) > MAILS_PER_DAY) return null;
  const locale = (await getUserLocale(owner, client)) ?? DEFAULT_LOCALE;
  return { to: owner, ...buildProblemMail(locale, kindOf(source, place), place, message) };
}

/** Without the database nothing can be written down or counted, but the owner has to know: at most one email every six hours. */
async function databaseDown(now: Date, deps: ProblemDeps): Promise<void> {
  console.error("problem: the database does not answer");
  const owner = deps.owner ?? alertsTo();
  if (!owner || now.getTime() - lastAlarm < ALARM_MS) return;
  lastAlarm = now.getTime();
  const sixHours = `${now.toISOString().slice(0, 10)}-${Math.floor(now.getUTCHours() / 6)}`;
  await send(deps)({ to: owner, ...buildProblemMail(DEFAULT_LOCALE, "database") }, `problem-database-${sixHours}`);
}

async function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("too slow")), ms);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

export async function reportProblem(problem: Problem, deps: ProblemDeps = {}): Promise<void> {
  const now = deps.now ?? new Date();
  const message = clean(saidBy(problem.error), 500);
  const id = problemId(problem.source, problem.place, message);
  if (tooSoon(id, now.getTime())) return;
  let mail: MailMessage | null;
  try {
    mail = await within(REPORT_MS, write(id, problem, message, deps.client ?? getDb(), now, deps.owner ?? alertsTo()));
  } catch {
    return databaseDown(now, deps).catch(() => undefined);
  }
  if (!mail || (await send(deps)(mail, `problem-${id}-${now.toISOString()}`).catch(() => false))) return;
  // Not sent: the next time it happens tries again.
  await (deps.client ?? getDb()).execute({ sql: "UPDATE app_problems SET mailed_at = '' WHERE id = ?", args: [id] }).catch(() => undefined);
}

type Handler = (context: APIContext, next: MiddlewareNext) => Promise<Response>;

/**
 * Around the middleware: an error, or an answer that says the server failed, is written down. The visitor
 * gets exactly what they would get without it. A route that catches its own error says which in `locals.failure`.
 */
export function watched(run: Handler, deps: ProblemDeps = {}): Handler {
  return async (context, next) => {
    const place = () => `${context.request.method} ${context.routePattern ?? placeOf(new URL(context.request.url).pathname)}`;
    try {
      const response = await run(context, next);
      // The error page is what a visitor sees after an error that is already written down.
      if (response.status >= 500 && response.status !== 503 && context.routePattern !== "/500") {
        await reportProblem(
          {
            source: response.status === 500 ? "server" : "service",
            place: place(),
            error: context.locals.failure ?? `HTTP ${response.status}`,
            person: context.locals.userKey,
          },
          deps,
        );
      }
      return response;
    } catch (error) {
      await reportProblem({ source: "server", place: place(), error, person: context.locals.userKey }, deps);
      throw error;
    }
  };
}

// ---------------------------------------------------------------------------
// The admin panel
// ---------------------------------------------------------------------------

export interface ProblemRow {
  id: string;
  kind: ProblemKind;
  place: string;
  message: string;
  detail: string;
  count: number;
  people: number;
  firstAt: string;
  lastAt: string;
}

export async function openProblems(client: Client = getDb()): Promise<ProblemRow[]> {
  await ensureSchema(client);
  const { rows } = await client.execute("SELECT * FROM app_problems WHERE solved_at = '' ORDER BY last_at DESC LIMIT 50");
  return rows.map((row) => ({
    id: String(row.id),
    kind: kindOf(String(row.source) as ProblemSource, String(row.place)),
    place: String(row.place),
    message: String(row.message),
    detail: String(row.detail),
    count: Number(row.count),
    people: Number(row.people),
    firstAt: String(row.first_at),
    lastAt: String(row.last_at),
  }));
}

export async function solveProblem(client: Client, id: string, now = new Date()): Promise<boolean> {
  await ensureSchema(client);
  const done = await client.execute({ sql: "UPDATE app_problems SET solved_at = ? WHERE id = ? AND solved_at = ''", args: [now.toISOString(), id] });
  return Number(done.rowsAffected) > 0;
}
