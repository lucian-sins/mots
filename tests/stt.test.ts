import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { saveSettings, validateSettingsPatch } from "../src/lib/app-settings";
import { SpeechGate } from "../src/lib/mic-capture";
import { ASSESS_PASS_SCORE, assessVerdict, type AssessResult } from "../src/lib/speech-assess";
import { MemoryAuthStore } from "../src/lib/store";
import { getSttUsage, handleAssessRequest, parseAssessment, referenceText, STT_MAX_PER_WINDOW, sttMonthlyCap } from "../src/lib/stt";
import { downsampleTo16k, encodeWav16, wavSeconds } from "../src/lib/wav";

const KEY = "test-secret-key-0123456789abcdef";
const ENV = { AZURE_SPEECH_KEY: KEY, AZURE_SPEECH_REGION: "westeurope" };
const AZURE_OK = {
  RecognitionStatus: "Success",
  DisplayText: "Chat.",
  NBest: [
    {
      Display: "Chat.",
      Lexical: "chat",
      AccuracyScore: 86.4,
      FluencyScore: 90,
      CompletenessScore: 100,
      PronScore: 88,
      Words: [{ Word: "chat", AccuracyScore: 86, ErrorType: "None" }],
    },
  ],
};

const wav = (seconds: number) => encodeWav16(new Float32Array(Math.round(seconds * 16000)).fill(0.1));

function setup(answer: () => Response = () => new Response(JSON.stringify(AZURE_OK), { status: 200 }), env: Record<string, string | undefined> = ENV) {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => answer());
  const client = createClient({ url: ":memory:" });
  const store = new MemoryAuthStore();
  const deps = { env, fetch: fetchMock, client, store };
  const post = (body: Uint8Array | string = wav(1), ref = "chat", user = "ada@example.com") =>
    handleAssessRequest(new Request(`https://mots.test/api/speech/assess?ref=${encodeURIComponent(ref)}`, { method: "POST", body: body as BodyInit }), user, deps);
  const get = (query = "probe=1") => handleAssessRequest(new Request(`https://mots.test/api/speech/assess?${query}`), "ada@example.com", deps);
  return { fetchMock, client, store, deps, post, get };
}

afterEach(() => vi.restoreAllMocks());

describe("WAV", () => {
  it("encodes 16 kHz mono 16-bit and reads its own seconds back", () => {
    expect(wavSeconds(wav(2))).toBeCloseTo(2, 5);
    expect(wav(1).length).toBe(44 + 32000);
  });
  it("downsamples 48 kHz to 16 kHz", () => {
    expect(downsampleTo16k(new Float32Array(48000).fill(0.5), 48000)).toHaveLength(16000);
    expect(downsampleTo16k(new Float32Array(10), 8000)).toHaveLength(10);
  });
  it("rejects anything that is not that exact format", () => {
    expect(wavSeconds(new Uint8Array(10))).toBeNull();
    const bad = wav(1);
    bad[24] = 0x44; // another sample rate
    expect(wavSeconds(bad)).toBeNull();
    expect(wavSeconds(new TextEncoder().encode("RIFF".padEnd(100, "x")))).toBeNull();
    const short = wav(1).slice(0, 1000); // header says more data than there is
    expect(wavSeconds(short)).toBeNull();
  });
});

describe("SpeechGate", () => {
  it("stops after quiet following speech, and gives up when nobody speaks", () => {
    const gate = new SpeechGate();
    expect(gate.push(0.001, 100)).toBe("waiting");
    expect(gate.push(0.1, 100)).toBe("speaking");
    expect(gate.push(0.001, 700)).toBe("speaking");
    expect(gate.push(0.001, 200)).toBe("done");
    expect(gate.heardSpeech).toBe(true);
    const quiet = new SpeechGate();
    expect(quiet.push(0.001, 4000)).toBe("silent");
    expect(quiet.heardSpeech).toBe(false);
  });
});

describe("parseAssessment and verdict", () => {
  it("reads Azure's detailed answer", () => {
    const r = parseAssessment(AZURE_OK);
    expect(r).toMatchObject({ text: "Chat.", alternatives: ["chat"], accuracy: 86, fluency: 90, completeness: 100 });
    expect(r.words).toEqual([{ word: "chat", accuracy: 86, error: "None" }]);
  });
  it("treats NoMatch and garbage as nothing heard", () => {
    expect(parseAssessment({ RecognitionStatus: "NoMatch" }).text).toBe("");
    expect(parseAssessment(null).text).toBe("");
    expect(parseAssessment("x").accuracy).toBeNull();
  });
  const result = (text: string, accuracy: number | null): AssessResult => ({ text, alternatives: [], accuracy, fluency: null, completeness: null, words: [] });
  it("correct needs the right word and the pass mark", () => {
    expect(assessVerdict(result("Chat.", 86), ["chat", "le chat"], "fr").verdict).toBe("correct");
    expect(assessVerdict(result("Chat.", ASSESS_PASS_SCORE), ["chat"], "fr").verdict).toBe("correct");
    expect(assessVerdict(result("Chat.", ASSESS_PASS_SCORE - 1), ["chat"], "fr").verdict).toBe("almost");
    expect(assessVerdict(result("Chat.", null), ["chat"], "fr").verdict).toBe("almost");
  });
  it("another word is wrong whatever the score", () => {
    expect(assessVerdict(result("Chien.", 99), ["chat"], "fr").verdict).toBe("wrong");
    expect(assessVerdict(result("", null), ["chat"], "fr")).toEqual({ verdict: "wrong", heard: "" });
  });
  it("matches the lexical alternative", () => {
    const r = { ...result("Un.", 90), alternatives: ["chat"] };
    expect(assessVerdict(r, ["chat"], "fr").verdict).toBe("correct");
  });
});

describe("referenceText", () => {
  it("is the cleaned first French form", () => {
    expect(referenceText("le/la chat (fam.)")).toBe("le");
    expect(referenceText("l'eau 🙂")).toBe("l'eau");
    expect(referenceText("   ")).toBe("");
  });
});

describe("POST /api/speech/assess", () => {
  it("calls Azure's short-audio endpoint with the reference in the Pronunciation-Assessment header", async () => {
    const { fetchMock, post } = setup();
    const res = await post(wav(1), "chat");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ text: "Chat.", accuracy: 86 });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("https://westeurope.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1");
    expect(url).toContain("language=fr-FR");
    const headers = init.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("audio/wav; codecs=audio/pcm; samplerate=16000");
    expect(headers["Ocp-Apim-Subscription-Key"]).toBe(KEY);
    const pa = JSON.parse(Buffer.from(headers["Pronunciation-Assessment"], "base64").toString());
    expect(pa).toMatchObject({ ReferenceText: "chat", GradingSystem: "HundredMark", EnableMiscue: true });
    expect(JSON.stringify(body)).not.toContain(KEY);
  });

  it("is 404 without a key and never calls Azure; the probe too", async () => {
    const { fetchMock, post, get } = setup(undefined, {});
    expect((await post()).status).toBe(404);
    expect((await get()).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("is 404 when an admin switched the voice off", async () => {
    const { client, post, get, fetchMock } = setup();
    await saveSettings(client, validateSettingsPatch({ ttsEnabled: false })!, "admin@example.com");
    expect((await post()).status).toBe(404);
    expect((await get()).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("probe is 204 while there is budget", async () => {
    expect((await setup().get()).status).toBe(204);
  });

  it("rejects audio that is not our WAV, an empty reference, and recordings over 6 s", async () => {
    const { post, fetchMock } = setup();
    expect((await post("not audio at all")).status).toBe(400);
    expect((await post(wav(1), "   ")).status).toBe(400);
    expect((await post(wav(7))).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuses a body over 500 KB with 413, before reading it all", async () => {
    const { post, fetchMock } = setup();
    expect((await post(new Uint8Array(600_000))).status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("counts whole seconds per month and answers 429 once the cap would be passed, without calling Azure", async () => {
    const { post, fetchMock, client, deps } = setup(undefined, { ...ENV, AZURE_STT_MONTHLY_SECONDS: "3" });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect((await post(wav(1.2))).status).toBe(200); // billed 2 s
    expect(await getSttUsage(client)).toBe(2);
    expect((await post(wav(2))).status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const probe = await handleAssessRequest(new Request("https://mots.test/api/speech/assess?probe=1"), "a@b.c", { ...deps });
    expect(probe.status).toBe(204); // 2 < 3
    expect((await post(wav(0.5))).status).toBe(200);
    const over = await handleAssessRequest(new Request("https://mots.test/api/speech/assess?probe=1"), "a@b.c", { ...deps });
    expect(over.status).toBe(404);
  });

  it("reads the cap from the environment, with a default below the free tier", () => {
    expect(sttMonthlyCap({})).toBe(14400);
    expect(sttMonthlyCap({ AZURE_STT_MONTHLY_SECONDS: "100" })).toBe(100);
    expect(sttMonthlyCap({ AZURE_STT_MONTHLY_SECONDS: "999999" })).toBe(14400);
  });

  it("rate limits per user", async () => {
    const { post, fetchMock } = setup();
    for (let i = 0; i < STT_MAX_PER_WINDOW; i++) expect((await post(wav(0.2))).status).toBe(200);
    expect((await post(wav(0.2))).status).toBe(429);
    expect((await post(wav(0.2), "chat", "other@example.com")).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(STT_MAX_PER_WINDOW + 1);
  });

  it("Azure errors become 502, are not billed, and the key is nowhere in the answer or the logs", async () => {
    const { post, client } = setup(() => new Response("denied", { status: 401 }));
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = await post();
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain(KEY);
    expect(JSON.stringify(log.mock.calls)).not.toContain(KEY);
    expect(await getSttUsage(client)).toBe(0);
  });

  it("stores no audio: the only table touched for usage is app_settings", async () => {
    const { post, client } = setup();
    await post();
    const tables = (await client.execute("SELECT name FROM sqlite_master WHERE type='table'")).rows.map((r) => String(r.name));
    expect(tables).not.toContain("stt_audio");
    const cache = await client.execute("SELECT COUNT(*) AS n FROM audio_cache");
    expect(Number(cache.rows[0].n)).toBe(0);
  });
});
