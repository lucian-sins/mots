import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { normaliseSpoken, pickVoice } from "../src/lib/speech";

const fr = (text: string, sentence = false) => normaliseSpoken(text, "fr", { sentence });
const es = (text: string, sentence = false) => normaliseSpoken(text, "es", { sentence });

describe("normaliseSpoken", () => {
  it("never returns the raw text: nothing speakable gives []", () => {
    expect(fr("")).toEqual([]);
    expect(fr("   ")).toEqual([]);
    expect(fr("(animal)")).toEqual([]);
    expect(fr("🙂")).toEqual([]);
    expect(fr("… · → —")).toEqual([]);
    expect(es("***")).toEqual([]);
  });

  it("leaves a plain word or phrase alone", () => {
    expect(fr("le chien")).toEqual(["le chien"]);
    expect(fr("peut-être")).toEqual(["peut-être"]);
    expect(fr("aujourd'hui")).toEqual(["aujourd'hui"]);
    expect(es("¿Cómo estás?", true)).toEqual(["Cómo estás?"]);
  });

  it("splits slash and pipe alternatives into separate parts", () => {
    expect(fr("le/la")).toEqual(["le", "la"]);
    expect(fr("beau/belle")).toEqual(["beau", "belle"]);
    expect(fr("à la fois / en même temps")).toEqual(["à la fois", "en même temps"]);
    expect(fr("beau | belle")).toEqual(["beau", "belle"]);
    expect(es("el/la")).toEqual(["el", "la"]);
  });

  it("splits ';' and ' ou ' (fr) / ' o ' (es) on word cards only", () => {
    expect(fr("beau ; belle")).toEqual(["beau", "belle"]);
    expect(fr("beau ou belle")).toEqual(["beau", "belle"]);
    expect(es("guapo o guapa")).toEqual(["guapo", "guapa"]);
    // inside a word, or at the start, "ou" / "o" are not separators
    expect(fr("ou bien")).toEqual(["ou bien"]);
    expect(fr("goût")).toEqual(["goût"]);
    expect(es("o sea")).toEqual(["o sea"]);
    // a sentence keeps its own "ou" / "o"
    expect(fr("Tu veux du thé ou du café ?", true)).toEqual(["Tu veux du thé ou du café?"]);
    expect(es("¿Quieres té o café?", true)).toEqual(["Quieres té o café?"]);
    // a sentence keeps a pause where a ";" was
    expect(fr("Nous restons ici ; tu veux du thé ?", true)).toEqual(["Nous restons ici, tu veux du thé?"]);
  });

  it("drops bracketed notes, including an unclosed one to the end", () => {
    expect(fr("chien (animal)")).toEqual(["chien"]);
    expect(fr("chien [fam.] {pop.}")).toEqual(["chien"]);
    expect(fr("chien (animal (domestique))")).toEqual(["chien"]);
    expect(fr("chat (animal, mammifère")).toEqual(["chat"]);
    expect(fr("chat animal) rouge")).toEqual(["chat animal rouge"]);
    expect(fr("(se) laver")).toEqual(["laver"]);
  });

  it("splits on dashes and arrows, keeping the part in the right language", () => {
    // no evidence either way: only the first part
    expect(fr("chien (fam.) — gato")).toEqual(["chien"]);
    expect(fr("aller → venir")).toEqual(["aller"]);
    expect(fr("chat - gato")).toEqual(["chat"]);
    expect(fr("chat – gato")).toEqual(["chat"]);
    // evidence: keep the target language only
    expect(fr("chat — el gato")).toEqual(["chat"]);
    expect(fr("el gato — le chat")).toEqual(["le chat"]);
    expect(es("le chat → el gato")).toEqual(["el gato"]);
    expect(fr("niño — garçon")).toEqual(["garçon"]);
    // a hyphen inside a word is not a separator
    expect(fr("est-ce que")).toEqual(["est-ce que"]);
  });

  it("keeps a sentence's dashes as in-order parts", () => {
    expect(fr("Il a dit — enfin — non.", true)).toEqual(["Il a dit", "enfin", "non."]);
  });

  it("never passes symbols on", () => {
    const parts = fr("a ~ b * c _ d # e < f > g");
    expect(parts.join(" ")).not.toMatch(/[~*_#<>]/);
    expect(fr("**chat**")).toEqual(["chat"]);
    expect(fr("#chat_noir")).toEqual(["chat noir"]);
    expect(fr("«bonjour»")).toEqual(["bonjour"]);
    expect(fr("'chat'")).toEqual(["chat"]);
    expect(fr("-er")).toEqual(["er"]);
    expect(fr("chat & chien")).toEqual(["chat et chien"]);
    expect(es("gato & perro")).toEqual(["gato y perro"]);
  });

  it("turns ellipsis and bullets into pauses, middle dots into nothing", () => {
    expect(fr("et cetera…")).toEqual(["et cetera"]);
    expect(fr("Je ne sais pas… peut-être", true)).toEqual(["Je ne sais pas, peut-être"]);
    expect(fr("Attends...")).toEqual(["Attends"]);
    expect(fr("re·garder")).toEqual(["regarder"]);
    expect(fr("cha·ton")).toEqual(["chaton"]);
    expect(fr("chat • chien")).toEqual(["chat chien"]);
  });

  it("splits at arrows of every kind and drops emoji", () => {
    expect(fr("aller ⇒ venir")).toEqual(["aller"]);
    expect(fr("🙂 bonjour")).toEqual(["bonjour"]);
    expect(fr("bonjour 👋🏽")).toEqual(["bonjour"]);
    expect(fr("🇫🇷 France")).toEqual(["France"]);
    expect(fr("bonjour\u200d\ufe0f")).toEqual(["bonjour"]);
  });

  it("decodes entities, normalises to NFC and drops control characters", () => {
    expect(fr("l&#39;eau")).toEqual(["l'eau"]);
    expect(fr("l&#x27;eau &amp; le vin")).toEqual(["l'eau et le vin"]);
    expect(fr("&lt;b&gt;chat&lt;/b&gt;")).toEqual(["b chat", "b"]);
    expect(fr("l’eau")).toEqual(["l'eau"]);
    expect(fr("e\u0301te\u0301")).toEqual(["été"]);
    expect(fr("chat\u0000\t\nnoir\u200b")).toEqual(["chat noir"]);
    expect(fr("a&nbsp;b")).toEqual(["a b"]);
    expect(fr("&#99999999999;chat")).toEqual(["chat"]);
  });

  it("spells out abbreviations", () => {
    expect(fr("M. Dupont")).toEqual(["monsieur Dupont"]);
    expect(fr("Mme Martin")).toEqual(["madame Martin"]);
    expect(fr("qqn")).toEqual(["quelqu'un"]);
    expect(fr("aider qqn")).toEqual(["aider quelqu'un"]);
    expect(fr("donner qqch à qqn")).toEqual(["donner quelque chose à quelqu'un"]);
    expect(fr("des pommes, etc.")).toEqual(["des pommes, et cetera"]);
    expect(es("Sr. López")).toEqual(["señor López"]);
    expect(es("manzanas, etc.")).toEqual(["manzanas, etcétera"]);
    expect(es("algn.")).toEqual(["alguien"]);
  });

  it("drops dictionary labels and expands ordinals", () => {
    expect(fr("chien fam. pop.")).toEqual(["chien"]);
    expect(fr("la 1ère fois")).toEqual(["la première fois"]);
    expect(fr("le 1er janvier")).toEqual(["le premier janvier"]);
    expect(fr("la 3e fois")).toEqual(["la troisième fois"]);
    expect(es("el 1.º piso")).toEqual(["el primero piso"]);
    expect(fr("2 000 euros")).toEqual(["2 000 euros"]);
    expect(fr("12/05")).toEqual(["12 05"]);
  });

  it("breaks a long sentence-mode reading into sentences, in order", () => {
    expect(fr("Il pleut. Nous restons ici ! Et toi ?", true)).toEqual(["Il pleut.", "Nous restons ici!", "Et toi?"]);
    expect(fr("M. Dupont arrive. Il est tard.", true)).toEqual(["monsieur Dupont arrive.", "Il est tard."]);
  });

  it("drops repeated parts", () => {
    expect(fr("le/le")).toEqual(["le"]);
  });
});

describe("pickVoice", () => {
  it("prefers fr-FR and never picks a Spanish voice for French", () => {
    const voices = [
      { lang: "es-ES", localService: true },
      { lang: "fr-CA", localService: true },
      { lang: "fr_FR", localService: false },
    ];
    expect(pickVoice(voices, "fr")?.lang).toBe("fr_FR");
    expect(pickVoice([{ lang: "es-ES" }], "fr")).toBeUndefined();
  });

  it("returns undefined without a matching voice, and for an English-only list", () => {
    expect(pickVoice([], "fr")).toBeUndefined();
    expect(pickVoice([], "es")).toBeUndefined();
    const english = [
      { lang: "en-US", name: "Microsoft David", localService: true },
      { lang: "en-GB", name: "Google UK English Female", localService: false },
    ];
    expect(pickVoice(english, "fr")).toBeUndefined();
    expect(pickVoice(english, "es")).toBeUndefined();
  });

  it("finds three-letter and underscore language codes", () => {
    expect(pickVoice([{ lang: "fra-FRA", name: "French" }], "fr")?.lang).toBe("fra-FRA");
    expect(pickVoice([{ lang: "fre" }], "fr")?.lang).toBe("fre");
    expect(pickVoice([{ lang: "fr_CA" }], "fr")?.lang).toBe("fr_CA");
    expect(pickVoice([{ lang: "FR" }], "fr")?.lang).toBe("FR");
    expect(pickVoice([{ lang: "spa-ESP" }], "es")?.lang).toBe("spa-ESP");
    expect(pickVoice([{ lang: "es_MX" }], "es")?.lang).toBe("es_MX");
    // not French: Frisian, Filipino, Fon, "fra" lookalikes
    expect(pickVoice([{ lang: "fy-NL" }, { lang: "fil-PH" }, { lang: "frr" }], "fr")).toBeUndefined();
  });

  it("ranks fr-FR first, then neural or network voices, then local ones", () => {
    const hortense = { lang: "fr-FR", name: "Microsoft Hortense - French (France)", localService: true };
    const denise = { lang: "fr-FR", name: "Microsoft Denise Online (Natural) - French (France)", localService: false };
    const google = { lang: "fr-FR", name: "Google français", localService: false };
    const canadian = { lang: "fr-CA", name: "Microsoft Sylvie Online (Natural) - French (Canada)", localService: false };
    expect(pickVoice([hortense, denise], "fr")).toBe(denise);
    expect(pickVoice([denise, hortense], "fr")).toBe(denise);
    expect(pickVoice([canadian, hortense], "fr")).toBe(hortense);
    expect(pickVoice([{ ...hortense, name: "Voice A" }, google], "fr")).toBe(google);
    const local = { lang: "fr-FR", name: "Thomas", localService: true };
    const network = { lang: "fr-FR", name: "Thomas", localService: false };
    expect(pickVoice([network, local], "fr")).toBe(local);
    const premium = { lang: "es-ES", name: "Monica (Premium)", localService: true };
    const plain = { lang: "es-ES", name: "Jorge", localService: true };
    expect(pickVoice([plain, premium], "es")).toBe(premium);
  });
});

// ---------------------------------------------------------------------------
// speak(): never without a matching voice
// ---------------------------------------------------------------------------

interface FakeUtterance {
  text: string;
  voice: unknown;
  lang: string;
  rate: number;
  onend?: () => void;
  onerror?: (event: { error: string }) => void;
}

function fakeBrowser(voices: Array<{ lang: string; name: string; localService: boolean }>, speakImpl?: (u: FakeUtterance) => void) {
  const spoken: FakeUtterance[] = [];
  const dispatched: Event[] = [];
  const synth = {
    speaking: false,
    pending: false,
    getVoices: () => voices,
    addEventListener: vi.fn(),
    cancel: vi.fn(),
    speak: vi.fn((u: FakeUtterance) => {
      spoken.push(u);
      if (speakImpl) speakImpl(u);
      else queueMicrotask(() => u.onend?.());
    }),
  };
  class Utterance {
    voice: unknown = null;
    lang = "";
    rate = 1;
    onend?: () => void;
    onerror?: (event: { error: string }) => void;
    constructor(public text: string) {}
  }
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    speechSynthesis: synth,
    dispatchEvent: (event: Event) => (dispatched.push(event), true),
    sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  });
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("CustomEvent", class extends Event {
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      super(type);
      this.detail = init?.detail;
    }
  });
  return { synth, spoken, dispatched };
}

describe("speak (strict voice)", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const EN = [{ lang: "en-US", name: "Microsoft David", localService: true }];
  const FR = [
    { lang: "en-US", name: "Microsoft David", localService: true },
    { lang: "fr-FR", name: "Microsoft Hortense", localService: true },
    { lang: "fr-FR", name: "Microsoft Denise Online (Natural)", localService: false },
  ];

  it("never calls speechSynthesis.speak when no French voice exists", async () => {
    const { synth, dispatched } = fakeBrowser(EN);
    const { speak, speakText, play } = await import("../src/lib/speech");
    const pending = Promise.all([
      speak({ text: "le chat", lang: "fr" }),
      speakText("beau/belle", "fr"),
      play("", "bonjour", "fr"),
      speak({ text: "Il pleut.", lang: "fr", kind: "sentence" }),
    ]);
    await vi.advanceTimersByTimeAsync(6000);
    expect(await pending).toEqual(["no-voice", "no-voice", "no-voice", "no-voice"]);
    expect(synth.speak).not.toHaveBeenCalled();
    // told the page, once for the language
    expect(dispatched).toHaveLength(1);
    expect((dispatched[0] as CustomEvent).detail).toEqual({ lang: "fr" });
  });

  it("never calls speak when the voice list is empty or speech synthesis is missing", async () => {
    const { synth } = fakeBrowser([]);
    const { speakText } = await import("../src/lib/speech");
    const pending = speakText("chat", "fr");
    await vi.advanceTimersByTimeAsync(6000);
    expect(await pending).toBe("no-voice");
    expect(synth.speak).not.toHaveBeenCalled();

    vi.resetModules();
    vi.stubGlobal("window", { dispatchEvent: () => true, sessionStorage: { getItem: () => null, setItem: () => undefined } });
    const again = await import("../src/lib/speech");
    expect(await again.speakText("chat", "fr")).toBe("no-voice");
  });

  it("does not announce the missing voice twice for one language", async () => {
    const { dispatched } = fakeBrowser(EN);
    const { speakText } = await import("../src/lib/speech");
    const first = speakText("chat", "fr");
    await vi.advanceTimersByTimeAsync(6000);
    await first;
    const second = speakText("chien", "fr");
    await vi.advanceTimersByTimeAsync(6000);
    await second;
    const spanish = speakText("gato", "es");
    await vi.advanceTimersByTimeAsync(6000);
    await spanish;
    expect(dispatched.map((e) => (e as CustomEvent).detail)).toEqual([{ lang: "fr" }, { lang: "es" }]);
  });

  it("speaks with the best French voice, synchronously inside the call", async () => {
    const { synth, spoken, dispatched } = fakeBrowser(FR);
    const { speakText } = await import("../src/lib/speech");
    const result = speakText("le chat", "fr");
    // loaded voices: speak() already happened, before any await
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(await result).toBe("played");
    expect(spoken[0].text).toBe("le chat");
    expect((spoken[0].voice as { name: string }).name).toBe("Microsoft Denise Online (Natural)");
    expect(spoken[0].lang).toBe("fr-FR");
    expect(dispatched).toHaveLength(0);
  });

  it("speaks every alternative as its own utterance with a pause", async () => {
    const { synth, spoken } = fakeBrowser(FR);
    const { speakText } = await import("../src/lib/speech");
    const result = speakText("le/la", "fr");
    await Promise.resolve();
    expect(spoken.map((u) => u.text)).toEqual(["le"]);
    await vi.advanceTimersByTimeAsync(400);
    expect(await result).toBe("played");
    expect(spoken.map((u) => u.text)).toEqual(["le", "la"]);
    expect(spoken.every((u) => (u.voice as { lang: string }).lang === "fr-FR")).toBe(true);
    expect(synth.speak).toHaveBeenCalledTimes(2);
  });

  it("waits for voices that load late, then speaks with a French one", async () => {
    const voices: Array<{ lang: string; name: string; localService: boolean }> = [];
    const { synth, spoken } = fakeBrowser(voices);
    const { speakText } = await import("../src/lib/speech");
    const result = speakText("chat", "fr");
    expect(synth.speak).not.toHaveBeenCalled();
    voices.push(...FR);
    await vi.advanceTimersByTimeAsync(400);
    expect(await result).toBe("played");
    expect((spoken[0].voice as { lang: string }).lang).toBe("fr-FR");
  });

  it("says nothing-to-say for text with nothing speakable, without touching the engine", async () => {
    const { synth } = fakeBrowser(FR);
    const { speakText } = await import("../src/lib/speech");
    expect(await speakText("(animal) 🙂", "fr")).toBe("nothing-to-say");
    expect(await speakText("", "es")).toBe("nothing-to-say");
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("reports a browser that refuses to speak as blocked, not as a missing voice", async () => {
    const { dispatched } = fakeBrowser(FR, (u) => queueMicrotask(() => u.onerror?.({ error: "not-allowed" })));
    const { speakText } = await import("../src/lib/speech");
    expect(await speakText("chat", "fr")).toBe("blocked");
    expect(dispatched).toHaveLength(0);
  });

  it("only plays recordings from upload.wikimedia.org, otherwise uses the checked voice", async () => {
    const { synth, spoken } = fakeBrowser(FR);
    const created: string[] = [];
    vi.stubGlobal("Audio", class {
      constructor(src: string) {
        created.push(src);
      }
    });
    const { play } = await import("../src/lib/speech");
    expect(await play("https://evil.example/chat.mp3", "chat", "fr")).toBe("played");
    expect(created).toEqual([]);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(spoken[0].text).toBe("chat");
  });
});
