import { createClient, type Client } from "@libsql/client";
import type { APIContext } from "astro";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDict, LOCALES, translateMessage } from "../src/i18n";
import { runStatus } from "../src/lib/admin-status";
import { ensureSchema } from "../src/lib/db";
import type { MailMessage } from "../src/lib/mail";
import { isNoise, missingFile } from "../src/lib/problem-noise";
import { alertsTo, buildProblemMail, clean, deviceOf, openProblems, placeOf, type Problem, type ProblemKind, problemId, reportProblem, sendTestAlert, solveProblem, watched } from "../src/lib/problems";
import { setUserLocale } from "../src/lib/prefs";

const OWNER = "owner@x.com";
const MINUTE = 60_000;
const DAY = 86_400_000;

/** Every test starts on a day of its own: what is counted by the hour or remembered in memory never mixes. */
let start = Date.parse("2026-12-01T10:00:00.000Z");
let client: Client;
let sent: MailMessage[] = [];
let keys: string[] = [];
let works = true;

beforeEach(async () => {
  start += 30 * DAY;
  client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  sent = [];
  keys = [];
  works = true;
});

const deps = (after = 0) => ({
  client,
  now: new Date(start + after),
  owner: OWNER,
  send: async (message: MailMessage, key: string) => {
    sent.push(message);
    keys.push(key);
    return works;
  },
});
const report = (problem: Partial<Problem>, after = 0) => reportProblem({ source: "server", place: "GET /app", error: new Error("boom"), ...problem }, deps(after));

describe("nothing personal is kept", () => {
  it("cuts out addresses, ids, codes and what follows a question mark", () => {
    expect(clean("No user ana.p@example.co.uk", 99)).toBe("No user [email]");
    expect(clean("mailto:ana@example.com/x", 99)).toBe("mailto:[email]/x");
    expect(clean("at f (/var/task/node_modules/@libsql/client/lib-esm/sqlite3.js:653:16)", 99)).toBe("at f (/var/task/node_modules/@libsql/client/lib-esm/sqlite3.js:653:16)");
    expect(clean("GET https://x.com/a/b?token=abc#z failed", 99)).toBe("GET https://x.com/a/b failed");
    expect(clean("deck 3f2b8a10-1c2d-4e5f-8a9b-0c1d2e3f4a5b is gone", 99)).toBe("deck [id] is gone");
    expect(clean("session 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b", 99)).toBe("session [code]");
    expect(clean("Cannot read properties of undefined (reading 'text')", 99)).toBe("Cannot read properties of undefined (reading 'text')");
    expect(clean("x".repeat(50), 10)).toHaveLength(10);
  });

  it("a page is a place without its ids", () => {
    expect(placeOf("/app/decks/3f2b8a10-1c2d-4e5f-8a9b-0c1d2e3f4a5b/edit?x=1#y")).toBe("/app/decks/[id]/edit");
    expect(placeOf("/app/study")).toBe("/app/study");
    expect(placeOf("")).toBe("/");
  });

  it("knows the kind of device", () => {
    const webkit = "AppleWebKit/605.1.15 (KHTML, like Gecko)";
    expect(deviceOf(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${webkit} Version/26.0 Mobile/15E148 Safari/604.1`)).toBe("iPhone · Safari 26.0");
    expect(deviceOf(`Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ${webkit} Mobile/15E148`)).toBe("iPhone · iPhone OS 18_7");
    expect(deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0")).toBe("Windows · Edg 140");
    expect(deviceOf(null)).toBe("");
  });
});

describe("one row and one email per problem", () => {
  it("counts how often and tells once, then a week later", async () => {
    await report({});
    await report({}, MINUTE);
    await report({}, 6 * DAY);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: OWNER, text: expect.stringContaining("GET /app") });
    expect(await openProblems(client)).toMatchObject([{ kind: "server", place: "GET /app", message: "Error: boom", count: 3, firstAt: new Date(start).toISOString(), lastAt: new Date(start + 6 * DAY).toISOString() }]);
    await report({}, 7 * DAY + MINUTE);
    expect(sent).toHaveLength(2);
  });

  it("the same text with other numbers is the same problem, another page is not", async () => {
    expect(problemId("server", "GET /app", "row 12 missing")).toBe(problemId("server", "GET /app", "row 7 missing"));
    await report({ error: "row 12 missing" });
    await report({ error: "row 7 missing" }, MINUTE);
    await report({ error: "row 7 missing", place: "GET /app/study" }, 2 * MINUTE);
    expect((await openProblems(client)).map((p) => p.count)).toEqual([1, 2]);
    expect(sent).toHaveLength(2);
  });

  it("a storm is one line a second", async () => {
    await Promise.all(Array.from({ length: 50 }, (_, i) => report({}, i)));
    expect((await openProblems(client))[0]!.count).toBe(1);
  });

  it("a solved one that comes back starts again and is told again", async () => {
    await report({});
    const [open] = await openProblems(client);
    expect(await solveProblem(client, open!.id, new Date(start + MINUTE))).toBe(true);
    expect(await solveProblem(client, open!.id)).toBe(false);
    expect(await openProblems(client)).toEqual([]);
    await report({}, DAY);
    expect(await openProblems(client)).toMatchObject([{ count: 1, firstAt: new Date(start + DAY).toISOString() }]);
    expect(sent).toHaveLength(2);
  });

  it("an error on one phone waits: three times, or a second person", async () => {
    const browser = { source: "browser", place: "/app/study", person: "ana" } as const;
    await report({ ...browser, error: "TypeError: a" });
    await report({ ...browser, error: "TypeError: a" }, MINUTE);
    expect(sent).toHaveLength(0);
    await report({ ...browser, error: "TypeError: a" }, 2 * MINUTE);
    expect(sent).toHaveLength(1);
    await report({ ...browser, error: "TypeError: b" }, 3 * MINUTE);
    await report({ ...browser, error: "TypeError: b", person: "ben" }, 4 * MINUTE);
    expect(sent).toHaveLength(2);
    expect((await openProblems(client)).map(({ count, people }) => [count, people])).toEqual([[2, 2], [3, 1]]);
  });

  it("a dictionary that fails now and then is only worth an email from ten times a day", async () => {
    for (let i = 0; i < 9; i++) await report({ source: "service", place: "POST /api/lookup", error: `HTTP ${500 + i} from the dictionary ${"x".repeat(i)}` }, i * MINUTE);
    await report({ source: "service", place: "POST /api/lookup", error: "timeout" }, DAY);
    expect(sent).toHaveLength(0);
    for (let i = 0; i < 9; i++) await report({ source: "service", place: "POST /api/lookup", error: "timeout" }, DAY + (i + 1) * MINUTE);
    expect(sent).toHaveLength(1);
    expect(await openProblems(client)).toMatchObject([{ kind: "service", count: 19, message: "timeout" }]);
  });

  it("never more than eight emails a day", async () => {
    for (let i = 0; i < 12; i++) await report({ place: `GET /app/${"abcdefghijkl"[i]}` }, i * MINUTE);
    expect(sent).toHaveLength(8);
    expect(await openProblems(client)).toHaveLength(12);
  });

  it("an email that could not go out is tried again the next time", async () => {
    works = false;
    await report({});
    works = true;
    await report({}, MINUTE);
    await report({}, 2 * MINUTE);
    expect(sent).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
  });

  it("forgets what has not come back in two months", async () => {
    await report({ error: "old" });
    await report({ error: "new" }, 61 * DAY);
    expect((await openProblems(client)).map((p) => p.message)).toEqual(["new"]);
  });

  it("writes in the language of the owner, and to nobody when there is no owner", async () => {
    await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'admin', 't')", args: [OWNER] });
    await setUserLocale(OWNER, "en", client);
    await report({});
    expect(sent[0]!.subject).toBe(`Mots: ${getDict("en").problems.what.server}`);
    await reportProblem({ source: "server", place: "GET /x", error: "y" }, { ...deps(MINUTE), owner: "" });
    expect(sent).toHaveLength(1);
    expect(await openProblems(client)).toHaveLength(2);
    // Outside production nobody is written to.
    expect(alertsTo()).toBe("");
  });
});

describe("the database is down", () => {
  const dead = () => ({ execute: async () => Promise.reject(new Error("down")), batch: async () => Promise.reject(new Error("down")) }) as unknown as Client;

  it("tells it without the database, and does not fail", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    for (const after of [0, MINUTE, 2 * MINUTE]) await reportProblem({ source: "server", place: `GET /${after}`, error: "x" }, { ...deps(after), client: dead() });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.subject).toBe(`Mots: ${getDict("es").problems.what.database}`);
    // The mail service sends the same key only once, whichever server asks.
    await reportProblem({ source: "server", place: "GET /later", error: "x" }, { ...deps(11 * MINUTE), client: dead() });
    expect(keys[1]).toBe(keys[0]);
    quiet.mockRestore();
  });
});

describe("around the middleware", () => {
  const context = (path: string, more: object = {}) =>
    ({ request: new Request(`https://mesmots.app${path}`), locals: {}, ...more }) as unknown as APIContext;
  const next = async () => new Response();

  it("gives the visitor exactly the same answer", async () => {
    for (const status of [200, 302, 404, 429, 500, 502, 503]) {
      const answer = new Response(null, { status });
      expect(await watched(async () => answer, deps(status * MINUTE))(context("/app/x"), next), String(status)).toBe(answer);
    }
    // 503 is the app saying "not now": it is not broken.
    expect((await openProblems(client)).map(({ kind, message }) => [kind, message])).toEqual([["service", "HTTP 502"], ["server", "HTTP 500"]]);
  });

  it("writes an error down and lets it go on", async () => {
    const boom = new Error("boom");
    const run = watched(async () => Promise.reject(boom), deps());
    await expect(run(context("/app/decks/12345678", { locals: { userKey: "ana" } }), next)).rejects.toBe(boom);
    expect(await openProblems(client)).toMatchObject([{ kind: "server", place: "GET /app/decks/[id]", people: 1, detail: expect.stringContaining("problems.test.ts") }]);
    // Its error page comes through here as well.
    await watched(async () => new Response(null, { status: 500 }), deps(MINUTE))(context("/app/decks/12345678", { routePattern: "/500" }), next);
    expect(await openProblems(client)).toHaveLength(1);
  });

  it("a route that caught its error says which", async () => {
    const run = watched(async ({ locals }) => {
      locals.failure = new Error("kaikki.org said 500");
      return new Response(null, { status: 502 });
    }, deps());
    await run(context("/api/lookup", { routePattern: "/api/lookup" }), next);
    expect(await openProblems(client)).toMatchObject([{ kind: "service", place: "GET /api/lookup", message: "Error: kaikki.org said 500" }]);
  });
});

describe("what a browser complains about", () => {
  it("a weak signal, an extension or a page that was left is not a fault", () => {
    for (const message of [
      "TypeError: Failed to fetch",
      "TypeError: Load failed",
      "TypeError: NetworkError when attempting to fetch resource.",
      "TypeError: The network connection was lost.",
      "AbortError: The user aborted a request.",
      "AbortError: Transition was skipped",
      "NotAllowedError: play() failed because the user didn't interact with the document first.",
      "ResizeObserver loop completed with undelivered notifications.",
      "Script error.",
      "",
    ])
      expect(isNoise(message), message).toBe(true);
    expect(isNoise("TypeError: x is null", "at f (chrome-extension://abc/content.js:1:1)")).toBe(true);
    for (const message of ["TypeError: undefined is not an object (evaluating 'a.b')", "ReferenceError: x is not defined", "Error: Minified error #31"]) expect(isNoise(message), message).toBe(false);
  });

  it("knows which part of the app did not load", () => {
    const file = "https://mesmots.app/_astro/StudySession.Ab12.js";
    expect(missingFile(`TypeError: Failed to fetch dynamically imported module: ${file}`)).toBe(file);
    expect(missingFile("TypeError: Importing a module script failed.", "/_astro/Round.js")).toBe("/_astro/Round.js");
    expect(missingFile("TypeError: Importing a module script failed.")).toBe("");
    expect(missingFile("TypeError: x is null")).toBeNull();
  });
});

describe("the email", () => {
  const kinds = Object.keys(getDict("es").problems.what) as ProblemKind[];

  it("is complete and safe in both languages", () => {
    for (const locale of LOCALES) {
      for (const kind of kinds) {
        const mail = buildProblemMail(locale, kind, "GET /app/<b>", 'Error: "<script>" & {more}');
        const t = getDict(locale).problems;
        expect(mail.subject, kind).toBe(`Mots: ${t.what[kind]}`);
        expect(mail.text).toContain(t.explain[kind]);
        expect(mail.text).toContain("/app/admin?tab=status");
        expect(mail.html).not.toMatch(/<script>|<b>/);
        expect(`${mail.subject}${mail.text}`.replace("{more}", "")).not.toMatch(/[{}]/);
        // "failed" and "less" are not places.
        expect(mail.text.includes("GET /app"), kind).toBe(!kind.startsWith("copy"));
      }
    }
  });

  it("the one to try goes to the owner", async () => {
    expect(await sendTestAlert(deps())).toBe(true);
    expect(sent[0]).toMatchObject({ to: OWNER, subject: `Mots: ${getDict("es").problems.what.test}` });
    expect(await sendTestAlert({ ...deps(), owner: "" })).toBe(false);
  });
});

describe("the Status tab", () => {
  const actor = { email: "admin@x.com", level: "admin" } as unknown as Parameters<typeof runStatus>[1];

  it("solves a problem and writes it in the log, once", async () => {
    await report({});
    const [open] = await openProblems(client);
    expect(await runStatus(client, actor, { op: "solve", id: open!.id }, deps(MINUTE))).toEqual({ ok: true, result: { problems: [] } });
    expect(await runStatus(client, actor, { op: "solve", id: open!.id }, deps(MINUTE))).toMatchObject({ ok: true });
    expect((await client.execute("SELECT action FROM admin_log")).rows.map((row) => row.action)).toEqual(["problem.solve"]);
  });

  it("sends an alert to try, or says that it could not", async () => {
    expect(await runStatus(client, actor, { op: "test" }, deps())).toMatchObject({ ok: true });
    works = false;
    expect(await runStatus(client, actor, { op: "test" }, deps())).toMatchObject({ ok: false, status: 502 });
    expect(await runStatus(client, actor, { op: "?" }, deps())).toMatchObject({ ok: false, status: 400 });
  });

  it("its messages have a Spanish version", () => {
    for (const message of ["There is no storage for the copies.", "The copy could not be made.", "Too many requests. Wait a moment.", "The email could not be sent. Try again in a moment.", "Unknown action."])
      expect(translateMessage(message, "es"), message).not.toBe(message);
  });
});
