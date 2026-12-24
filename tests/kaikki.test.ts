import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import {
  Kaikki,
  bareTerm,
  cleanGloss,
  entryUrl,
  normalizeIpa,
  parseJsonl,
  recordingScore,
} from "../src/lib/kaikki";

const FIXTURE_DIR = fileURLToPath(new URL("./fixtures/kaikki/", import.meta.url));

const FIXTURES: Record<string, string> = {
  [entryUrl("fr", "es", "hasta luego")]: "fr_Espagnol_hasta_luego.jsonl",
  [entryUrl("fr", "fr", "à plus tard")]: "fr_Francais_a_plus_tard.jsonl",
  [entryUrl("fr", "fr", "bonjour")]: "fr_Francais_bonjour.jsonl",
  [entryUrl("es", "fr", "bonjour")]: "es_Frances_bonjour.jsonl",
  [entryUrl("es", "es", "hola")]: "es_Espanol_hola.jsonl",
  [entryUrl("es", "es", "buenos días")]: "es_Espanol_buenos_dias.jsonl",
  [entryUrl("fr", "es", "buenos días")]: "fr_Espagnol_buenos_dias.jsonl",
  [entryUrl("es", "es", "buenas tardes")]: "es_Espanol_buenas_tardes.jsonl",
  [entryUrl("es", "es", "buenas noches")]: "es_Espanol_buenas_noches.jsonl",
  [entryUrl("fr", "es", "buenas noches")]: "fr_Espagnol_buenas_noches.jsonl",
  [entryUrl("es", "es", "buenas")]: "es_Espanol_buenas.jsonl",
  [entryUrl("fr", "fr", "fatigante")]: "fr_Francais_fatigante.jsonl",
  [entryUrl("fr", "fr", "fatigant")]: "fr_Francais_fatigant.jsonl",
  [entryUrl("es", "es", "cansado")]: "es_Espanol_cansado.jsonl",
  [entryUrl("es", "es", "pesado")]: "es_Espanol_pesado.jsonl",
  [entryUrl("es", "es", "fastidioso")]: "es_Espanol_fastidioso.jsonl",
  [entryUrl("es", "es", "fatigante")]: "es_Espanol_fatigante.jsonl",
};

class FixtureFetcher {
  calls: string[] = [];
  async fetch(url: string): Promise<string | null> {
    this.calls.push(url);
    const name = FIXTURES[url];
    return name ? readFileSync(join(FIXTURE_DIR, name), "utf8") : null;
  }
}

function setup() {
  const client = createClient({ url: ":memory:" });
  const fetcher = new FixtureFetcher();
  const kaikki = new Kaikki(client, fetcher.fetch.bind(fetcher));
  return { client, fetcher, kaikki };
}

describe("kaikki URL and parsing helpers", () => {
  it("builds kaikki.org entry URLs", () => {
    expect(entryUrl("fr", "es", "hasta luego")).toBe(
      "https://kaikki.org/frwiktionary/Espagnol/meaning/h/ha/hasta%20luego.jsonl",
    );
    expect(decodeURIComponent(entryUrl("es", "fr", "à"))).toBe(
      "https://kaikki.org/eswiktionary/Francés/meaning/à/à/à.jsonl",
    );
    expect(decodeURIComponent(entryUrl("fr", "fr", "à bientôt")).endsWith("/Français/meaning/à/à /à bientôt.jsonl")).toBe(
      true,
    );
  });

  it("parses JSONL and skips noise", () => {
    expect(parseJsonl('---\n{"word": "a"}\nnot json\n{bad\n{"word": "b"}\n')).toEqual([
      { word: "a" },
      { word: "b" },
    ]);
  });

  it.each([
    ["À plus tard.", ["à plus tard"]],
    ["Hola, buenos días, buenas tardes.", ["hola", "buenos días", "buenas tardes"]],
    ["Salutation.", ["salutation"]],
    [
      "Expresión de saludo utilizada entre dos o más personas, sin importar el momento.",
      ["expresión de saludo utilizada entre dos o más personas, sin importar el momento"],
    ],
    ["ONU", ["ONU"]],
    ["Chien (animal).", ["chien"]],
    ["(Canis lupus familiaris) Perro", ["perro"]],
    ["  ", []],
  ])("cleanGloss(%j)", (gloss, expected) => {
    expect(cleanGloss(gloss)).toEqual(expected);
  });

  it.each([
    ["\\bɔ̃.ʒuʁ\\", "[bɔ̃.ʒuʁ]"],
    ["/ˈola/", "[ˈola]"],
    ["[ˈola]", "[ˈola]"],
    ["ola", "[ola]"],
    ["", ""],
  ])("normalizeIpa(%j)", (raw, expected) => {
    expect(normalizeIpa(raw)).toBe(expected);
  });
});

describe("Kaikki meanings (real kaikki.org fixtures)", () => {
  it("esfr from a French gloss", async () => {
    const { kaikki } = setup();
    const terms = (await kaikki.meanings("hasta luego", "esfr")).map((m) => m.term);
    expect(terms).toEqual(["à plus tard"]);
  });

  it("esfr from the Spanish translation table", async () => {
    const { kaikki } = setup();
    const meanings = await kaikki.meanings("hola", "esfr");
    // "bonjour" lists "hola" back, so the verified one now leads.
    expect(meanings.map((m) => m.term)).toEqual(["bonjour", "salut"]);
    expect(meanings[0].verified).toBe(true);
    expect(meanings[1].context.startsWith("Expresión de saludo")).toBe(true);
    expect(meanings[1].source).toBe("es.wikt translation");
  });

  it("fres merges both sources without duplicates", async () => {
    const { kaikki } = setup();
    const terms = (await kaikki.meanings("bonjour", "fres")).map((m) => m.term);
    expect(terms.slice(0, 3)).toEqual(["hola", "buenos días", "buenas tardes"]);
    expect(terms).toContain("buenas noches");
    expect(terms.filter((t) => t === "hola")).toHaveLength(1);
    expect(new Set(terms.map((t) => t.toLowerCase())).size).toBe(terms.length);
  });

  it("returns no meanings for unknown words (404 cached as miss)", async () => {
    const { kaikki } = setup();
    expect(await kaikki.meanings("zzzqqq", "esfr")).toEqual([]);
  });

  it("converts feminine words to the feminine translations of the masculine base", async () => {
    const { kaikki } = setup();
    const terms = (await kaikki.meanings("fatigante", "fres")).map((m) => m.term);
    expect(terms).toEqual(["cansada", "fatigante", "pesada", "fastidiosa"]);
  });

  it("prefers the native edition for IPA", async () => {
    const { kaikki } = setup();
    expect(await kaikki.ipa("bonjour", "fr")).toBe("[bɔ̃.ʒuʁ]");
    expect(await kaikki.ipa("hola", "es")).toBe("[ˈola]");
    expect(await kaikki.ipa("zzzqqq", "fr")).toBe("");
  });

  it("caches lookups (hits and misses)", async () => {
    const client = createClient({ url: ":memory:" });
    const fetcher = new FixtureFetcher();
    const first = new Kaikki(client, fetcher.fetch.bind(fetcher));
    const firstResult = await first.meanings("bonjour", "fres");
    const calls = fetcher.calls.length;
    const second = new Kaikki(client, fetcher.fetch.bind(fetcher));
    const secondResult = await second.meanings("bonjour", "fres");
    expect(secondResult).toEqual(firstResult);
    expect(fetcher.calls.length).toBe(calls);
  });

  it("falls back to the lowercase form for capitalized words", async () => {
    const { kaikki, fetcher } = setup();
    expect(await kaikki.ipa("Bonjour", "fr")).toBe("[bɔ̃.ʒuʁ]");
    expect(fetcher.calls.some((url) => url.includes("/Bonjour.jsonl"))).toBe(true);
    expect(fetcher.calls.some((url) => url.includes("/bonjour.jsonl"))).toBe(true);
  });
});

describe("Kaikki gender extraction", () => {
  function record(word: string, tags: string[], ipa: string): string {
    return JSON.stringify({
      word,
      pos: "noun",
      tags,
      senses: [{ glosses: ["a meaning"] }],
      sounds: [{ ipa }],
    });
  }

  function customKaikki(map: Map<string, string>): Kaikki {
    const client = createClient({ url: ":memory:" });
    return new Kaikki(client, async (url) => map.get(url) ?? null);
  }

  it("reads gender from record tags in the native edition", async () => {
    const map = new Map<string, string>([
      [entryUrl("fr", "fr", "chat"), record("chat", ["masculine"], "/ʃa/")],
      [entryUrl("es", "es", "gato"), record("gato", ["feminine", "masculine"], "/ˈɡato/")],
      [entryUrl("es", "es", "gata"), record("gata", ["feminine"], "/ˈɡata/")],
    ]);
    const kaikki = customKaikki(map);
    expect(await kaikki.wordInfo("chat", "fr")).toEqual({ gender: "m", ipa: "[ʃa]", af: 8 });
    expect((await kaikki.wordInfo("gato", "es")).gender).toBe("") // tagged masculine and feminine: épicène, no single gender;
    expect((await kaikki.wordInfo("gata", "es")).gender).toBe("f");
  });

  it("returns empty info for unknown words", async () => {
    const kaikki = customKaikki(new Map());
    expect(await kaikki.wordInfo("zzzqqq", "fr")).toEqual({ gender: "", ipa: "" });
  });
});

describe("bareTerm", () => {
  it.each([
    ["chien (animal)", "chien"],
    ["(Canis lupus familiaris) perro", "perro"],
    ["se lever [verbe]", "se lever"],
    ["chien", "chien"],
    ["(animal)", "animal"],
  ])("bareTerm(%j)", (term, expected) => {
    expect(bareTerm(term)).toBe(expected);
  });
});

describe("recordingScore", () => {
  const base = "https://upload.wikimedia.org/wikipedia/commons/transcoded";
  it("prefers a file named after the word and the language", () => {
    const exact = `${base}/4/46/LL-Q150_(fra)-Poslovitch-chat.wav/LL-Q150_(fra)-Poslovitch-chat.wav.mp3`;
    const toulouse = `${base}/b/bc/Fr-chat.ogg/Fr-chat.ogg.mp3`;
    const plural = `${base}/b/bc/Fr-chats.ogg/Fr-chats.ogg.mp3`;
    const quebec = `${base}/b/bc/Fr-ca-chat.ogg/Fr-ca-chat.ogg.mp3`;
    expect(recordingScore(exact, "chat", "fr")).toBeGreaterThanOrEqual(7);
    expect(recordingScore(toulouse, "chat", "fr")).toBeGreaterThanOrEqual(7);
    expect(recordingScore(quebec, "chat", "fr")).toBeLessThan(7);
    expect(recordingScore(quebec, "chat", "fr")).toBeGreaterThan(recordingScore(plural, "chat", "fr"));
    expect(recordingScore(toulouse, "chat", "fr")).toBeGreaterThan(recordingScore(plural, "chat", "fr"));
  });
  it("matches accented words and multi-word terms by file name", () => {
    expect(recordingScore(`${base}/a/ab/Fr-%C3%A9t%C3%A9.ogg/Fr-%C3%A9t%C3%A9.ogg.mp3`, "été", "fr")).toBeGreaterThanOrEqual(7);
    expect(recordingScore(`${base}/a/ab/LL-Q150_(fra)-X-%C3%A0_la_fois.wav/LL-Q150_(fra)-X-%C3%A0_la_fois.wav.mp3`, "à la fois", "fr")).toBeGreaterThanOrEqual(7);
  });
  it("rejects the other language and accepts the right Spanish marks", () => {
    expect(recordingScore(`${base}/a/a2/Es-hola.oga/Es-hola.oga.mp3`, "hola", "fr")).toBe(-1);
    expect(recordingScore(`${base}/a/a2/LL-Q1321_(spa)-X-hola.wav/LL-Q1321_(spa)-X-hola.wav.mp3`, "hola", "fr")).toBe(-1);
    expect(recordingScore(`${base}/a/a2/Es-hola.oga/Es-hola.oga.mp3`, "hola", "es")).toBeGreaterThanOrEqual(7);
    expect(recordingScore(`${base}/a/a2/Fr-bonjour.ogg/Fr-bonjour.ogg.mp3`, "bonjour", "es")).toBe(-1);
  });
  it("keeps an unmarked file usable but behind a marked one", () => {
    expect(recordingScore(`${base}/a/a2/Chat_voix.ogg/Chat_voix.ogg.mp3`, "zzz", "fr")).toBe(0);
  });
  it("picks the matching recording for a real word from the fixtures", async () => {
    const { kaikki } = setup();
    const details = await kaikki.details("bonjour", "fr");
    expect(details.audioUrl).toMatch(/^https:\/\/upload\.wikimedia\.org\//);
    expect(recordingScore(details.audioUrl, "bonjour", "fr")).toBeGreaterThanOrEqual(7);
  });
});

describe("Kaikki verified translations first", () => {
  const rec = (o: Record<string, unknown>) => JSON.stringify(o);
  const sense = (g: string, i = 1) => ({ glosses: [g], sense_index: i });
  const URLS = {
    comprendreFr: entryUrl("es", "fr", "comprendre"), // es.wikt, French entry (b-side not used)
    frFr: entryUrl("fr", "fr", "comprendre"),
    frEs: entryUrl("fr", "es", "comprendre"),
    esCaber: entryUrl("es", "es", "caber"),
    esComprender: entryUrl("es", "es", "comprender"),
    esEntender: entryUrl("es", "es", "entender"),
    esIncluir: entryUrl("es", "es", "incluir"),
  };
  const BODY: Record<string, string> = {
    [URLS.comprendreFr]: "",
    [URLS.frFr]: rec({
      word: "comprendre",
      pos: "verb",
      senses: [sense("Contenir en soi", 1), sense("Saisir par l'esprit", 2)],
      translations: [
        { word: "caber", lang_code: "es", sense_index: 1 },
        { word: "incluir", lang_code: "es", sense_index: 1 },
        { word: "comprender", lang_code: "es", sense_index: 2 },
        { word: "entender", lang_code: "es", sense_index: 2 },
      ],
    }),
    [URLS.esComprender]: rec({
      word: "comprender",
      pos: "verb",
      senses: [sense("Entender")],
      translations: [{ word: "comprendre", lang_code: "fr" }],
    }),
    [URLS.esEntender]: rec({
      word: "entender",
      pos: "verb",
      senses: [sense("Comprender")],
      translations: [{ word: "comprendre", lang_code: "fr" }],
    }),
    [URLS.esCaber]: rec({
      word: "caber",
      pos: "verb",
      senses: [sense("Poder contenerse")],
      translations: [{ word: "tenir", lang_code: "fr" }],
    }),
  };

  it("puts verified translations before sense-order ones", async () => {
    const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => BODY[url] ?? null);
    const meanings = await kaikki.meanings("comprendre", "fres");
    expect(meanings.map((m) => m.term).slice(0, 2).sort()).toEqual(["comprender", "entender"]);
    expect(meanings[0].verified).toBe(true);
    expect(meanings.find((m) => m.term === "caber")?.verified).toBe(false);
    expect(meanings[0].term).not.toBe("caber");
  });

  it("still returns the meanings when the checks fail, and says that it is not sure of them", async () => {
    const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => {
      if (url === URLS.comprendreFr) return null;
      if (url === URLS.frFr) return BODY[url];
      throw new Error("offline");
    });
    const { meanings, unsure } = await kaikki.lookup("comprendre", "fres");
    // The first one was checked by hand (src/data/first-translations.ts), the others go by their place and how usual they are.
    expect(meanings.map((m) => m.term)).toEqual(["comprender", "entender", "incluir", "caber"]);
    expect(meanings.map((m) => m.verified)).toEqual([true, false, false, false]);
    expect(unsure).toBe(true);
  });
});
