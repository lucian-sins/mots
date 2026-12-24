import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { audioLabel, audioState } from "../src/lib/audio-state";
import { DeckRepo } from "../src/lib/decks";
import { type Enricher, retryDeckAudio } from "../src/lib/enrich";
import {
  findLinguaLibre,
  parseLinguaLibreName,
  pickCandidate,
  safeUrl,
  saysAnother,
  shouldRetryAudio,
  soundsLike,
  wordMatch,
  wordVariants,
} from "../src/lib/lingualibre";

const up = (name: string) => `https://upload.wikimedia.org/wikipedia/commons/a/ab/${encodeURIComponent(name.replace(/ /g, "_"))}?utm_source=commons.wikimedia.org`;
const file = (name: string, license = "CC BY-SA 4.0") => ({ title: `File:${name}`, url: up(name), license });

describe("Lingua Libre file names", () => {
  it("parses language, speaker and word", () => {
    expect(parseLinguaLibreName("File:LL-Q150 (fra)-LoquaxFR-bonjour.wav")).toEqual({ qid: "Q150", iso: "fra", speaker: "LoquaxFR", word: "bonjour", ext: "wav" });
    expect(parseLinguaLibreName("LL-Q1321 (spa)-Remux-Casa de los Títeres.wav")?.word).toBe("Casa de los Títeres");
    expect(parseLinguaLibreName("LL-Q150_(fra)-Ben_(Mathsou)-peut-être.wav")).toMatchObject({ speaker: "Ben (Mathsou)", word: "peut-être" });
    expect(parseLinguaLibreName("Fr-chat.ogg")).toBeNull();
  });

  it("matches the word exactly, then by case, but never without its accents", () => {
    expect(wordMatch("été", "été")).toBe(2);
    expect(wordMatch("Paris", "paris")).toBe(1);
    expect(wordMatch("l’eau", "l'eau")).toBe(2);
    expect(wordMatch("eau", "l'eau")).toBe(0);
    expect(wordMatch("chat noir", "chat")).toBe(0);
    expect(wordMatch("marche", "marché")).toBe(0);
    expect(wordMatch("côte", "côté")).toBe(0);
    expect(wordMatch("papa", "papá")).toBe(0);
  });

  it("knows which forms sound like their base word", () => {
    for (const [word, base] of [["gants", "gant"], ["cheveux", "cheveu"], ["amie", "ami"], ["fatiguées", "fatigué"]]) expect(soundsLike(word!, base!, "fr"), word).toBe(true);
    for (const [word, base] of [["sont", "être"], ["petite", "petit"], ["chevaux", "cheval"], ["œufs", "œuf"], ["belle", "beau"]]) expect(soundsLike(word!, base!, "fr"), word).toBe(false);
    // The -s is heard in Spanish and in English.
    expect(soundsLike("guantes", "guante", "es")).toBe(false);
    expect(soundsLike("cats", "cat", "en")).toBe(false);
  });

  it("notices the recording of another word", () => {
    const says = (name: string, word: string, lang: "fr" | "es") => saysAnother(up(name).split("?")[0]!, word, lang);
    expect(says("LL-Q1321 (spa)-Ana-guante.wav", "guantes", "es")).toBe(true);
    expect(says("LL-Q150 (fra)-Ana-être.wav", "sont", "fr")).toBe(true);
    expect(says("LL-Q150 (fra)-Ana-côte.wav", "côté", "fr")).toBe(true);
    expect(says("LL-Q150 (fra)-Ana-gant.wav", "gants", "fr")).toBe(false);
    expect(says("LL-Q150 (fra)-Ana-s’endormir.wav", "s'endormir", "fr")).toBe(false);
    expect(saysAnother("https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/LL-Q150_%28fra%29-Ana-chat.wav/LL-Q150_%28fra%29-Ana-chat.wav.mp3", "chat", "fr")).toBe(false);
    // Other names do not say it for sure, and no recording says nothing.
    expect(says("Fr-Paris--chat.ogg", "chats", "fr")).toBe(false);
    expect(saysAnother("", "chat", "fr")).toBe(false);
  });

  it("prefers an exact word, then the speaker with most recordings, in the right language only", () => {
    const files = [
      file("LL-Q150 (fra)-Anna-Été.wav"),
      file("LL-Q150 (fra)-Zoe-été.wav"),
      file("LL-Q150 (fra)-Bob-été.wav"),
      file("LL-Q1321 (spa)-Luis-été.wav"),
      file("LL-Q150 (fra)-Anna-étés.wav"),
    ];
    const found = pickCandidate(files, "été", "fr", { Bob: 40, Zoe: 3 });
    expect(found?.credit).toBe("Bob · CC BY-SA 4.0");
    // Without an exact file the one with a capital is used.
    expect(pickCandidate([file("LL-Q150 (fra)-Anna-Été.wav")], "été", "fr")?.credit).toContain("Anna");
    expect(pickCandidate([file("LL-Q150 (fra)-Anna-marche.wav")], "marché", "fr")).toBeNull();
    expect(pickCandidate([file("LL-Q1321 (spa)-Luis-casa.wav")], "casa", "fr")).toBeNull();
    expect(pickCandidate([file("LL-Q150 (fra)-Anna-chats.wav")], "chat", "fr")).toBeNull();
  });

  it("only ever returns upload.wikimedia.org URLs, without tracking query", () => {
    expect(safeUrl(up("LL-Q150 (fra)-A-b.wav"))).toMatch(/^https:\/\/upload\.wikimedia\.org\/[^?]+$/);
    expect(safeUrl("https://evil.example/x.wav")).toBe("");
    expect(safeUrl("http://upload.wikimedia.org/x.wav")).toBe("");
    expect(safeUrl("https://upload.wikimedia.org.evil.example/x.wav")).toBe("");
    const bad = [{ title: "File:LL-Q150 (fra)-A-chat.wav", url: "https://evil.example/chat.wav" }];
    expect(pickCandidate(bad, "chat", "fr")).toBeNull();
  });
});

describe("spelling variants", () => {
  it("tries the word (case does not matter to the search), without its article, then what sounds the same", () => {
    expect(wordVariants("L'eau", "fr")).toEqual(["L'eau", "eau"]);
    expect(wordVariants("Chien", "fr")).toEqual(["Chien"]);
    expect(wordVariants("chevaux", "fr", { lemma: "cheval" })).toEqual(["chevaux"]);
    expect(wordVariants("sont", "fr", { lemma: "être" })).toEqual(["sont"]);
    expect(wordVariants("gants", "fr", { lemma: "gant" })).toEqual(["gants", "gant"]);
    expect(wordVariants("d'accord", "fr")).toEqual(["d'accord"]);
    expect(wordVariants("el agua", "es")).toEqual(["el agua", "agua"]);
  });

  it("guesses a singular only when the word is no headword (mais is not mai)", () => {
    expect(wordVariants("mais", "fr")).toEqual(["mais"]);
    expect(wordVariants("chats", "fr", { guessSingular: true })).toEqual(["chats", "chat"]);
    expect(wordVariants("casas", "es", { guessSingular: true })).toEqual(["casas"]);
    expect(wordVariants("lápices", "es", { lemma: "lápiz", guessSingular: true })).toEqual(["lápices"]);
  });
});

describe("retry window", () => {
  const now = new Date("2026-12-21T12:00:00Z");
  it("looks again at most once every 7 days", () => {
    expect(shouldRetryAudio("", now)).toBe(true);
    expect(shouldRetryAudio("2026-12-20T12:00:00Z", now)).toBe(false);
    expect(shouldRetryAudio("2026-12-14T13:00:00Z", now)).toBe(false);
    expect(shouldRetryAudio("2026-12-14T11:00:00Z", now)).toBe(true);
  });
  it("'search now' ignores the window but never looks twice in one run", () => {
    const click = "2026-12-21T11:00:00Z";
    expect(shouldRetryAudio("2026-12-20T12:00:00Z", now, click)).toBe(true);
    expect(shouldRetryAudio("2026-12-21T11:30:00Z", now, click)).toBe(false);
  });
});

describe("findLinguaLibre (no network)", () => {
  function memory() {
    const store = new Map<string, unknown>();
    return {
      store,
      get: async <T,>(key: string) => (store.get(key) as T) ?? null,
      set: async (key: string, value: unknown) => void store.set(key, value),
    };
  }
  const answer = (names: string[]) => ({ query: { pages: names.map((n) => ({ title: `File:${n}`, imageinfo: [{ url: up(n), extmetadata: { LicenseShortName: { value: "CC0" } } }] })) } });

  it("falls through the variants and caches hits and misses", async () => {
    const mem = memory();
    const urls: string[] = [];
    const fetcher = async (url: string) => {
      urls.push(url);
      return decodeURIComponent(url).includes('intitle:"eau"') ? answer(["LL-Q150 (fra)-Ana-eau.wav"]) : answer([]);
    };
    const first = await findLinguaLibre("l'eau", "fr", {}, { fetcher, pauseMs: 0, ...mem });
    expect(first?.url).toMatch(/^https:\/\/upload\.wikimedia\.org\/.+eau\.wav$/);
    expect(first?.credit).toBe("Ana · CC0");
    expect(urls.length).toBe(2);
    const again = await findLinguaLibre("l'eau", "fr", {}, { fetcher, pauseMs: 0, ...mem });
    expect(again?.url).toBe(first?.url);
    expect(urls.length).toBe(2);
  });

  it("double-checks a search miss by the exact file names of the busiest speakers", async () => {
    const mem = memory();
    const seen: string[] = [];
    const fetcher = async (url: string) => {
      seen.push(decodeURIComponent(url.replace(/\+/g, " ")));
      if (url.includes("generator=search")) return answer(["LL-Q150 (fra)-Ana-chat noir.wav", "LL-Q150 (fra)-Ana-chat de gouttière.wav", "LL-Q150 (fra)-Ben-chat blanc.wav"]);
      return { query: { pages: [{ title: "File:LL-Q150 (fra)-Ana-chat.wav", imageinfo: [{ url: up("LL-Q150 (fra)-Ana-chat.wav") }] }, { title: "File:LL-Q150 (fra)-Ben-chat.wav", missing: true }] } };
    };
    const found = await findLinguaLibre("Chat", "fr", {}, { fetcher, pauseMs: 0, ...mem });
    expect(found?.credit).toBe("Ana");
    const probe = seen.find((u) => u.includes("titles="))!;
    expect(probe).toContain("File:LL-Q150 (fra)-Ana-chat.wav|File:LL-Q150 (fra)-Ben-chat.wav");
  });

  it("does not count an unreachable Commons as a miss", async () => {
    const mem = memory();
    const fetcher = async () => ({ error: { code: "cirrussearch-too-busy-error" } });
    await expect(findLinguaLibre("chat", "fr", {}, { fetcher, pauseMs: 0, ...mem })).rejects.toThrow();
    expect([...mem.store.keys()].some((k) => k.startsWith("ll:fra:"))).toBe(false);
  });

  it("returns null (and remembers it) when every variant is missing", async () => {
    const mem = memory();
    let calls = 0;
    const fetcher = async () => (calls++, answer([]));
    expect(await findLinguaLibre("zzz", "es", {}, { fetcher, pauseMs: 0, ...mem })).toBeNull();
    expect(await findLinguaLibre("zzz", "es", {}, { fetcher, pauseMs: 0, ...mem })).toBeNull();
    expect(calls).toBe(1);
  });
});

describe("audio state", () => {
  const rec = "https://upload.wikimedia.org/wikipedia/commons/a/ab/LL-Q150_(fra)-A-chat.wav";
  it("a recording wins, then the device voice, then nothing", () => {
    expect(audioState({ src: rec, text: "chat", lang: "fr", hasVoice: false })).toBe("recording");
    expect(audioState({ src: "", text: "chat", lang: "fr", hasVoice: true })).toBe("device");
    expect(audioState({ src: "", text: "chat", lang: "fr", hasVoice: false })).toBe("none");
  });
  it("never claims a recording that playback would skip", () => {
    expect(audioState({ src: "https://evil.example/a.mp3", text: "chat", lang: "fr", hasVoice: true })).toBe("device");
    expect(audioState({ src: rec, text: "le chat / la chatte", lang: "fr", hasVoice: false })).toBe("none");
    expect(audioState({ src: rec, text: "Il a un chat.", lang: "fr", kind: "sentence", hasVoice: true })).toBe("device");
    expect(audioState({ src: rec, text: "", lang: "fr", hasVoice: true })).toBe("none");
  });
  it("labels", () => {
    const labels = { recording: "Grabación nativa", device: "Voz del dispositivo (sin grabación)", none: "Sin audio" };
    expect(audioLabel("device", labels)).toBe("Voz del dispositivo (sin grabación)");
    expect(audioLabel("recording", labels, "chat")).toBe("Grabación nativa: chat");
  });
});

describe("retrying missing recordings for a deck", () => {
  it("looks only at enriched cards without recording, once per window, and stores what it finds", async () => {
    const repo = new DeckRepo(createClient({ url: ":memory:" }));
    const deck = await repo.createDeck("a@example.com", { name: "D", mode: "fres", articleMode: "definite" });
    await repo.addCards("a@example.com", deck.id, [
      { text: "chat", answer: "gato" },
      { text: "chien", answer: "perro" },
    ]);
    const cards = await repo.listCards("a@example.com", deck.id);
    for (const c of cards) await repo.applyEnrichment(c.id, { pos: "noun" });
    const asked: string[] = [];
    const enricher = {
      kaikki: { details: async () => ({ gender: "", ipa: "", pos: "noun", plural: "", femForm: "", audioUrl: "", lemma: "" }) },
      example: async () => null,
      ai: async () => null,
      lingua: async (word: string, lang: string) => {
        asked.push(`${lang}:${word}`);
        return word === "chat" ? { url: "https://upload.wikimedia.org/x/chat.wav", credit: "Ana · CC0" } : null;
      },
    } as unknown as Enricher;

    const first = await retryDeckAudio(deck, 10, undefined, repo, enricher);
    expect(first).toMatchObject({ processed: 2, remaining: 0, checked: 2 });
    const stored = (await repo.listCards("a@example.com", deck.id)).find((c) => c.text === "chat")!;
    expect(stored.audioUrl).toBe("https://upload.wikimedia.org/x/chat.wav");
    expect(stored.audioCredit).toBe("Ana · CC0");
    expect(stored.audioCheckedAt).not.toBe("");

    asked.length = 0;
    const second = await retryDeckAudio(deck, 10, undefined, repo, enricher);
    expect(second.processed).toBe(0);
    expect(asked).toEqual([]);
    expect(await repo.audioCoverage(deck.id)).toMatchObject({ total: 2, withRecording: 1 });

    // "Search now" looks again at everything still missing.
    const forced = await retryDeckAudio(deck, 10, new Date(Date.now() + 1000).toISOString(), repo, enricher);
    expect(forced.processed).toBe(2);
  });

  it("does not put off the check of the words, which runs at the same time", async () => {
    const repo = new DeckRepo(createClient({ url: ":memory:" }));
    const deck = await repo.createDeck("a@example.com", { name: "D", mode: "fres", articleMode: "definite" });
    const { ids } = await repo.addCards("a@example.com", deck.id, [{ text: "chat", answer: "gato", verifiedVersion: 1 }]);
    await repo.applyEnrichment(ids[0]!, { pos: "noun" }, [], "2026-01-01T00:00:00.000Z");
    const nothing = { kaikki: { details: async () => null }, example: async () => null, ai: async () => null, lingua: async () => null } as unknown as Enricher;
    expect(await retryDeckAudio(deck, 10, undefined, repo, nothing)).toMatchObject({ processed: 1, checked: 1 });
    expect((await repo.cardsToEnrich(deck.id, 0)).remaining).toBe(1);
  });

  it("a Commons outage leaves the card eligible", async () => {
    const repo = new DeckRepo(createClient({ url: ":memory:" }));
    const deck = await repo.createDeck("a@example.com", { name: "D", mode: "fres", articleMode: "definite" });
    await repo.addCards("a@example.com", deck.id, [{ text: "chat", answer: "gato" }]);
    const [card] = await repo.listCards("a@example.com", deck.id);
    await repo.applyEnrichment(card.id, { pos: "noun" });
    const enricher = {
      kaikki: { details: async () => ({ gender: "", ipa: "", pos: "noun", plural: "", femForm: "", audioUrl: "", lemma: "" }) },
      example: async () => null,
      ai: async () => null,
      lingua: async () => {
        throw new Error("busy");
      },
    } as unknown as Enricher;
    const result = await retryDeckAudio(deck, 10, undefined, repo, enricher);
    expect(result).toMatchObject({ processed: 1, checked: 0, remaining: 1 });
  });
});
