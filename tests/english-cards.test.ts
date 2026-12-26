import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import list from "../src/data/common-words-en";

// Sentences found by the search are cached; keep the tests off any database.
const cached = new Map<string, unknown>();
vi.mock("../src/lib/cache", () => ({ cacheGet: async (key: string) => cached.get(key) ?? null, cacheSet: async (key: string, value: unknown) => void cached.set(key, value) }));

const { DeckRepo } = await import("../src/lib/decks");
const { enrichDeck, retryAudio } = await import("../src/lib/enrich");
const { falseFriend } = await import("../src/lib/false-friends");
const { normalizeEntry, screenHeadwords } = await import("../src/lib/headword");
const { Kaikki } = await import("../src/lib/kaikki");
const { findLinguaLibre, pickCandidate } = await import("../src/lib/lingualibre");
const { findExample, readyExamples } = await import("../src/lib/tatoeba");
type Enricher = import("../src/lib/enrich").Enricher;
type EntryInput = import("../src/lib/headword").EntryInput;
type Mode = import("../src/lib/lang").Mode;

const USER = "ana@example.com";
afterEach(() => cached.clear());

/** The app's own dictionary and lists; nothing else can be reached. */
const ownWords = () =>
  new Kaikki(
    createClient({ url: ":memory:" }),
    async () => {
      throw new Error("out of reach");
    },
    true,
  );
const enricher = (over: Partial<Enricher> = {}): Enricher => ({ kaikki: ownWords(), example: async () => null, ai: async () => null, lingua: async () => null, ...over });

async function deckWith(mode: Mode, rows: { text: string; answer: string; note?: string }[]) {
  const repo = new DeckRepo(createClient({ url: ":memory:" }));
  const deck = await repo.createDeck(USER, { name: "Inglés", mode, articleMode: "none" });
  await repo.addCards(USER, deck.id, rows);
  const card = async (word: string) => (await repo.listCards(USER, deck.id)).find(({ text, answer }) => text === word || answer === word)!;
  return { repo, deck, card };
}

describe("the word on an English card", () => {
  it("is stored bare: go, not to go; dog, not a dog", () => {
    const stored = (text: string, answer: string, mode: Mode) => {
      const out = normalizeEntry({ text, answer }, mode);
      return [out.text, out.answer];
    };
    expect(stored("to go", "ir", "enes")).toEqual(["go", "ir"]);
    expect(stored("ir", "To go", "esen")).toEqual(["ir", "go"]);
    expect(stored("el perro", "a dog", "esen")).toEqual(["perro", "dog"]);
    expect(stored("the dog", "el perro", "enes")).toEqual(["dog", "perro"]);
    // Only the to of a verb.
    expect(stored("to", "a", "enes")).toEqual(["to", "a"]);
    expect(stored("to the left", "a la izquierda", "enes")[0]).toBe("to the left");
    expect(stored("today", "hoy", "enes")).toEqual(["today", "hoy"]);
    // Where English is the learner's own language it stays as they wrote it.
    expect(stored("aller", "to go", "fren")).toEqual(["aller", "to go"]);
  });

  it("the Spanish gender is kept, and English has none", () => {
    const house: EntryInput = { text: "la casa", answer: "the house" };
    expect(normalizeEntry(house, "esen")).toMatchObject({ sourceGender: "f" });
    expect(normalizeEntry(house, "esen").targetGender).toBeUndefined();
  });

  it("a verb of two words is a word when the dictionary has it", async () => {
    const kaikki = ownWords();
    const items = [{ text: "to give up", answer: "rendirse" }, { text: "my brother is tall", answer: "mi hermano es alto" }, { text: "to run", answer: "correr" }];
    const { accepted, refused } = await screenHeadwords(items.map((item) => normalizeEntry(item, "enes")), "enes", async (word) => (await kaikki.lookup(word, "enes")).meanings.length > 0);
    expect(accepted.map(({ text }) => text)).toEqual(["give up", "run"]);
    expect(refused.map(({ text }) => text)).toEqual(["my brother is tall"]);
  });
});

describe("completing an English card", () => {
  it("adds the pronunciation, the forms and the sentence of its meaning", async () => {
    const { repo, deck, card } = await deckWith("enes", [{ text: "go", answer: "ir" }, { text: "child", answer: "niño" }]);
    await enrichDeck(deck, 10, repo, enricher({ example: (word, wanted) => findExample(word, wanted, async () => Promise.reject(new Error("no search"))) }));
    const go = await card("go");
    expect(go).toMatchObject({ pos: "verb", ipa: "/ɡəʊ/", sourceGender: "", falseFriend: false, note: "" });
    expect(go.exampleFr).toMatch(/\bgo\b/i);
    expect(go.exampleEs).not.toBe("");
    const child = await card("child");
    expect(child).toMatchObject({ pos: "noun", plural: "children", sourceGender: "", targetGender: "m" });
  });

  it("warns of a false friend, in either direction", async () => {
    for (const [mode, row] of [["enes", { text: "embarrassed", answer: "avergonzado" }], ["esen", { text: "avergonzado", answer: "embarrassed" }]] as const) {
      const { repo, deck, card } = await deckWith(mode, [row]);
      await enrichDeck(deck, 10, repo, enricher());
      expect(await card("embarrassed"), mode).toMatchObject({ falseFriend: true, note: "No es «embarazada». Eso se dice «pregnant»." });
    }
  });

  it("leaves a note of their own alone, and does not listen to the AI about false friends", async () => {
    const { repo, deck, card } = await deckWith("enes", [{ text: "embarrassed", answer: "avergonzado", note: "Con dos erres." }, { text: "chair", answer: "silla" }]);
    const ai = vi.fn(async () => ({ falseFriend: true, note: "No es lo que parece.", exampleFr: "", exampleEs: "", gender: "", pos: "", femForm: "", plural: "" }));
    await enrichDeck(deck, 10, repo, enricher({ ai: ai as unknown as Enricher["ai"] }));
    expect(ai).toHaveBeenCalled();
    expect(await card("embarrassed")).toMatchObject({ falseFriend: false, note: "Con dos erres." });
    expect(await card("chair")).toMatchObject({ falseFriend: false, note: "" });
  });

  it("the warning goes with the word it is about", async () => {
    const { repo, deck, card } = await deckWith("enes", [{ text: "library", answer: "biblioteca" }]);
    await enrichDeck(deck, 10, repo, enricher());
    const before = await card("library");
    expect(before.note).toBe(falseFriend("library", "en", "es"));
    // Another translation is still the same word; the form sends every field back as it was.
    await repo.updateCard(USER, before.id, { answer: "la biblioteca pública", note: before.note, falseFriend: true });
    expect(await card("library")).toMatchObject({ falseFriend: true, note: before.note });
    const after = (await repo.updateCard(USER, before.id, { text: "bookshop", answer: "librería", note: before.note, falseFriend: true }))!;
    expect(after).toMatchObject({ text: "bookshop", falseFriend: false, note: "" });
    // What they wrote themselves stays, whatever the word.
    await repo.updateCard(USER, before.id, { note: "La de la esquina.", falseFriend: false });
    expect(await repo.updateCard(USER, before.id, { text: "shop", answer: "tienda" })).toMatchObject({ note: "La de la esquina." });
  });

  it("a French card gets the French warning, not the English one", async () => {
    const { repo, deck, card } = await deckWith("fres", [{ text: "embarrassé", answer: "avergonzado" }, { text: "library", answer: "biblioteca" }]);
    await enrichDeck(deck, 10, repo, enricher());
    expect(await card("embarrassé")).toMatchObject({ falseFriend: true, note: "No es «embarazada». Eso se dice «enceinte»." });
    expect(await card("library")).toMatchObject({ falseFriend: false, note: "" });
  });
});

const up = (name: string) => `https://upload.wikimedia.org/wikipedia/commons/a/ab/${encodeURIComponent(name.replace(/ /g, "_"))}`;
const BRITISH = "LL-Q1860 (eng)-Vealhurl-water.wav";
const OTHER = "LL-Q1860 (eng)-Wodencafe-water.wav";

describe("the recording of an English word", () => {
  const page = (name: string) => ({ title: `File:${name}`, imageinfo: [{ url: up(name), extmetadata: { LicenseShortName: { value: "CC0" } } }] });
  const memory = () => {
    const store = new Map<string, unknown>();
    return { store, get: async <T,>(key: string) => (store.get(key) as T) ?? null, set: async (key: string, value: unknown) => void store.set(key, value) };
  };

  it("is a British one where there is one, however much the others record", () => {
    const files = [OTHER, BRITISH].map((name) => ({ title: `File:${name}`, url: up(name), license: "CC0" }));
    expect(pickCandidate(files, "water", "en", { Wodencafe: 9_000 })?.credit).toBe("Vealhurl · CC0");
    expect(pickCandidate(files.slice(0, 1), "water", "en")?.credit).toBe("Wodencafe · CC0");
  });

  it("asks the British speakers first, and everybody only when they have none", async () => {
    const run = async (theirs: string[]) => {
      const mem = memory();
      const asked: string[] = [];
      const fetcher = async (url: string) => {
        const search = url.includes("generator=search");
        asked.push(search ? "search" : "names");
        return { query: { pages: (search ? [OTHER] : theirs).map(page) } };
      };
      return { found: await findLinguaLibre("water", "en", {}, { fetcher, pauseMs: 0, ...mem }), asked, keys: [...mem.store.keys()] };
    };
    const here = await run([BRITISH]);
    expect([here.found?.credit, here.asked]).toEqual(["Vealhurl · CC0", ["names"]]);
    // The recordings kept before were from anywhere: English has its own drawer.
    expect(here.keys).toContain("ll2:eng:water");
    const elsewhere = await run([]);
    expect([elsewhere.found?.credit, elsewhere.asked]).toEqual(["Wodencafe · CC0", ["names", "search"]]);
  });

  it("never lets a word that is said in two ways have the recording of the other one", async () => {
    const { repo, deck, card } = await deckWith("enes", [{ text: "close", answer: "cerrar" }]);
    void repo;
    const lingua = vi.fn(async () => ({ url: up("LL-Q1860 (eng)-Vealhurl-close.wav"), credit: "Vealhurl · CC0" }));
    const details = (twoWays: boolean, audioUrl = "") => ({ details: async () => ({ gender: "", ipa: "/kləʊz/", pos: "verb", plural: "", femForm: "", audioUrl, lemma: "", ...(twoWays && { twoWays }) }) });
    const ask = async (twoWays: boolean, audioUrl = "") => (await retryAudio(await card("close"), deck, enricher({ kaikki: details(twoWays, audioUrl) as unknown as Enricher["kaikki"], lingua }))).audioUrl;
    expect(await ask(true)).toBeUndefined();
    expect(lingua.mock.calls.every(([, lang]: unknown[]) => lang === "es")).toBe(true);
    // The one its page gives for this very word is right.
    expect(await ask(true, up("En-uk-to close.ogg"))).toBe(up("En-uk-to close.ogg"));
    expect(await ask(false)).toBe(up("LL-Q1860 (eng)-Vealhurl-close.wav"));
  });

  it("a British voice of somebody else is better than an American one on the page", async () => {
    const { deck, card } = await deckWith("enes", [{ text: "water", answer: "agua" }]);
    const kaikki = { details: async () => ({ gender: "", ipa: "", pos: "noun", plural: "", femForm: "", audioUrl: up("En-us-water.ogg"), lemma: "" }) } as unknown as Enricher["kaikki"];
    const heard = async (name: string) => (await retryAudio(await card("water"), deck, enricher({ kaikki, lingua: async () => ({ url: up(name), credit: "" }) }))).audioUrl;
    expect(await heard(BRITISH)).toBe(up(BRITISH));
    expect(await heard(OTHER)).toBe(up("En-us-water.ogg"));
  });
});

describe("the sentence of an English word", () => {
  const nobody = async () => {
    throw new Error("nobody is asked");
  };
  const find = (word: string, meanings: string[], fetcher: (url: string) => Promise<unknown> = nobody) => findExample(word, { learnt: "en", other: "es", meanings }, fetcher);

  it("goes with the meaning on the card", async () => {
    const [season, coil] = [await find("spring", ["primavera"]), await find("spring", ["muelle"])];
    expect(season?.es).toMatch(/primavera/i);
    expect(coil?.es).toMatch(/muelle/i);
    expect(season?.fr).not.toBe(coil?.fr);
  });

  it("is there for a meaning without its last word too", async () => {
    expect(await find("attend", ["asistir a"])).not.toBeNull();
    expect(await find("attend", ["asistir"])).toEqual(await find("attend", ["asistir a"]));
  });

  it("names its page of Tatoeba, and none when it was written for Mots", () => {
    const all = list.trim().split("\n").flatMap((line) => readyExamples(line.split("|")[0]!.replace(/\*$/, ""), "es", "en"));
    const [theirs, ours] = [all.filter(({ url }) => url), all.filter(({ url }) => !url)];
    expect(theirs.length).toBeGreaterThan(5_000);
    expect(ours.length).toBeGreaterThan(1_000);
    expect(theirs.every(({ url }) => /^https:\/\/tatoeba\.org\/sentences\/show\/\d+$/.test(url!))).toBe(true);
  });

  it("a word that both languages have does not get a French one", () => {
    expect(readyExamples("table", "es", "en").map(({ fr }) => fr)).not.toEqual(readyExamples("table", "es").map(({ fr }) => fr));
    for (const { fr } of readyExamples("table", "es", "en")) expect(fr).toMatch(/\btable\b/i);
  });

  const row = (id: number, text: string, es: string) => ({ id, text, translations: [{ text: es, lang: "spa", is_direct: true }] });

  it("others are asked of Tatoeba: English by people who grew up with it, translated into Spanish", async () => {
    const urls: string[] = [];
    const found = await find("halibut", ["fletán"], async (url) => {
      urls.push(url);
      return { data: [row(9, "The halibut sleeps on the sofa.", "El fletán duerme en el sofá.")] };
    });
    const asked = new URL(urls[0]!).searchParams;
    expect([asked.get("lang"), asked.get("trans:lang"), asked.get("is_native")]).toEqual(["eng", "spa", "yes"]);
    expect(found).toEqual({ fr: "The halibut sleeps on the sofa.", es: "El fletán duerme en el sofá.", source: "tatoeba", url: "https://tatoeba.org/sentences/show/9" });
    expect([...cached.keys()]).toEqual(["tatoeba2:eng-spa:halibut"]);
  });

  it("prefers written English to spoken shortcuts, and does not mind the capital of I", async () => {
    const found = await find("halibut", ["fletán"], async () => ({
      data: [row(1, "We're gonna eat halibut tonight.", "Vamos a comer fletán esta noche."), row(2, "Today I want to eat some halibut.", "Hoy quiero comer fletán.")],
    }));
    expect(found?.fr).toBe("Today I want to eat some halibut.");
    // The space before ? is French.
    const question = await find("turbot", ["rodaballo"], async () => ({ data: [row(3, "Do you like turbot?", "¿Te gusta el rodaballo?")] }));
    expect(question?.fr).toBe("Do you like turbot?");
  });
});
