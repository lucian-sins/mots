/** The kiosk: ready-made decks for every language, and how somebody makes one theirs. */
import { existsSync } from "node:fs";
import { createClient } from "@libsql/client";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Kiosk from "../src/components/Kiosk";
import { getDict, translateMessage } from "../src/i18n";
import { VERIFY_VERSION } from "../src/lib/articles";
import { ensureSchema } from "../src/lib/db";
import { COVER_KEYS, scenesOf } from "../src/lib/deck-covers";
import { type Deck, DeckRepo } from "../src/lib/decks";
import { falseFriend } from "../src/lib/false-friends";
import { kioskCards, kioskDeck, kioskDecks, kioskMode, kioskSound, speaks, takeFromKiosk, takenFromKiosk } from "../src/lib/kiosk";
import { KIOSK_LEVELS, kioskIconSrc, kioskStandSrc, startLevel } from "../src/lib/kiosk-shelf";
import { LEARNT_LANGS, type LearntLang, type OwnLang, defaultArticles } from "../src/lib/lang";
import { defaultDeckMode } from "../src/lib/ui-language";
import { RECORDING_ORIGIN, recordingSays } from "../src/lib/voice-source";
import { POST } from "../src/pages/api/kiosk";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const PAIRS = [["fr", "es"], ["fr", "en"], ["en", "es"], ["pt", "es"], ["pt", "en"]] as const satisfies readonly (readonly [LearntLang, OwnLang])[];

const state = vi.hoisted(() => ({ repo: null as unknown }));
vi.mock("../src/lib/decks", async (original) => ({ ...(await original<typeof import("../src/lib/decks")>()), getDeckRepo: () => state.repo }));

let repo: DeckRepo;
beforeEach(async () => {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', '2026-12-26T10:00:00.000Z')", args: [email] });
  }
  repo = new DeckRepo(client);
  state.repo = repo;
});

const picture = (src: string) => existsSync(`public${src.split("?")[0]}`);

describe("the shelves", () => {
  it("are filled for every language, and English is learnt from Spanish", () => {
    expect(new Set(PAIRS.map(([learnt]) => learnt))).toEqual(new Set(LEARNT_LANGS));
    expect([speaks("fr", "en"), speaks("fr", "es"), speaks("en", "en"), speaks("pt", "en")]).toEqual(["en", "es", "es", "en"]);
    for (const lang of LEARNT_LANGS) expect(picture(kioskStandSrc(lang)), lang).toBe(true);
  });

  it.each(PAIRS)("%s from %s: decks of 20 different words, with a picture and backgrounds", (learnt, own) => {
    const decks = kioskDecks(learnt, own);
    expect(decks).toHaveLength(44);
    expect(new Set(decks.map((deck) => deck.key)).size).toBe(44);
    for (const locale of ["es", "en"] as const) expect(new Set(decks.map((deck) => deck.titles[locale])).size).toBe(44);
    for (const level of KIOSK_LEVELS) expect(decks.filter((deck) => deck.level === level).length, level).toBeGreaterThanOrEqual(12);
    const fitting = new Set(scenesOf(learnt));
    for (const { key, words, covers } of decks) {
      expect(words, key).toHaveLength(20);
      expect(new Set(words.map(({ word }) => word)).size, key).toBe(20);
      expect(new Set(words.map(({ meaning }) => meaning)).size, key).toBe(20);
      expect(words.filter(({ word, meaning }) => !word || !meaning || word !== word.trim() || meaning !== meaning.trim()), key).toEqual([]);
      expect(picture(kioskIconSrc(key)), key).toBe(true);
      expect(covers.filter((cover) => !COVER_KEYS.includes(cover)), key).toEqual([]);
    }
    // Clothes or the human body have no scene of their own: any background does.
    expect(decks.filter(({ covers }) => covers.some((cover) => fitting.has(cover))).length).toBeGreaterThanOrEqual(30);
  });

  it("have what only one language has, and its false friends", () => {
    const keys = (learnt: LearntLang) => kioskDecks(learnt, "es").map((deck) => deck.key);
    expect(keys("fr")).toEqual(expect.arrayContaining(["bakery", "paris", "friends"]));
    expect(keys("en")).toEqual(expect.arrayContaining(["phrasal", "british", "friends"]));
    expect(keys("pt")).toEqual(expect.arrayContaining(["beach", "carnival", "friends"]));
    expect(keys("en")).not.toContain("bakery");
    for (const [learnt, own] of PAIRS) {
      for (const { word } of kioskDeck(learnt, own, "friends")!.words) expect(falseFriend(word, learnt, own), `${learnt}-${own} ${word}`).not.toBe("");
    }
  });
});

describe("the cards", () => {
  it.each(PAIRS)("%s from %s: come complete, without asking anybody", async (learnt, own) => {
    const nobody = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
    const mode = kioskMode(learnt, own);
    expect(mode).toBe(defaultDeckMode(own, learnt));
    const missing: string[] = [];
    for (const deck of kioskDecks(learnt, own)) {
      const cards = await kioskCards(deck, mode);
      expect(cards.map(({ answer, text }) => ({ word: answer, meaning: text }))).toEqual(deck.words);
      for (const card of cards) {
        const lacks = [
          card.verifiedVersion !== VERIFY_VERSION && "a check",
          !card.pos && "a kind of word",
          !card.ipa && "a pronunciation",
          !card.exampleFr && "a sentence",
          !card.exampleEs && "what the sentence means",
          !card.enrichedAt && "being complete",
          card.audioUrl && !card.audioCredit && "the name of who says it",
        ].filter(Boolean);
        if (lacks.length > 0) missing.push(`${deck.key}: ${card.answer} lacks ${lacks.join(", ")}`);
        if (deck.key === "friends" && !(card.falseFriend && card.note)) missing.push(`friends: ${card.answer} has no warning`);
      }
    }
    expect(missing).toEqual([]);
    expect(nobody).not.toHaveBeenCalled();
    nobody.mockRestore();
  });

  it("nouns have their gender and their article", async () => {
    const card = async (learnt: LearntLang, own: OwnLang, word: string) => {
      const deck = kioskDecks(learnt, own).find((one) => one.words.some((row) => row.word === word))!;
      return (await kioskCards(deck, kioskMode(learnt, own))).find((one) => one.answer === word)!;
    };
    expect(await card("fr", "es", "lundi")).toMatchObject({ text: "lunes", pos: "noun", targetGender: "m" });
    expect(await card("fr", "en", "baguette")).toMatchObject({ pos: "noun", targetGender: "f", plural: "baguettes" });
    expect(await card("pt", "es", "praia")).toMatchObject({ text: "playa", pos: "noun", targetGender: "f" });
  });

  it("are heard from native speakers, in files named after the word", () => {
    expect(kioskSound("bonjour", "fr")).toMatchObject({ url: "https://upload.wikimedia.org/wikipedia/commons/a/a5/LL-Q150_%28fra%29-LoquaxFR-bonjour.wav" });
    expect(kioskSound("no such word", "fr")).toBeNull();
    const heard: Record<string, number> = {};
    for (const [learnt, own] of PAIRS) {
      for (const { words } of kioskDecks(learnt, own)) {
        for (const { word } of words) {
          const sound = kioskSound(word, learnt);
          if (!sound) continue;
          heard[learnt] = (heard[learnt] ?? 0) + 1;
          expect(sound.url.startsWith(RECORDING_ORIGIN) && recordingSays(sound.url, word), `${word}: ${sound.url}`).toBe(true);
          expect(sound.credit).toMatch(/^.+ · (?:CC|Public domain)/);
        }
      }
    }
    expect(heard.fr).toBeGreaterThan(1_500);
    expect(heard.en).toBeGreaterThan(400);
  });
});

describe("taking a deck", () => {
  const words = async (user: string, id: string) => (await repo.listCards(user, id)).map((card) => card.answer);

  it("gives a deck of their own, in the order of the shelf, with nothing left to look up", async () => {
    const id = (await takeFromKiosk(repo, ANA, "fr", "es", "calendar"))!;
    const wanted = kioskDeck("fr", "es", "calendar")!;
    const deck = (await repo.getDeck(ANA, id)) as Deck;
    expect(deck).toMatchObject({ name: wanted.titles.es, mode: "esfr", articleMode: defaultArticles("esfr"), userId: ANA });
    expect(wanted.covers).toContain(deck.cover);
    expect(await words(ANA, id)).toEqual(wanted.words.map(({ word }) => word));
    expect((await repo.cardsToEnrich(id, 0, { verifyOnly: true })).remaining).toBe(0);
    expect((await repo.cardsToEnrich(id, 0, {})).remaining).toBe(0);
    // Its words without a recording are looked for on the page of the deck, like those of any other.
    const silent = wanted.words.filter(({ word }) => !kioskSound(word, "fr")).length;
    expect((await repo.cardsToRetryAudio(id, 0, new Date(Date.now() - 7 * 86_400_000).toISOString())).remaining).toBe(silent);
  });

  it("twice gives the same one; a deleted one can be taken again", async () => {
    const id = await takeFromKiosk(repo, ANA, "fr", "es", "travel");
    expect(await takeFromKiosk(repo, ANA, "fr", "es", "travel")).toBe(id);
    expect(await repo.listDecks(ANA)).toHaveLength(1);
    await repo.deleteDeck(ANA, id!);
    expect((await takenFromKiosk(repo, ANA, "fr", "es")).size).toBe(0);
    const again = await takeFromKiosk(repo, ANA, "fr", "es", "travel");
    expect(again).not.toBe(id);
    expect(await words(ANA, again!)).toHaveLength(20);
  });

  it("is for each person, each language and each explanation", async () => {
    const ana = await takeFromKiosk(repo, ANA, "fr", "es", "travel");
    const ben = await takeFromKiosk(repo, BEN, "fr", "es", "travel");
    const portuguese = await takeFromKiosk(repo, ANA, "pt", "es", "travel");
    const english = await takeFromKiosk(repo, ANA, "fr", "en", "travel");
    expect(new Set([ana, ben, portuguese, english]).size).toBe(4);
    expect(await takenFromKiosk(repo, ANA, "fr", "es")).toEqual(new Map([["travel", ana]]));
    expect(await takenFromKiosk(repo, ANA, "pt", "es")).toEqual(new Map([["travel", portuguese]]));
    expect(await takenFromKiosk(repo, ANA, "en", "es")).toEqual(new Map());
    expect((await repo.getDeck(ANA, english!))!.name).toBe(kioskDeck("fr", "en", "travel")!.titles.en);
    // English learnt with the app in English: explained in Spanish, with the name that was on the shelf.
    const own = (await takeFromKiosk(repo, BEN, "en", "en", "travel"))!;
    expect(await repo.getDeck(BEN, own)).toMatchObject({ mode: "esen", name: kioskDeck("en", "es", "travel")!.titles.en });
  });

  it("a copy is an ordinary deck, in the same order", async () => {
    const id = (await takeFromKiosk(repo, ANA, "fr", "es", "calendar"))!;
    const copy = (await repo.duplicateDeck(ANA, id, "Copia"))!;
    expect(await words(ANA, copy.id)).toEqual(await words(ANA, id));
    expect(await takenFromKiosk(repo, ANA, "fr", "es")).toEqual(new Map([["calendar", id]]));
  });

  it("gives each deck another background while there is one that fits", async () => {
    const cover = async (key: string) => (await repo.getDeck(ANA, (await takeFromKiosk(repo, ANA, "fr", "es", key))!))!.cover;
    // Both would like the market best.
    expect([await cover("food"), await cover("colours")]).toEqual(["marche", expect.not.stringMatching("marche")]);
    expect(await cover("weather")).toBe("montgolfiere");
  });

  it("of an unknown name gives nothing", async () => {
    expect(await takeFromKiosk(repo, ANA, "fr", "es", "nothing")).toBeNull();
    expect(await takeFromKiosk(repo, ANA, "en", "es", "bakery")).toBeNull();
    expect(await repo.listDecks(ANA)).toEqual([]);
  });

  it("leaves no empty deck behind when the cards cannot be saved", async () => {
    vi.spyOn(repo, "addCards").mockRejectedValueOnce(new Error("offline"));
    await expect(takeFromKiosk(repo, ANA, "fr", "es", "travel")).rejects.toThrow("offline");
    expect(await repo.listDecks(ANA)).toEqual([]);
  });
});

describe("the request", () => {
  const post = (body: BodyInit, type: string, email = ANA) =>
    (POST as unknown as (context: unknown) => Promise<Response>)({
      request: new Request("http://localhost/api/kiosk", { method: "POST", headers: { "Content-Type": type }, body }),
      locals: { user: email ? { email, learning: ["fr"], lang: "fr" } : null, locale: "es" },
    });
  const JSON_TYPE = "application/json";
  const FORM = "application/x-www-form-urlencoded";

  it("answers the button with the id, and the form with the page of the deck", async () => {
    const taken = await post(JSON.stringify({ key: "travel" }), JSON_TYPE);
    const { id } = (await taken.json()) as { id: string };
    expect([taken.status, (await repo.getDeck(ANA, id))!.userId]).toEqual([201, ANA]);
    const form = await post("key=travel", FORM);
    expect([form.status, form.headers.get("Location")]).toEqual([303, `/app/decks/${id}`]);
  });

  it("says no to who is not signed in and to a deck that does not exist", async () => {
    expect((await post(JSON.stringify({ key: "travel" }), JSON_TYPE, "")).status).toBe(401);
    const unknown = await post(JSON.stringify({ key: "../x" }), JSON_TYPE);
    const { error } = (await unknown.json()) as { error: string };
    expect(unknown.status).toBe(404);
    expect(translateMessage(error, "es")).toBe("Ese mazo no está en el quiosco.");
    expect((await post("key=x", FORM)).headers.get("Location")).toBe("/app/kiosk");
  });
});

describe("the page", () => {
  it("starts at the level somebody gave themselves", () => {
    expect(["", "A1", "A2", "B1", "B2", "C1", "C2", "other"].map(startLevel)).toEqual(["a", "a", "a", "b", "b", "c", "c", "a"]);
  });

  it("shows one level, a + for each deck and a check on theirs", () => {
    const decks = kioskDecks("fr", "es").map(({ key, level, titles }) => ({ key, level, title: titles.es, id: key === "calendar" ? "d1" : "" }));
    const t = getDict("es", "fr").kiosk;
    const html = render(h(Kiosk, { decks, start: "a", labels: t }));
    const shown = decks.filter((deck) => deck.level === "a");
    expect(html.match(/class="kiosk-deck"/g)).toHaveLength(shown.length);
    expect(html.match(/class="kiosk-take"/g)).toHaveLength(shown.length - 1);
    expect(html).toContain('href="/app/decks/d1"');
    expect(html).toContain(`<span class="sr-only">${t.yours}</span>`);
    expect(html).toContain('href="/app/kiosk/travel"');
    expect(html).not.toContain(decks.find((deck) => deck.level === "b")!.title);
  });
});
