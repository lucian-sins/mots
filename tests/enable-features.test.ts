import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("no voice input", () => {
  it("has no voice game tile, key or speech-recognition detection", () => {
    expect((es.games.modes as Record<string, unknown>).speak).toBeUndefined();
    expect((en.games.modes as Record<string, unknown>).speak).toBeUndefined();
    expect((en.studyMode.unavailable as Record<string, unknown>).speak).toBeUndefined();
    expect((es.studyMode.unavailable as Record<string, unknown>).speak).toBeUndefined();
    const sheet = read("src/components/StudyModeSheet.tsx");
    expect(sheet).not.toMatch(/speechRecognition|speechOk|"speak"/);
    expect(read("src/lib/study-prefs.ts")).not.toContain('"speak"');
  });

  it("keeps the microphone off in the Permissions-Policy", () => {
    expect(read("src/middleware.ts")).toContain("microphone=()");
    expect(read("src/middleware.ts")).not.toContain("microphone=(self)");
  });
});

describe("mini readings entry point and coming soon state", () => {
  it("is linked from both the Tú hub and the desktop account menu", () => {
    expect(read("src/pages/app/me.astro")).toContain('href="/app/read"');
    expect(read("src/layouts/AppShell.astro")).toContain('{ href: "/app/read", label: t.reading.title }');
  });

  it("shows a calm coming-soon card to learners and env var names only to admins", () => {
    expect(es.reading.comingSoon).toBe("Próximamente");
    expect(en.reading.comingSoon).toBe("Coming soon");
    for (const locale of [es, en]) {
      expect(locale.reading.comingSoonHint).not.toMatch(/Vercel|Gemini|Groq|IA|AI/i);
      expect(locale.reading.noAiAdmin).toContain("GEMINI_API_KEY");
      expect(locale.reading.noAiAdmin).toContain("GROQ_API_KEY");
      expect(locale.reading.noAiAdmin).not.toContain("Vercel");
    }
    const page = read("src/pages/app/read.astro");
    expect(page).toContain("canManageSettings ? t.reading.noAiAdmin : t.reading.comingSoonHint");
    // Readings are created from the deck page (that deck's words, default options); the readings page only lists them.
    expect(page).not.toContain('action="/api/readings"');
    expect(page).toContain('t.reading.fromDeckHint');
    const deckPage = read('src/pages/app/decks/[id].astro');
    expect(deckPage).toContain('action="/api/readings"');
    expect(deckPage).toContain('name="deckId" value={deck.id}');
  });
});

describe("POST /api/readings configured path", () => {
  afterEach(() => {
    vi.resetModules();
    vi.doUnmock("../src/lib/ai");
    vi.doUnmock("../src/lib/readings");
  });

  async function call(opts: { available: boolean; limit?: boolean; created?: unknown; body?: string }) {
    vi.resetModules();
    const create = vi.fn(async () => opts.created);
    const aiAvailable = vi.fn(() => opts.available);
    const underDailyLimit = vi.fn(async () => opts.limit ?? true);
    const actualAi = await vi.importActual<typeof import("../src/lib/ai")>("../src/lib/ai");
    vi.doMock("../src/lib/ai", () => ({ ...actualAi, aiAvailable, underDailyLimit }));
    const actual = await vi.importActual<typeof import("../src/lib/readings")>("../src/lib/readings");
    vi.doMock("../src/lib/readings", () => ({ ...actual, getReadings: () => ({ create }) }));
    const { POST } = await import("../src/pages/api/readings");
    const response = await POST({
      request: new Request("http://localhost/api/readings", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: opts.body ?? JSON.stringify({ deckId: "d1" }),
      }),
      locals: { user: { email: "ana@example.com" } },
    } as never);
    return { response, create, aiAvailable, underDailyLimit };
  }

  it("returns 503 and does not generate when AI is not configured", async () => {
    const { response, create } = await call({ available: false });
    expect(response.status).toBe(503);
    expect(create).not.toHaveBeenCalled();
  });

  it("generates a reading when AI is configured", async () => {
    const { response, create, aiAvailable, underDailyLimit } = await call({
      available: true,
      created: {
        id: "r1",
        title: "L",
        sentences: [{ fr: "Bonjour.", es: "Hola." }],
        createdAt: "2026-12-22T00:00:00.000Z",
      },
    });
    expect(aiAvailable).toHaveBeenCalled();
    expect(underDailyLimit).toHaveBeenCalledWith("ana@example.com");
    expect(create).toHaveBeenCalledWith("ana@example.com", { deckId: "d1", focus: "mix", level: "A2" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, id: "r1" });
  });

  it("passes a valid focus and level, falls back to the defaults for invalid ones", async () => {
    const ok = await call({ available: true, created: { id: "r1" }, body: JSON.stringify({ deckId: "d1", focus: "futur", level: "B1" }) });
    expect(ok.create).toHaveBeenCalledWith("ana@example.com", { deckId: "d1", focus: "futur", level: "B1" });
    const bad = await call({ available: true, created: { id: "r1" }, body: JSON.stringify({ deckId: "d1", focus: "zzz", level: "C2" }) });
    expect(bad.create).toHaveBeenCalledWith("ana@example.com", { deckId: "d1", focus: "mix", level: "A2" });
  });

  it("answers 404 for a missing or unknown deck", async () => {
    const missing = await call({ available: true, body: "{}" });
    expect(missing.response.status).toBe(404);
    expect(missing.create).not.toHaveBeenCalled();
    const foreign = await call({ available: true, created: "no-deck" });
    expect(foreign.response.status).toBe(404);
  });

  it("reports missing words and the daily limit", async () => {
    const noWords = await call({ available: true, created: "no-words" });
    expect(noWords.response.status).toBe(400);
    const limited = await call({ available: true, limit: false });
    expect(limited.response.status).toBe(429);
    expect(limited.create).not.toHaveBeenCalled();
  });
});
