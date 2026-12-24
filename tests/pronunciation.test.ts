import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SHOWN_VERSION, VERIFY_VERSION } from "../src/lib/articles";
import { DeckRepo, type NewCard } from "../src/lib/decks";
import { type Enricher, enrichDeck, verifyCards } from "../src/lib/enrich";
import { Kaikki, entryUrl } from "../src/lib/kaikki";
import type { Lang, Mode } from "../src/lib/lang";
import { MAX_ENRICH_NOW, POST } from "../src/pages/api/decks/[id]/cards";

const USER = "a@x.com";
const state = vi.hoisted(() => ({ repo: null as unknown, kaikki: null as unknown }));
vi.mock("../src/lib/decks", async (original) => ({ ...(await original<typeof import("../src/lib/decks")>()), getDeckRepo: () => state.repo }));
vi.mock("../src/lib/kaikki", async (original) => ({ ...(await original<typeof import("../src/lib/kaikki")>()), getKaikki: () => state.kaikki }));
vi.mock("../src/lib/groups", () => ({ getGroups: () => ({ addDeckActivity: async () => undefined }) }));
vi.mock("../src/lib/request-limit", () => ({ limitRoute: async () => null }));

const word = (text: string, pos: string, ipa: string, extra: object = {}) => ({ word: text, pos, tags: [], senses: [{ glosses: ["g"] }], sounds: ipa ? [{ ipa }] : [], ...extra });
const entries: Record<string, object[]> = {
  "fr:fr:chat": [word("chat", "noun", "\\ʃa\\", { tags: ["masculine"], translations: [{ lang_code: "es", word: "gato" }, { lang_code: "en", word: "cat" }] })],
  "es:es:gato": [word("gato", "noun", "[ˈgat̪o]", { tags: ["masculine"] })],
  "en:en:cat": [word("cat", "noun", "/kæt/")],
  // A word whose French page has no pronunciation.
  "fr:fr:ronron": [word("ronron", "noun", "", { tags: ["masculine"], translations: [{ lang_code: "en", word: "purr" }] })],
  "en:en:purr": [word("purr", "noun", "/pɜː/")],
};
const pages = new Map(
  Object.entries(entries).map(([key, records]) => {
    const [edition, lang, text] = key.split(":") as [Lang, Lang, string];
    return [entryUrl(edition, lang, text), records.map((record) => JSON.stringify(record)).join("\n")];
  }),
);
const dictionary = (ownList = false) => new Kaikki(createClient({ url: ":memory:" }), async (url) => pages.get(url) ?? null, ownList);
const enricher = (kaikki: Enricher["kaikki"] = dictionary(), extra: Partial<Enricher> = {}): Enricher => ({ kaikki, example: async () => null, ai: async () => null, ...extra });

async function deckOf(mode: Mode, cards: NewCard[] = []) {
  const repo = new DeckRepo(createClient({ url: ":memory:" }));
  const deck = await repo.createDeck(USER, { name: "D", mode, articleMode: "definite" });
  if (cards.length > 0) await repo.addCards(USER, deck.id, cards);
  state.repo = repo;
  const shown = async () => new Map((await repo.listCards(USER, deck.id)).map((card) => [`${card.text} = ${card.answer}`, card]));
  return { repo, deck, shown };
}

/** What is stored for the only card of a deck once its page has completed it. */
async function completed(mode: Mode, card: Partial<NewCard>, using = enricher()) {
  const { repo, deck, shown } = await deckOf(mode, [{ text: "chat", answer: "gato", verifiedVersion: 3, ...card } as NewCard]);
  await enrichDeck(deck, 4, repo, using);
  return [...(await shown()).values()][0]!;
}

beforeEach(() => {
  state.kaikki = dictionary();
});

describe("a new card has the pronunciation of its French word", () => {
  async function add(mode: Mode, items: object[]) {
    const made = await deckOf(mode);
    const response = await POST({
      request: new Request("http://localhost/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ items, enrich: true }) }),
      locals: { user: { email: USER } },
      params: { id: made.deck.id },
    } as never);
    expect(await response.json()).toMatchObject({ added: items.length });
    return made;
  }

  it("on whichever side that is", async () => {
    for (const [mode, text, answer] of [["fres", "chat", "gato"], ["fren", "chat", "cat"], ["esfr", "gato", "chat"], ["enfr", "cat", "chat"]] as const) {
      // Its genders are known already, or not yet.
      for (const genders of [{}, { sourceGender: "m", targetGender: "m" }]) {
        const { shown } = await add(mode, [{ text, answer, ...genders }]);
        expect([mode, (await shown()).get(`${text} = ${answer}`)?.ipa]).toEqual([mode, "[ʃa]"]);
      }
    }
  });

  it("but not over one that was written by hand", async () => {
    const { shown } = await add("fres", [{ text: "chat", answer: "gato", ipa: "/ʃa/" }]);
    expect((await shown()).get("chat = gato")?.ipa).toBe("/ʃa/");
  });

  it("also after the first ones, which are looked up at once", async () => {
    const first = Array.from({ length: MAX_ENRICH_NOW }, (_, index) => ({ text: `mot${index}`, answer: `palabra${index}` }));
    const { repo, deck, shown } = await add("fres", [...first, { text: "chat", answer: "gato" }]);
    expect((await shown()).get("chat = gato")?.ipa).toBe("");
    await enrichDeck(deck, 20, repo, enricher());
    expect((await shown()).get("chat = gato")?.ipa).toBe("[ʃa]");
  });
});

describe("a card from before, with the pronunciation of the other word", () => {
  it("gets the French one", async () => {
    expect((await completed("fres", { ipa: "[ˈgat̪o]" })).ipa).toBe("[ʃa]");
    // Without the ˈ it is told by the page of the other word.
    expect((await completed("fren", { answer: "cat", ipa: "[kæt]" })).ipa).toBe("[ʃa]");
    // The deck was turned around since then.
    expect((await completed("esfr", { text: "gato", answer: "chat", ipa: "[ˈgat̪o]" })).ipa).toBe("[ʃa]");
    // The app's own list knows the French word, and the dictionary the other one.
    expect((await completed("fren", { answer: "cat", ipa: "[kæt]" }, enricher(dictionary(true)))).ipa).toBe("[ʃa]");
  });

  it("has none when the French one is not known", async () => {
    expect((await completed("fren", { text: "ronron", answer: "purr", ipa: "[pɜː]" })).ipa).toBe("");
  });

  it("keeps what somebody wrote", async () => {
    for (const ipa of ["/ʃa/", "ʃa", "[ʃɑ]", "/ˈgato/"]) expect((await completed("fres", { ipa })).ipa).toBe(ipa);
    expect((await completed("fren", { text: "ronron", answer: "purr", ipa: "[ʁɔ̃.ˈʁɔ̃]" })).ipa).toBe("[ʁɔ̃.ˈʁɔ̃]");
  });

  it("is looked at again when the other word could not be asked", async () => {
    const real = dictionary();
    const kaikki: Enricher["kaikki"] = {
      details: (...asked) => real.details(...asked),
      wordInfo: async () => {
        throw new Error("out of reach");
      },
    };
    expect(await completed("fren", { answer: "cat", ipa: "[kæt]" }, enricher(kaikki))).toMatchObject({ ipa: "[kæt]", verifiedVersion: SHOWN_VERSION });
    expect(await completed("fren", { answer: "cat", ipa: "[kæt]" })).toMatchObject({ ipa: "[ʃa]", verifiedVersion: VERIFY_VERSION });
  });

  it("is right before it is studied, or left for the page of its deck when that takes long", async () => {
    const wordInfo = vi.fn();
    const study = async (mode: Mode, card: Partial<NewCard>) => {
      const { repo, shown } = await deckOf(mode, [{ text: "chat", verifiedVersion: 3, ...card } as NewCard]);
      const real = dictionary();
      await verifyCards(repo, USER, [...(await shown()).values()].map(({ id }) => id), enricher({ details: (...asked) => real.details(...asked), wordInfo }, { hurry: true }));
      return [...(await shown()).values()][0]!;
    };
    expect((await study("fres", { answer: "gato", ipa: "[ˈgat̪o]" })).ipa).toBe("[ʃa]");
    expect(await study("fren", { answer: "cat", ipa: "[kæt]" })).toMatchObject({ ipa: "[kæt]", verifiedVersion: SHOWN_VERSION });
    expect(wordInfo).not.toHaveBeenCalled();
  });
});
