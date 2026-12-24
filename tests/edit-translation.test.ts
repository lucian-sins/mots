import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { translateMessage } from "../src/i18n";
import { VERIFY_VERSION, displayArticle } from "../src/lib/articles";
import { editFailureUrl, readDraft } from "../src/lib/card-edit";
import { DeckRepo, DuplicateCardError, type NewCard } from "../src/lib/decks";
import { type Enricher, verifyEdited, wordsOnly } from "../src/lib/enrich";
import { Kaikki, entryUrl } from "../src/lib/kaikki";
import type { Lang, Mode } from "../src/lib/lang";
import { POST } from "../src/pages/api/cards/[id]/update";

const USER = "a@x.com";
const state = vi.hoisted(() => ({ repo: null as unknown, kaikki: null as unknown }));
vi.mock("../src/lib/decks", async (original) => ({ ...(await original<typeof import("../src/lib/decks")>()), getDeckRepo: () => state.repo }));
// Sentences: the ones that come with the app, and no others.
vi.mock("../src/lib/cache", async (original) => ({ ...(await original<typeof import("../src/lib/cache")>()), cacheGet: async () => null, cacheSet: async () => undefined }));
vi.stubGlobal("fetch", async () => {
  throw new Error("no network in tests");
});
vi.mock("../src/lib/kaikki", async (original) => ({ ...(await original<typeof import("../src/lib/kaikki")>()), getKaikki: () => state.kaikki }));

const noun = (word: string, tags: string[], es: string[] = []) => ({ word, pos: "noun", tags, senses: [{ glosses: ["g"] }], translations: es.map((w) => ({ lang_code: "es", word: w })) });
const entries: Record<string, object[]> = {
  "fr:fr:livre": [noun("livre", ["masculine"], ["libro"]), noun("livre", ["feminine"], ["libra"])],
  "fr:fr:déjeuner": [noun("déjeuner", ["masculine"], ["almuerzo"]), { word: "déjeuner", pos: "verb", tags: [], senses: [{ glosses: ["g"] }] }],
  "es:es:libro": [{ ...noun("libro", ["masculine"]), sounds: [{ mp3_url: "https://upload.wikimedia.org/wikipedia/commons/transcoded/a/ab/Otra_cosa.ogg/Otra_cosa.ogg.mp3" }] }],
  "es:es:libra": [noun("libra", ["feminine"])],
};
let asked = 0;
const dictionary = () => {
  const pages = new Map(Object.entries(entries).map(([key, records]) => {
    const [edition, lang, word] = key.split(":") as [Lang, Lang, string];
    return [entryUrl(edition, lang, word), records.map((r) => JSON.stringify(r)).join("\n")];
  }));
  return new Kaikki(createClient({ url: ":memory:" }), async (url) => {
    asked++;
    return pages.get(url) ?? null;
  });
};

const LIVRE: NewCard = {
  text: "livre", answer: "libra", sourceGender: "f", targetGender: "f", pos: "noun", ipa: "[livʁ]", plural: "livres",
  audioUrl: "https://upload.wikimedia.org/livre.mp3", audioUrlEs: "https://upload.wikimedia.org/libra.mp3", exampleFr: "Une livre de beurre.", verifiedVersion: VERIFY_VERSION,
};

async function deckWith(cards: NewCard[], mode: Mode = "fres") {
  const repo = new DeckRepo(createClient({ url: ":memory:" }));
  const deck = await repo.createDeck(USER, { name: "D", mode, articleMode: "definite" });
  const { ids } = await repo.addCards(USER, deck.id, cards);
  for (const id of ids) await repo.applyEnrichment(id, {});
  state.repo = repo;
  const both = async (id = ids[0]!) => {
    const card = (await repo.getCard(USER, id))!;
    return `${displayArticle(card, "text", mode).full} = ${displayArticle(card, "answer", mode).full}`;
  };
  return { repo, deck, ids, id: ids[0]!, both, pending: async () => (await repo.cardsToEnrich(deck.id, 0)).remaining };
}

beforeEach(() => {
  asked = 0;
  state.kaikki = dictionary();
});

describe("another translation is another meaning", () => {
  it("forgets the genders and checks the card again; what belongs to the French word stays", async () => {
    const { repo, id, pending } = await deckWith([LIVRE]);
    expect(await pending()).toBe(0);
    const updated = await repo.updateCard(USER, id, { answer: "libro", sourceGender: "f", targetGender: "f" });
    expect(updated).toMatchObject({ answer: "libro", sourceGender: "", targetGender: "", verifiedVersion: 0, audioUrlEs: "" });
    expect(updated).toMatchObject({ ipa: "[livʁ]", plural: "livres", audioUrl: LIVRE.audioUrl, exampleFr: LIVRE.exampleFr });
    expect(await pending()).toBe(1);
  });

  it("keeps the genders this very edit gives", async () => {
    const { repo, id } = await deckWith([LIVRE]);
    expect(await repo.updateCard(USER, id, { answer: "libro", sourceGender: "m", targetGender: "m" })).toMatchObject({ sourceGender: "m", targetGender: "m" });
    // Written with its article: that says it as well.
    const second = await deckWith([LIVRE]);
    expect(await second.repo.updateCard(USER, second.id, { answer: "el libro", sourceGender: "f", targetGender: "f" })).toMatchObject({ answer: "libro", sourceGender: "", targetGender: "m" });
  });

  it("is not when only something is added behind it, or when other fields change", async () => {
    const { repo, id, pending } = await deckWith([LIVRE]);
    expect(await repo.updateCard(USER, id, { answer: "Libra, medio kilo (peso)", sourceGender: "f", targetGender: "f" })).toMatchObject({ sourceGender: "f", targetGender: "f", verifiedVersion: VERIFY_VERSION });
    expect(await repo.updateCard(USER, id, { note: "n", targetGender: "m" })).toMatchObject({ targetGender: "m", verifiedVersion: VERIFY_VERSION });
    expect(await pending()).toBe(0);
  });

  it("works for the Spanish side of a Spanish to French deck", async () => {
    const { repo, id } = await deckWith([{ ...LIVRE, text: "libra", answer: "livre" }], "esfr");
    expect(await repo.updateCard(USER, id, { text: "libro", answer: "livre", sourceGender: "f", targetGender: "f" })).toMatchObject({ text: "libro", answer: "livre", sourceGender: "", targetGender: "", ipa: "[livʁ]" });
  });

  it("forgets every gender when both words are others", async () => {
    const { repo, id } = await deckWith([{ ...LIVRE, text: "libra", answer: "livre" }], "esfr");
    expect(await repo.updateCard(USER, id, { text: "comer", answer: "manger", sourceGender: "f", targetGender: "f" })).toMatchObject({ sourceGender: "", targetGender: "", pos: "", ipa: "" });
  });

  it("refuses to make two equal cards", async () => {
    const { repo, ids } = await deckWith([LIVRE, { ...LIVRE, answer: "libro" }]);
    await expect(repo.updateCard(USER, ids[1]!, { answer: "la libra" })).rejects.toBeInstanceOf(DuplicateCardError);
    expect((await repo.getCard(USER, ids[1]!))?.answer).toBe("libro");
  });
});

describe("verifyEdited", () => {
  it("gives both articles of the new meaning", async () => {
    const { repo, id, both, pending } = await deckWith([LIVRE]);
    await verifyEdited(repo, USER, (await repo.updateCard(USER, id, { answer: "libro" }))!, wordsOnly(dictionary()));
    expect(await both()).toBe("le livre = el libro");
    expect(await pending()).toBe(0);
  });

  it("leaves the recordings to the background search", async () => {
    for (const audioUrl of [LIVRE.audioUrl, ""]) {
      const { repo, deck, id } = await deckWith([{ ...LIVRE, audioUrl }]);
      await verifyEdited(repo, USER, (await repo.updateCard(USER, id, { answer: "libro" }))!, wordsOnly(dictionary()));
      expect(await repo.getCard(USER, id)).toMatchObject({ audioUrl, audioUrlEs: "", audioCheckedAt: "", verifiedVersion: VERIFY_VERSION });
      expect((await repo.cardsToRetryAudio(deck.id, 5, new Date(0).toISOString())).remaining).toBe(1);
    }
  });

  it("goes by the first of several translations and keeps every word of them", async () => {
    const { repo, id, both } = await deckWith([LIVRE]);
    const long = "libro, tomo, conjunto de hojas (de papel)";
    await verifyEdited(repo, USER, (await repo.updateCard(USER, id, { answer: long }))!, wordsOnly(dictionary()));
    expect(await repo.getCard(USER, id)).toMatchObject({ answer: long, sourceGender: "m", targetGender: "m", note: "" });
    expect(await both()).toBe("le livre = el libro, tomo, conjunto de hojas");
    const inverse = await deckWith([{ ...LIVRE, text: "libra", answer: "livre" }], "esfr");
    await verifyEdited(inverse.repo, USER, (await inverse.repo.updateCard(USER, inverse.id, { text: "libro, tomo" }))!, wordsOnly(dictionary()));
    expect(await inverse.both()).toBe("el libro, tomo = le livre");
  });

  it("takes the article away when the new translation is a verb", async () => {
    const { repo, id, both } = await deckWith([{ text: "déjeuner", answer: "almuerzo", sourceGender: "m", targetGender: "m", pos: "noun", verifiedVersion: VERIFY_VERSION }]);
    expect(await both()).toBe("le déjeuner = el almuerzo");
    await verifyEdited(repo, USER, (await repo.updateCard(USER, id, { answer: "almorzar", sourceGender: "m", targetGender: "m" }))!, wordsOnly(dictionary()));
    expect(await both()).toBe("déjeuner = almorzar");
  });

  it("keeps a gender the person chose where the dictionary has none", async () => {
    const { repo, id, both } = await deckWith([LIVRE]);
    await verifyEdited(repo, USER, (await repo.updateCard(USER, id, { answer: "el librote", sourceGender: "m" }))!, wordsOnly(dictionary()));
    expect(await both()).toBe("le livre = el librote");
  });

  it("does not keep anybody waiting for a slow dictionary", async () => {
    const { repo, id, pending } = await deckWith([LIVRE]);
    const slow = { details: () => new Promise<never>(() => undefined) } as unknown as Enricher["kaikki"];
    const edited = (await repo.updateCard(USER, id, { answer: "libro" }))!;
    await verifyEdited(repo, USER, edited, wordsOnly(slow), 20);
    expect(await pending()).toBe(1); // the page finishes it
  });
});

describe("the sentence of an edited card", () => {
  it("is one for the new meaning when the card comes back", async () => {
    const { repo, id } = await deckWith([{ ...LIVRE, exampleEs: "Una libra de mantequilla." }]);
    await verifyEdited(repo, USER, (await repo.updateCard(USER, id, { answer: "libro" }))!, wordsOnly(dictionary()));
    const card = (await repo.getCard(USER, id))!;
    expect(card.exampleEs).toMatch(/libros?(?!\p{L})/iu);
    expect(card).toMatchObject({ verifiedVersion: VERIFY_VERSION });
  });
});

describe("POST /api/cards/[id]/update", () => {
  const post = (id: string, body: Record<string, string>, form = true) =>
    POST({
      params: { id },
      locals: { user: { email: USER }, locale: "es" },
      request: new Request("http://x/api", { method: "POST", headers: { "Content-Type": form ? "application/x-www-form-urlencoded" : "application/json" }, body: form ? new URLSearchParams(body).toString() : JSON.stringify(body) }),
    } as unknown as Parameters<typeof POST>[0]) as Promise<Response>;

  it("comes back with the new translation already checked", async () => {
    const { id, both } = await deckWith([LIVRE]);
    const response = await post(id, { answer: "libro", sourceGender: "m", targetGender: "m" });
    expect(response.headers.get("location")).toContain("notice=card-updated");
    expect(await both()).toBe("le livre = el libro");
  });

  it("asks the dictionary nothing when the translation stays", async () => {
    const { id } = await deckWith([LIVRE]);
    await post(id, { answer: "libra", note: "peso" });
    expect(asked).toBe(0);
  });

  it("leaves a card that was never completed, and another French word, to the page", async () => {
    const fresh = await deckWith([{ ...LIVRE, verifiedVersion: 0 }]);
    await post(fresh.id, { answer: "libro" });
    expect((await fresh.repo.getCard(USER, fresh.id))?.verifiedVersion).toBe(0);
    const inverse = await deckWith([{ ...LIVRE, text: "libra", answer: "livre" }], "esfr");
    await post(inverse.id, { text: "libra", answer: "tome" });
    expect((await inverse.repo.getCard(USER, inverse.id))?.verifiedVersion).toBe(0);
    expect(await inverse.pending()).toBe(1);
  });

  it("says that the card is already there, and keeps what was written", async () => {
    const { ids } = await deckWith([LIVRE, { ...LIVRE, answer: "libro" }]);
    const response = await post(ids[1]!, { answer: "libra", note: "peso" });
    const to = new URL(response.headers.get("location")!, "http://x");
    expect(translateMessage(to.searchParams.get("error")!, "es")).toBe("Esa tarjeta ya está en el mazo.");
    expect(readDraft(to.searchParams.get("draft"))).toMatchObject({ answer: "libra", note: "peso" });
    expect(to.hash).toBe(`#card-${ids[1]}`);
    expect((await post(ids[1]!, { answer: "libra" }, false)).status).toBe(409);
  });
});

it("a failed edit brings the word back too", () => {
  const url = new URL(editFailureUrl("d", "c", "x", { text: "libro", answer: "livre" }), "http://x");
  expect(readDraft(url.searchParams.get("draft"))).toMatchObject({ text: "libro", answer: "livre" });
});
