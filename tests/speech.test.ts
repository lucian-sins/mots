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

  it("speaks percent, euro, dollar and degree symbols as words per language", () => {
    expect(fr("20 %")).toEqual(["20 pour cent"]);
    expect(fr("100 €")).toEqual(["100 euros"]);
    expect(fr("50 $")).toEqual(["50 dollars"]);
    expect(fr("30 °")).toEqual(["30 degrés"]);
    expect(es("20 %")).toEqual(["20 por ciento"]);
    expect(es("100 €")).toEqual(["100 euros"]);
    expect(es("50 $")).toEqual(["50 dólares"]);
    expect(es("30 °")).toEqual(["30 grados"]);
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
  // The page asks /api/audio?probe=1 once; the default fake server has no neural voice (404).
  const fetchMock = vi.fn(async (_url: string) => new Response(null, { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("CustomEvent", class extends Event {
    detail: unknown;
    constructor(type: string, init?: { detail?: unknown }) {
      super(type);
      this.detail = init?.detail;
    }
  });
  return { synth, spoken, dispatched, fetchMock };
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

  it("hasVoice follows the voice list, and a listener that asks hasVoice does not loop", async () => {
    const { dispatched } = fakeBrowser(FR);
    const { hasVoice, onVoicesChange, notifyNoVoice } = await import("../src/lib/speech");
    let calls = 0;
    const off = onVoicesChange(() => {
      calls += 1;
      hasVoice("fr"); // what the audio buttons do on every change
    });
    expect(hasVoice("fr")).toBe(true);
    expect(hasVoice("es")).toBe(false);
    expect(calls).toBeLessThan(5);
    off();
    // A tap on a muted button explains why, every time (the notice after a failed play is once per session).
    notifyNoVoice("es");
    notifyNoVoice("es");
    expect(dispatched).toHaveLength(2);
    expect((dispatched[0] as CustomEvent).detail).toEqual({ lang: "es" });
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

  /** A device voice that needs `ms` for a text. */
  function slowVoice(ms: number) {
    let saying: { u: FakeUtterance; timer: ReturnType<typeof setTimeout> } | null = null;
    const browser = fakeBrowser(FR, (u) => {
      browser.synth.speaking = true;
      const timer = setTimeout(() => {
        browser.synth.speaking = false;
        saying = null;
        u.onend?.();
      }, ms);
      saying = { u, timer };
    });
    browser.synth.cancel.mockImplementation(() => {
      const cut = saying;
      saying = null;
      browser.synth.speaking = false;
      if (!cut) return;
      clearTimeout(cut.timer);
      cut.u.onerror?.({ error: "interrupted" });
    });
    return browser;
  }

  it("an answer does not cut the word of its question that the device is saying: it waits for its end", async () => {
    const { synth, spoken } = slowVoice(500);
    const { play } = await import("../src/lib/speech");
    const first = play("", "arriver", "fr", "word", { auto: true });
    await vi.advanceTimersByTimeAsync(200);
    const second = play("", "aussi", "fr", "word", { auto: true });
    await vi.advanceTimersByTimeAsync(290);
    expect(spoken.map((u) => u.text)).toEqual(["arriver"]);
    await vi.advanceTimersByTimeAsync(200);
    expect(spoken.map((u) => u.text)).toEqual(["arriver", "aussi"]);
    expect(synth.cancel).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(await Promise.all([first, second])).toEqual(["played", "played"]);
  });

  it("but it does not wait for ever, and a word somebody taps is said at once", async () => {
    const { synth, spoken } = slowVoice(5000);
    const { play } = await import("../src/lib/speech");
    void play("", "arriver", "fr", "word", { auto: true });
    void play("", "aussi", "fr", "word", { auto: true });
    await vi.advanceTimersByTimeAsync(1100);
    expect(spoken.map((u) => u.text)).toEqual(["arriver", "aussi"]);
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    void play("", "encore", "fr");
    await vi.advanceTimersByTimeAsync(100);
    expect(spoken.map((u) => u.text)).toEqual(["arriver", "aussi", "encore"]);
    expect(synth.cancel).toHaveBeenCalledTimes(2);
  });

  it("only the last of several waiting words is said", async () => {
    const { spoken } = slowVoice(400);
    const { play } = await import("../src/lib/speech");
    const all = ["un", "deux", "trois"].map((word) => play("", word, "fr", "word", { auto: true }));
    await vi.advanceTimersByTimeAsync(1500);
    expect(spoken.map((u) => u.text)).toEqual(["un", "trois"]);
    expect(await Promise.all(all)).toEqual(["played", "played", "played"]);
  });

  it("on an iPhone the voice is opened inside a tap, until the browser accepted it", async () => {
    const { spoken } = fakeBrowser(FR, () => undefined);
    const taps = new Map<string, () => void>();
    Object.assign(window, {
      addEventListener: (type: string, run: () => void) => taps.set(type, run),
      removeEventListener: (type: string) => taps.delete(type),
    });
    vi.stubGlobal("navigator", { standalone: false });
    await import("../src/lib/speech");
    taps.get("click")?.();
    expect(spoken.map((u) => u.text)).toEqual([""]);
    // The end of a scroll is no tap: the browser says nothing, so the next touch tries again.
    expect(taps.size).toBe(3);
    taps.get("touchend")?.();
    spoken[1].onend?.();
    expect(taps.size).toBe(0);
  });

  it("other browsers need no such thing", async () => {
    fakeBrowser(FR);
    const listen = vi.fn();
    Object.assign(window, { addEventListener: listen, removeEventListener: vi.fn() });
    vi.stubGlobal("navigator", {});
    await import("../src/lib/speech");
    expect(listen).not.toHaveBeenCalled();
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

  it("waits for the requested language when other voices are already loaded", async () => {
    const voices = [...EN];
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
    const { play, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("off");
    expect(await play("https://evil.example/chat.mp3", "chat", "fr")).toBe("played");
    expect(created).toEqual([]);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(spoken[0].text).toBe("chat");
  });
});

// ---------------------------------------------------------------------------
// A word belongs to its card
// ---------------------------------------------------------------------------

/**
 * What the games do: the word of an answer is asked for a moment ahead, and the player may be on the next card by then.
 * The table (components/play/table.tsx) calls stopSpeaking() whenever a card leaves.
 */
describe.each([
  { lang: "fr", voice: "fr-FR", word: "merci", next: "de rien", file: "a/a5/LL-Q150_%28fra%29-LoquaxFR-merci.wav" },
  { lang: "en", voice: "en-GB", word: "thank you", next: "you're welcome", file: "b/b5/LL-Q1860_%28eng%29-Vealhurl-thank_you.wav" },
  { lang: "pt", voice: "pt-BR", word: "obrigado", next: "de nada", file: "c/c5/LL-Q5146_%28por%29-Santamarcanda-obrigado.wav" },
] as const)("a word is not heard over the next card ($lang)", ({ lang, voice, word, next, file }) => {
  const src = `https://upload.wikimedia.org/wikipedia/commons/${file}`;
  const VOICES = [{ lang: voice, name: "Voice", localService: true }];
  /** A game's request: nobody tapped for it. */
  const after = (ms: number) => ({ at: performance.now() + ms, auto: true });

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("planned, but the card went before its moment", async () => {
    const { spoken } = fakeBrowser(VOICES);
    const { play, stopSpeaking } = await import("../src/lib/speech");
    const said = play("", word, lang, "word", after(310));
    await vi.advanceTimersByTimeAsync(200);
    stopSpeaking();
    await vi.advanceTimersByTimeAsync(8000);
    expect(spoken).toEqual([]);
    expect(await said).toBe("played");
    // The next card has its own.
    void play("", next, lang, "word", after(310));
    await vi.advanceTimersByTimeAsync(400);
    expect(spoken.map((u) => u.text)).toEqual([next]);
  });

  it("being said: the device breaks off, and whoever waits is let go although the device does not tell", async () => {
    const { spoken, synth } = fakeBrowser(VOICES, () => undefined);
    const { play, stopSpeaking } = await import("../src/lib/speech");
    const said = play("", word, lang, "word", after(0));
    await vi.advanceTimersByTimeAsync(100);
    stopSpeaking();
    expect(synth.cancel).toHaveBeenCalledTimes(1);
    expect(await said).toBe("played");
    expect(spoken).toHaveLength(1);
  });

  it("called off before the device began, which says it all the same: it is stopped once more", async () => {
    const { spoken, synth } = fakeBrowser(VOICES, () => undefined);
    const { play, stopSpeaking } = await import("../src/lib/speech");
    const onStart = vi.fn();
    void play("", word, lang, "word", { ...after(0), onStart });
    stopSpeaking();
    await vi.advanceTimersByTimeAsync(1500);
    (spoken[0] as { onstart?: () => void }).onstart?.();
    expect(synth.cancel).toHaveBeenCalledTimes(2);
    expect(onStart).not.toHaveBeenCalled();
    // But never at the cost of the word of the next card.
    void play("", next, lang, "word", after(0));
    await vi.advanceTimersByTimeAsync(100);
    (spoken[0] as { onstart?: () => void }).onstart?.();
    expect(synth.cancel).toHaveBeenCalledTimes(2);
  });

  it("the device had yet to load its voices", async () => {
    const voices: typeof VOICES = [];
    const { spoken } = fakeBrowser(voices);
    const { play, stopSpeaking } = await import("../src/lib/speech");
    void play("", word, lang, "word", after(0));
    await vi.advanceTimersByTimeAsync(1000);
    stopSpeaking();
    voices.push(...VOICES);
    await vi.advanceTimersByTimeAsync(8000);
    expect(spoken).toEqual([]);
  });

  it("a second form has yet to be said", async () => {
    const { spoken } = fakeBrowser(VOICES);
    const { play, stopSpeaking } = await import("../src/lib/speech");
    void play("", `${word} / ${next}`, lang, "word", after(0));
    await vi.advanceTimersByTimeAsync(100);
    stopSpeaking();
    await vi.advanceTimersByTimeAsync(3000);
    expect(spoken.map((u) => u.text)).toEqual([word]);
  });

  /** A plain player whose file arrives after `ms`, or never. */
  function slowFile(ms: number, arrives = true) {
    const log: string[] = [];
    vi.stubGlobal("Audio", class {
      onended?: () => void;
      onerror?: () => void;
      private timer?: ReturnType<typeof setTimeout>;
      constructor(public src: string) {}
      play() {
        this.timer = setTimeout(() => {
          if (!arrives) return this.onerror?.();
          log.push("heard");
          this.timer = setTimeout(() => this.onended?.(), 700);
        }, ms);
        return Promise.resolve();
      }
      pause() {
        clearTimeout(this.timer);
        log.push("paused");
      }
      load() {
        log.push("let go");
      }
      removeAttribute(name: string) {
        if (name === "src") this.src = "";
      }
    });
    return log;
  }

  it("its recording is slow, or cannot be had: nothing takes its place", async () => {
    const { spoken } = fakeBrowser(VOICES);
    const slow = slowFile(2500);
    const { play, stopSpeaking } = await import("../src/lib/speech");
    const said = play(src, word, lang, "word", after(310));
    await vi.advanceTimersByTimeAsync(1500);
    stopSpeaking();
    expect(await said).toBe("played");
    await vi.advanceTimersByTimeAsync(8000);
    expect(slow).toEqual(["paused", "let go"]);
    slowFile(2500, false);
    void play(src, word, lang, "word", after(310));
    await vi.advanceTimersByTimeAsync(1500);
    stopSpeaking();
    await vi.advanceTimersByTimeAsync(8000);
    expect(spoken).toEqual([]);
  });

  it("a recording that was heard is let go of: the play key of headphones cannot repeat it", async () => {
    fakeBrowser(VOICES);
    const log = slowFile(50);
    const { play } = await import("../src/lib/speech");
    const said = play(src, word, lang);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await said).toBe("played");
    expect(log).toEqual(["heard", "let go"]);
  });
});

it("a word that somebody taps does not talk over the one the device is saying", async () => {
  vi.resetModules();
  const { synth, spoken } = fakeBrowser([{ lang: "pt-BR", name: "Luciana", localService: true }], () => undefined);
  const heard: string[] = [];
  vi.stubGlobal("Audio", class {
    constructor(public src: string) {}
    play() {
      heard.push(this.src);
      return Promise.resolve();
    }
    pause() {}
    load() {}
    removeAttribute() {}
  });
  const { play } = await import("../src/lib/speech");
  void play("", "de nada", "pt");
  expect(spoken).toHaveLength(1);
  void play("https://upload.wikimedia.org/wikipedia/commons/c/c5/LL-Q5146_%28por%29-Santamarcanda-obrigado.wav", "obrigado", "pt");
  expect(synth.cancel).toHaveBeenCalledTimes(1);
  expect(heard).toHaveLength(1);
  vi.unstubAllGlobals();
});

// ---------------------------------------------------------------------------
// Server neural voice source
// ---------------------------------------------------------------------------

interface FakeAudioEl {
  src: string;
  onended?: () => void;
  onerror?: () => void;
  onplaying?: () => void;
  onpause?: () => void;
}

/** An <audio> that either plays to the end or fails to load, per URL. */
function fakeAudio(fails: (src: string) => boolean) {
  const created: FakeAudioEl[] = [];
  vi.stubGlobal("Audio", class {
    onended?: () => void;
    onerror?: () => void;
    onplaying?: () => void;
    onpause?: () => void;
    constructor(public src: string) {
      created.push(this);
    }
    play() {
      queueMicrotask(() => (fails(this.src) ? this.onerror?.() : this.onended?.()));
      return Promise.resolve();
    }
    pause() {}
    load() {}
    removeAttribute() {}
  });
  return created;
}

describe("speak (server neural voice)", () => {
  beforeEach(() => {
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const FR = [{ lang: "fr-FR", name: "Microsoft Denise Online (Natural)", localService: false }];

  it("plays the cached server clip for text without a recording, and not the browser voice", async () => {
    const { synth } = fakeBrowser(FR);
    const created = fakeAudio(() => false);
    const { speak, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("on");
    expect(await speak({ text: "le/la chat", lang: "fr" })).toBe("played");
    expect(created).toHaveLength(1);
    const url = new URL(created[0].src, "https://mots.test");
    expect(url.pathname).toBe("/api/audio");
    expect(url.searchParams.get("lang")).toBe("fr");
    expect(url.searchParams.get("kind")).toBe("word");
    expect(url.searchParams.get("text")).toBe("le/la chat");
    expect(synth.speak).not.toHaveBeenCalled();
  });

  it("creates the Audio synchronously inside the call (the click)", async () => {
    fakeBrowser(FR);
    const created = fakeAudio(() => false);
    const { speakText, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("on");
    const result = speakText("l'homme", "fr");
    expect(created).toHaveLength(1);
    expect(created[0].src).toContain("lang=fr");
    await result;
  });

  it("never asks the server voice for the learner's language (Spanish, English)", async () => {
    fakeBrowser([...FR, { lang: "es-ES", name: "Microsoft Helena", localService: true }, { lang: "en-GB", name: "Microsoft Hazel", localService: true }]);
    const created = fakeAudio(() => false);
    const { speakText, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("on");
    await speakText("el gato", "es");
    await speakText("the cat", "en");
    expect(created).toHaveLength(0);
  });

  it("a bare word with a recording never reaches the server voice, even when the recording fails", async () => {
    const { synth } = fakeBrowser(FR);
    const created = fakeAudio((src) => src.startsWith("https://upload.wikimedia.org/"));
    const { play, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("on");
    expect(await play("https://upload.wikimedia.org/wikipedia/commons/a/a5/Fr-chat.ogg", "chat", "fr")).toBe("played");
    expect(created.map((a) => a.src.split("?")[0])).toEqual(["https://upload.wikimedia.org/wikipedia/commons/a/a5/Fr-chat.ogg"]);
    expect(synth.speak).toHaveBeenCalledTimes(1);
  });

  it("falls back to the browser voice when the server clip fails", async () => {
    const { synth, spoken } = fakeBrowser(FR);
    const created = fakeAudio((src) => src.startsWith("/api/audio"));
    const { speakText, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("on");
    expect(await speakText("le chat", "fr")).toBe("played");
    expect(created).toHaveLength(1);
    expect(synth.speak).toHaveBeenCalledTimes(1);
    expect(spoken[0].text).toBe("le chat");
  });

  it("remembers a 404 (not configured) for the session: no more requests to the route", async () => {
    const { synth, fetchMock } = fakeBrowser(FR);
    const created = fakeAudio((src) => src.startsWith("/api/audio"));
    const { speakText, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("unknown");
    expect(await speakText("le chat", "fr")).toBe("played"); // the browser voice answered
    expect(created).toHaveLength(1); // one try, before we knew
    await vi.waitFor(() => expect(fetchMock.mock.calls.some(([u]) => String(u).includes("probe=1"))).toBe(true));
    await new Promise((r) => setTimeout(r, 0));
    expect(await speakText("le chien", "fr")).toBe("played");
    expect(created).toHaveLength(1); // not asked again
    expect(synth.speak).toHaveBeenCalledTimes(2);
  });

  it("does not ask the server for text longer than 300 characters", async () => {
    const { synth } = fakeBrowser(FR);
    const created = fakeAudio(() => false);
    const { speak, setServerVoiceState } = await import("../src/lib/speech");
    setServerVoiceState("on");
    const long = "Il fait beau aujourd'hui, ".repeat(15).trim();
    expect(await speak({ text: long, lang: "fr", kind: "sentence" })).toBe("played");
    expect(created).toHaveLength(0);
    expect(synth.speak).toHaveBeenCalled();
  });
});
