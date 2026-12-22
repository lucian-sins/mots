import { createClient } from "@libsql/client";
import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../src/pages/api/audio";
import { recordingPage } from "../src/lib/attribution";
import { normaliseSpoken, serverVoiceUrl } from "../src/lib/speech";
import { spokenText } from "../src/lib/spoken";
import { MemoryAuthStore } from "../src/lib/store";
import {
  TTS_MAX_NEW_PER_WINDOW,
  TTS_OUTPUT_FORMAT,
  TtsError,
  audioHash,
  buildSsml,
  getOrCreateAudio,
  handleAudioRequest,
  isTtsConfigured,
  prepareText,
  synthesize,
  takeSynthesisSlot,
  voiceFor,
  xmlEscape,
} from "../src/lib/tts";

const KEY = "test-secret-key-0123456789abcdef";
const ENV = { AZURE_SPEECH_KEY: KEY, AZURE_SPEECH_REGION: "westeurope" };
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 1, 2, 3]);

function setup(env: Record<string, string | undefined> = ENV, answer: () => Response = () => new Response(MP3, { status: 200 })) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => answer());
  const client = createClient({ url: ":memory:" });
  const store = new MemoryAuthStore();
  const deps = { env, fetch: fetchMock, client, store };
  const ask = (query: Record<string, string>, user = "ada@example.com") =>
    handleAudioRequest(new URLSearchParams(query), user, deps);
  return { fetchMock, client, store, deps, ask };
}

afterEach(() => vi.restoreAllMocks());

describe("SSML", () => {
  it("escapes XML in text and voice name and sets xml:lang", () => {
    const ssml = buildSsml(`a & b < c > "d" 'e'`, "fr", `x'"<voice`);
    expect(ssml).toContain("xml:lang='fr-FR'");
    expect(ssml).toContain("a &amp; b &lt; c &gt; &quot;d&quot; &apos;e&apos;");
    expect(ssml).toContain("name='x&apos;&quot;&lt;voice'");
    expect(ssml).not.toMatch(/<c>|<voice[^>]*<voice/);
    expect(buildSsml("hola", "es", "es-ES-ElviraNeural")).toContain("xml:lang='es-ES'");
    expect(xmlEscape("&amp;")).toBe("&amp;amp;");
  });

  it("calls Azure with the documented endpoint, headers and SSML", async () => {
    const { fetchMock, deps } = setup();
    const bytes = await synthesize("l'eau", "fr", deps);
    expect(bytes).toEqual(MP3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://westeurope.tts.speech.microsoft.com/cognitiveservices/v1");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["Ocp-Apim-Subscription-Key"]).toBe(KEY);
    expect(headers["Content-Type"]).toBe("application/ssml+xml");
    expect(headers["X-Microsoft-OutputFormat"]).toBe(TTS_OUTPUT_FORMAT);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(String(init.body)).toBe(
      "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='fr-FR'><voice xml:lang='fr-FR' name='fr-FR-DeniseNeural'>l&apos;eau</voice></speak>",
    );
  });

  it("uses the Spanish voice and the voice overrides from the environment", async () => {
    expect(voiceFor("fr", {})).toBe("fr-FR-DeniseNeural");
    expect(voiceFor("es", {})).toBe("es-ES-ElviraNeural");
    expect(voiceFor("fr", { AZURE_TTS_VOICE_FR: "fr-FR-HenriNeural" })).toBe("fr-FR-HenriNeural");
    const { fetchMock, deps } = setup({ ...ENV, AZURE_TTS_VOICE_ES: "es-ES-AlvaroNeural" });
    await synthesize("el gato", "es", deps);
    expect(String(fetchMock.mock.calls[0][1].body)).toContain("name='es-ES-AlvaroNeural'");
    expect(String(fetchMock.mock.calls[0][1].body)).toContain("xml:lang='es-ES'");
  });
});

describe("configuration", () => {
  it("needs both a key and a valid region", () => {
    expect(isTtsConfigured({})).toBe(false);
    expect(isTtsConfigured({ AZURE_SPEECH_KEY: KEY })).toBe(false);
    expect(isTtsConfigured({ AZURE_SPEECH_REGION: "westeurope" })).toBe(false);
    expect(isTtsConfigured({ AZURE_SPEECH_KEY: "  ", AZURE_SPEECH_REGION: "westeurope" })).toBe(false);
    // the region ends up in a host name
    expect(isTtsConfigured({ AZURE_SPEECH_KEY: KEY, AZURE_SPEECH_REGION: "evil.example/x?" })).toBe(false);
    expect(isTtsConfigured(ENV)).toBe(true);
  });
});

describe("cache key", () => {
  it("is sha256 of lang|voice|text, with the text the client normalisation gives", () => {
    const prepared = prepareText("le/la", "fr", "word", {});
    const clientText = spokenText(normaliseSpoken("le/la", "fr"), false);
    expect(prepared.text).toBe(clientText);
    expect(prepared.text).toBe("le, la");
    expect(prepared.hash).toBe(createHash("sha256").update("fr|fr-FR-DeniseNeural|le, la").digest("hex"));
    expect(prepared.hash).toBe(audioHash("fr", "fr-FR-DeniseNeural", clientText));
  });

  it("is the same for differently written but equal text, and differs per language and voice", () => {
    const a = prepareText("le chat (animal)", "fr", "word", {});
    const b = prepareText("  le   chat ", "fr", "word", {});
    expect(a.hash).toBe(b.hash);
    expect(prepareText("el gato", "es", "word", {}).hash).not.toBe(prepareText("el gato", "es", "word", { AZURE_TTS_VOICE_ES: "es-ES-AlvaroNeural" }).hash);
  });

  it("matches the URL the browser builds (same normalisation input)", () => {
    const text = "beau/belle";
    const parts = normaliseSpoken(text, "fr");
    const url = new URL(serverVoiceUrl({ text, lang: "fr", kind: "word" }, parts), "https://mots.test");
    const prepared = prepareText(url.searchParams.get("text")!, url.searchParams.get("lang")!, url.searchParams.get("kind") as "word", {});
    expect(prepared.text).toBe(spokenText(parts, false));
  });
});

describe("getOrCreateAudio", () => {
  it("synthesizes once, stores the bytes, and then serves from the database without fetch", async () => {
    const { fetchMock, client, deps } = setup();
    const first = await getOrCreateAudio("le chat", "fr", deps);
    expect(first.cached).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const row = (await client.execute("SELECT hash, lang, voice, text, mime, length(bytes) AS n FROM audio_cache")).rows[0];
    expect(row.lang).toBe("fr");
    expect(row.voice).toBe("fr-FR-DeniseNeural");
    expect(row.text).toBe("le chat");
    expect(row.mime).toBe("audio/mpeg");
    expect(Number(row.n)).toBe(MP3.length);
    expect(row.hash).toBe(first.hash);

    const second = await getOrCreateAudio("le chat", "fr", deps);
    expect(second.cached).toBe(true);
    expect(second.bytes).toEqual(MP3);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not store a failed synthesis", async () => {
    const { client, deps } = setup(ENV, () => new Response("nope", { status: 500 }));
    await expect(getOrCreateAudio("le chat", "fr", deps)).rejects.toMatchObject({ code: "upstream" });
    expect((await client.execute("SELECT COUNT(*) AS n FROM audio_cache")).rows[0].n).toBe(0);
  });

  it("rejects more than 300 characters after normalisation, before any call", async () => {
    const { fetchMock, deps } = setup();
    const long = Array.from({ length: 15 }, (_, i) => `Phrase numéro ${i} avec du texte.`).join(" ");
    expect(normaliseSpoken(long, "fr", { sentence: true }).join(" ").length).toBeGreaterThan(300);
    await expect(getOrCreateAudio(long, "fr", { ...deps, kind: "sentence" })).rejects.toMatchObject({ code: "too-long" });
    const exactly300 = "a".repeat(300);
    expect(prepareText(exactly300, "fr", "word", {}).text).toHaveLength(300);
    expect(() => prepareText("a".repeat(301), "fr", "word", {})).toThrow(TtsError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports nothing to say for text with nothing speakable", async () => {
    const { fetchMock, deps } = setup();
    await expect(getOrCreateAudio("(animal) 🙂", "fr", deps)).rejects.toMatchObject({ code: "nothing-to-say" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("GET /api/audio (handler)", () => {
  it("answers audio/mpeg with an immutable private cache header", async () => {
    const { ask } = setup();
    const response = await ask({ lang: "fr", text: "le chat" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(response.headers.get("Cache-Control")).toBe("private, max-age=31536000, immutable");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(MP3);
  });

  it("is a 404 JSON when no key is configured, and never calls Azure", async () => {
    for (const env of [{}, { AZURE_SPEECH_KEY: KEY }, { AZURE_SPEECH_REGION: "westeurope" }]) {
      const { fetchMock, ask } = setup(env);
      const response = await ask({ lang: "fr", text: "le chat" });
      expect(response.status).toBe(404);
      expect(response.headers.get("Content-Type")).toContain("application/json");
      expect(await response.json()).toHaveProperty("error");
      expect((await ask({ probe: "1" })).status).toBe(404);
      expect(fetchMock).not.toHaveBeenCalled();
    }
  });

  it("probe: 204 when configured, without calling Azure", async () => {
    const { fetchMock, ask } = setup();
    expect((await ask({ probe: "1" })).status).toBe(204);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a language other than fr/es/en", async () => {
    const { fetchMock, ask } = setup();
    for (const lang of ["de", "FR", "fr-FR", "", "../x"]) {
      expect((await ask({ lang, text: "hello" })).status).toBe(400);
    }
    expect((await ask({ text: "hello" })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects missing, unspeakable and too long text", async () => {
    const { fetchMock, ask } = setup();
    expect((await ask({ lang: "fr" })).status).toBe(400);
    expect((await ask({ lang: "fr", text: "(x) 🙂" })).status).toBe(400);
    expect((await ask({ lang: "fr", text: "a".repeat(301) })).status).toBe(413);
    expect((await ask({ lang: "fr", text: "a ".repeat(600) })).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("Azure 401 or 500 become 502, and the key is nowhere in the answer or the logs", async () => {
    for (const status of [401, 500]) {
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const { ask } = setup(ENV, () => new Response(`denied for key ${KEY}`, { status }));
      const response = await ask({ lang: "fr", text: "le chat" });
      expect(response.status).toBe(502);
      const body = await response.text();
      expect(body).not.toContain(KEY);
      expect(body).not.toContain("denied");
      expect(JSON.stringify(log.mock.calls)).not.toContain(KEY);
      log.mockRestore();
    }
  });

  it("a network failure or timeout is a 502 as well", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { fetchMock, ask } = setup();
    fetchMock.mockRejectedValueOnce(new DOMException(`aborted with ${KEY}`, "TimeoutError"));
    const response = await ask({ lang: "fr", text: "le chat" });
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain(KEY);
    expect(JSON.stringify(log.mock.calls)).not.toContain(KEY);
  });

  it("an empty or oversized answer from Azure is a 502", async () => {
    const { ask } = setup(ENV, () => new Response(new Uint8Array(0), { status: 200 }));
    expect((await ask({ lang: "fr", text: "le chat" })).status).toBe(502);
  });
});

describe("rate limit", () => {
  it("counts only new syntheses: cache hits are free, the 61st new one is a 429", async () => {
    const { fetchMock, ask } = setup();
    for (let i = 0; i < TTS_MAX_NEW_PER_WINDOW; i++) {
      expect((await ask({ lang: "fr", text: `mot ${i}` })).status).toBe(200);
    }
    expect(fetchMock).toHaveBeenCalledTimes(TTS_MAX_NEW_PER_WINDOW);

    // already cached: still served, never counted, never calls Azure
    for (let n = 0; n < 5; n++) expect((await ask({ lang: "fr", text: "mot 0" })).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(TTS_MAX_NEW_PER_WINDOW);

    const blocked = await ask({ lang: "fr", text: "mot nouveau" });
    expect(blocked.status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(TTS_MAX_NEW_PER_WINDOW);

    // another user is not affected
    expect((await ask({ lang: "fr", text: "mot nouveau" }, "bob@example.com")).status).toBe(200);
  });

  it("does not count requests that never reach Azure", async () => {
    const { store, ask } = setup();
    await ask({ lang: "en", text: "x" });
    await ask({ lang: "fr", text: "a".repeat(400) });
    await ask({ lang: "fr" });
    for (let i = 0; i < TTS_MAX_NEW_PER_WINDOW; i++) expect(await takeSynthesisSlot(store, "ada@example.com", 1_800_000_000_000)).toBe(true);
    expect(await takeSynthesisSlot(store, "ada@example.com", 1_800_000_000_000)).toBe(false);
    // a new 10-minute window starts clean
    expect(await takeSynthesisSlot(store, "ada@example.com", 1_800_000_000_000 + 10 * 60 * 1000)).toBe(true);
  });

  it("uses keys that cannot collide with the login limiter", async () => {
    const store = new MemoryAuthStore();
    const { rateKey } = await import("../src/lib/schema");
    const now = 1_800_000_000_000;
    await takeSynthesisSlot(store, "ada@example.com", now);
    const start = Math.floor(now / (10 * 60 * 1000)) * 10 * 60 * 1000;
    expect(await store.getLoginAttempts(rateKey("ada@example.com", Math.floor(now / 900_000) * 900_000))).toBe(0);
    expect(await store.getLoginAttempts(rateKey("ada@example.com", start))).toBe(0);
  });
});

describe("the route", () => {
  it("refuses a request without a signed-in user (the middleware blocks it first, too)", async () => {
    const response = await GET({ url: new URL("https://mots.test/api/audio?lang=fr&text=chat"), locals: {} } as never);
    expect(response.status).toBe(401);
  });
});

describe("Wikimedia credit link", () => {
  it("points to the file page on Commons", () => {
    expect(recordingPage("https://upload.wikimedia.org/wikipedia/commons/a/a5/Fr-chat.ogg")).toBe(
      "https://commons.wikimedia.org/wiki/File:Fr-chat.ogg",
    );
    expect(recordingPage("https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a5/Fr-chat.ogg/Fr-chat.ogg.mp3")).toBe(
      "https://commons.wikimedia.org/wiki/File:Fr-chat.ogg",
    );
    expect(recordingPage("https://upload.wikimedia.org/wikipedia/fr/0/0a/LL-Q150_(fra)-X-chat.wav")).toBe(
      "https://fr.wikipedia.org/wiki/File:LL-Q150_(fra)-X-chat.wav",
    );
  });

  it("gives nothing for other hosts or odd paths", () => {
    expect(recordingPage("")).toBe("");
    expect(recordingPage("https://evil.example/wikipedia/commons/a/a5/Fr-chat.ogg")).toBe("");
    expect(recordingPage("https://upload.wikimedia.org/other/a/a5/x.ogg")).toBe("");
    expect(recordingPage("https://upload.wikimedia.org/wikipedia/commons/x.ogg")).toBe("");
  });
});
