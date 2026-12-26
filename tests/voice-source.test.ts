import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { audioState } from "../src/lib/audio-state";
import { addTtsUsage, saveSettings, validateSettingsPatch } from "../src/lib/app-settings";
import { normaliseSpoken, spokenText } from "../src/lib/spoken";
import { MemoryAuthStore } from "../src/lib/store";
import { buildSsml, getOrCreateAudio, handleAudioRequest, prepareText, synthesize, TtsError } from "../src/lib/tts";
import { isBareWord, voiceSource, type VoiceItem } from "../src/lib/voice-source";

const REC = "https://upload.wikimedia.org/wikipedia/commons/a/a5/Fr-chat.ogg";
const PHRASE = "https://upload.wikimedia.org/wikipedia/commons/e/ee/LL-Q150_%28fra%29-LoquaxFR-bonne_nuit.wav";
const PLEASE = "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/a5/Fr-s%27il_vous_pla%C3%AEt.ogg/Fr-s%27il_vous_pla%C3%AEt.ogg.mp3";
const KEY = "test-secret-key-0123456789abcdef";
const ENV = { AZURE_SPEECH_KEY: KEY, AZURE_SPEECH_REGION: "westeurope" };
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 1, 2, 3]);

afterEach(() => vi.restoreAllMocks());

describe("voiceSource routing table", () => {
  type Row = [string, VoiceItem, boolean, "recording" | "azure" | "browser"];
  const rows: Row[] = [
    ["bare word with recording, Azure on", { text: "chat", lang: "fr", src: REC }, true, "recording"],
    ["bare word with recording, Azure off", { text: "chat", lang: "fr", src: REC }, false, "recording"],
    ["bare word without recording, Azure on", { text: "chat", lang: "fr" }, true, "azure"],
    ["bare word without recording, Azure off", { text: "chat", lang: "fr" }, false, "browser"],
    ["hyphenated word with recording", { text: "peut-être", lang: "fr", src: REC }, true, "recording"],
    ["aujourd'hui is one word", { text: "aujourd'hui", lang: "fr", src: REC }, true, "recording"],
    ["article + noun, recording of the noun exists", { text: "le chat", lang: "fr", src: REC }, true, "azure"],
    ["article + noun, Azure off", { text: "le chat", lang: "fr", src: REC }, false, "browser"],
    ["elision l'homme", { text: "l'homme", lang: "fr", src: REC }, true, "azure"],
    ["liaison les amis", { text: "les amis", lang: "fr" }, true, "azure"],
    ["pronoun + verb ils ont", { text: "ils ont", lang: "fr" }, true, "azure"],
    ["c'est is not a bare word", { text: "c'est", lang: "fr", src: REC }, true, "azure"],
    ["feminine form with recording of masculine", { text: "belle", lang: "fr", src: REC }, true, "recording"],
    ["alternatives le/la", { text: "le/la chat", lang: "fr", src: REC }, true, "azure"],
    ["expression with a recording of exactly these words", { text: "bonne nuit", lang: "fr", src: PHRASE }, true, "recording"],
    ["the same with a capital and a full stop", { text: "Bonne nuit.", lang: "fr", src: PHRASE }, false, "recording"],
    ["expression with an apostrophe and accents, transcoded file", { text: "s’il vous plaît", lang: "fr", src: PLEASE }, true, "recording"],
    ["expression with a recording of something else", { text: "bonne journée", lang: "fr", src: PHRASE }, true, "azure"],
    ["expression longer than what was recorded", { text: "une bonne nuit", lang: "fr", src: PHRASE }, false, "browser"],
    ["expression shorter than what was recorded", { text: "nuit bonne", lang: "fr", src: PHRASE }, false, "browser"],
    ["example sentence", { text: "Le chat dort.", lang: "fr", kind: "sentence" }, true, "azure"],
    ["sentence even with a src", { text: "chat", lang: "fr", kind: "sentence", src: REC }, true, "azure"],
    ["cloze sentence, Azure off", { text: "Je mange une pomme.", lang: "fr", kind: "sentence" }, false, "browser"],
    ["recording from another origin is ignored", { text: "chat", lang: "fr", src: "https://evil.example/a.ogg" }, true, "azure"],
    ["Spanish word, no recording: never Azure", { text: "gato", lang: "es" }, true, "browser"],
    ["English sentence, never Azure", { text: "The cat sleeps.", lang: "en", kind: "sentence" }, true, "browser"],
    ["Spanish word with recording", { text: "gato", lang: "es", src: REC }, true, "recording"],
  ];
  it.each(rows)("%s", (_name, item, azure, expected) => {
    expect(voiceSource(item, { azure })).toBe(expected);
  });

  it("isBareWord", () => {
    expect(isBareWord("chat")).toBe(true);
    expect(isBareWord("l'eau")).toBe(false);
    expect(isBareWord("le chat")).toBe(false);
  });

  it("the audio button icon follows the same rule", () => {
    expect(audioState({ src: REC, text: "chat", lang: "fr", hasVoice: false })).toBe("recording");
    expect(audioState({ src: REC, text: "le chat", lang: "fr", hasVoice: true })).toBe("device");
    // no voice at all: the headword recording still beats silence
    expect(audioState({ src: REC, text: "le chat", lang: "fr", hasVoice: false })).toBe("recording");
    expect(audioState({ text: "le chat", lang: "fr", hasVoice: false })).toBe("none");
  });
});

describe("SSML says exactly what is displayed", () => {
  const shown = ["l'homme", "les amis", "ils ont", "Qu'est-ce que c'est ?", "Elle a mangé « une pomme » & un gâteau.", "peut-être"];
  it.each(shown)("%s", (text) => {
    const parts = normaliseSpoken(text, "fr", { sentence: true });
    const said = spokenText(parts, true);
    const ssml = buildSsml(said, "fr", "fr-FR-DeniseNeural");
    const body = ssml.replace(/^.*?<voice[^>]*>/, "").replace(/<\/voice><\/speak>$/, "");
    const unescaped = body.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
    expect(unescaped).toBe(said);
    expect(ssml).toContain("xml:lang='fr-FR'");
    expect(ssml).not.toMatch(/<(prosody|break|phoneme|say-as)/);
  });

  it("plain French survives unchanged", () => {
    for (const text of ["l'homme", "les amis", "ils ont", "peut-être", "Le chat dort."]) {
      expect(spokenText(normaliseSpoken(text, "fr", { sentence: true }), true)).toBe(text);
    }
  });

  it("markup, emoji and entities never reach the SSML as markup", () => {
    const text = prepareText("<b>chat</b> 🙂 & co", "fr", "sentence", {}).text;
    expect(text).not.toMatch(/[<>🙂]/u);
    expect(buildSsml("a<b>&", "fr", "v")).toContain("a&lt;b&gt;&amp;");
  });
});

describe("cache key", () => {
  it("keeps different pronunciations apart", () => {
    const hash = (t: string) => prepareText(t, "fr", "word", {}).hash;
    expect(hash("l'homme")).not.toBe(hash("le homme"));
    expect(hash("les amis")).not.toBe(hash("les ami"));
    expect(hash("ils ont")).not.toBe(hash("ils sont"));
    expect(hash("plus")).not.toBe(hash("plus."));
    expect(hash("l'homme")).toBe(hash("l’homme"));
  });
});

function setup(answer: () => Response | Promise<Response> = () => new Response(MP3, { status: 200 })) {
  const fetchMock = vi.fn(async (_u: string, _i: RequestInit) => answer());
  const client = createClient({ url: ":memory:" });
  const store = new MemoryAuthStore();
  return { fetchMock, client, store, deps: { env: ENV, fetch: fetchMock, client, store } };
}

describe("single-flight", () => {
  it("concurrent requests for the same text make one call to Azure", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { fetchMock, deps } = setup(async () => {
      await gate;
      return new Response(MP3, { status: 200 });
    });
    const calls = [1, 2, 3].map(() => getOrCreateAudio("les amis", "fr", deps));
    await new Promise((r) => setTimeout(r, 20));
    release();
    const results = await Promise.all(calls);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.every((r) => r.bytes.length === MP3.length)).toBe(true);
  });

  it("joiners do not take a rate-limit slot", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const { deps } = setup(async () => {
      await gate;
      return new Response(MP3, { status: 200 });
    });
    const slot = vi.fn(async () => undefined);
    const calls = [1, 2, 3].map(() => getOrCreateAudio("ils ont", "fr", { ...deps, beforeSynthesis: slot }));
    await new Promise((r) => setTimeout(r, 20));
    release();
    await Promise.all(calls);
    expect(slot).toHaveBeenCalledTimes(1);
  });

  it("a failed flight is not remembered", async () => {
    const { fetchMock, deps } = setup();
    fetchMock.mockResolvedValueOnce(new Response("no", { status: 500 }));
    await expect(getOrCreateAudio("bonne nuit", "fr", deps)).rejects.toBeInstanceOf(TtsError);
    await expect(getOrCreateAudio("bonne nuit", "fr", deps)).resolves.toMatchObject({ cached: false });
  });
});

describe("monthly budget", () => {
  async function withCap(client: ReturnType<typeof createClient>, cap: number) {
    const patch = validateSettingsPatch({ ttsMonthlyChars: cap });
    await saveSettings(client, patch!, "admin@example.com");
  }

  it("falls back (quota error, no Azure call) once the cap would be passed, and warns once", async () => {
    const { fetchMock, client, deps } = setup();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await withCap(client, 20);
    await getOrCreateAudio("les amis", "fr", deps); // 8 chars
    await addTtsUsage(client, 8);
    await expect(getOrCreateAudio("ils ont des amis ici", "fr", deps)).rejects.toMatchObject({ code: "quota" });
    await expect(getOrCreateAudio("elles ont des amis", "fr", deps)).rejects.toMatchObject({ code: "quota" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    // cached clips stay free after the cap
    await expect(getOrCreateAudio("les amis", "fr", deps)).resolves.toMatchObject({ cached: true });
  });

  it("the route answers 429 over budget and the probe says 'not configured' so the client skips Azure", async () => {
    const { client, deps } = setup();
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    await withCap(client, 5);
    await addTtsUsage(client, 5);
    const probe = await handleAudioRequest(new URLSearchParams({ probe: "1" }), "a@b.c", deps);
    expect(probe.status).toBe(404);
    const play = await handleAudioRequest(new URLSearchParams({ lang: "fr", text: "les amis" }), "a@b.c", deps);
    expect(play.status).toBe(429);
  });

  it("the probe is 204 while there is budget", async () => {
    const { deps } = setup();
    expect((await handleAudioRequest(new URLSearchParams({ probe: "1" }), "a@b.c", deps)).status).toBe(204);
  });
});

describe("the route spends nothing on the learner's language", () => {
  it("Spanish and English are refused before any call", async () => {
    const { fetchMock, deps } = setup();
    for (const lang of ["es", "en"]) {
      const res = await handleAudioRequest(new URLSearchParams({ lang, text: "el gato" }), "a@b.c", deps);
      expect(res.status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("synthesize itself still supports every language (library level)", async () => {
    const { fetchMock, deps } = setup();
    await synthesize("el gato", "es", deps);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
