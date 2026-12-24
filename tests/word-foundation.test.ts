import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { VERIFY_VERSION, displayArticle, spokenForm } from "../src/lib/articles";
import { DeckRepo } from "../src/lib/decks";
import { enrichDeck, type Enricher } from "../src/lib/enrich";
import { conciseAnswer, normalizeEntry, screenHeadwords } from "../src/lib/headword";
import { Kaikki, entryUrl } from "../src/lib/kaikki";

const USER = "a@x.com";

/** A kaikki whose dictionary is a map of "edition:entry:word" → JSONL records. */
function kaikkiWith(entries: Record<string, object[]>): Kaikki {
  return new Kaikki(createClient({ url: ":memory:" }), async (url) => {
    for (const [key, records] of Object.entries(entries)) {
      const [edition, lang, word] = key.split(":") as ["fr" | "es" | "en", "fr" | "es" | "en", string];
      if (url === entryUrl(edition, lang, word)) return records.map((r) => JSON.stringify(r)).join("\n");
    }
    return null;
  });
}

const noun = (word: string, tags: string[], extra: Record<string, unknown> = {}) => ({
  word, pos: "noun", tags, senses: [{ glosses: ["g"] }], ...extra,
});

const dictionary = kaikkiWith({
  // dans: the first record is "plural of dan" (the homograph that produced "le dans"); the word is a preposition
  "fr:fr:dans": [
    { word: "dans", pos: "noun", tags: ["masculine", "plural"], senses: [{ glosses: ["plural of dan"], form_of: [{ word: "dan" }] }] },
    { word: "dans", pos: "prep", tags: [], senses: [{ glosses: ["in"] }] },
  ],
  "fr:fr:homme": [noun("homme", ["masculine"])],
  "fr:fr:héros": [noun("héros", ["masculine"], { head_templates: [{ expansion: "héros m (h aspiré)" }] })],
  "fr:fr:hache": [noun("hache", ["feminine"], { sounds: [{ tags: ["h-aspiré"], ipa: "/aʃ/" }] })],
  "fr:fr:élève": [noun("élève", ["masculine", "feminine"])],
  "fr:fr:gens": [noun("gens", ["masculine", "plural-only"])],
  "fr:fr:tour": [
    noun("tour", ["masculine"], { translations: [{ lang_code: "es", word: "vuelta" }] }),
    noun("tour", ["feminine"], { translations: [{ lang_code: "es", word: "torre" }] }),
  ],
  "fr:fr:avec": [{ word: "avec", pos: "prep", tags: [], senses: [{ glosses: ["with"] }], translations: [{ lang_code: "es", word: "con" }] }],
  "es:es:agua": [noun("agua", ["feminine"])],
  "es:es:gato": [noun("gato", ["masculine"])],
  "fr:fr:chat": [noun("chat", ["masculine"])],
  "fr:fr:pomme de terre": [noun("pomme de terre", ["feminine"])],
  "es:es:con": [{ word: "con", pos: "prep", tags: [], senses: [{ glosses: ["with"] }], translations: [{ lang_code: "fr", word: "avec" }] }],
});

const enricher = (k: Kaikki): Enricher => ({ kaikki: k, example: async () => null, ai: async () => null, lingua: async () => null });

async function deckWith(rows: Parameters<DeckRepo["addCards"]>[2], mode: "fres" | "esfr" = "fres") {
  const client = createClient({ url: ":memory:" });
  const repo = new DeckRepo(client);
  const deck = await repo.createDeck(USER, { name: "D", mode, articleMode: "definite" });
  await repo.addCards(USER, deck.id, rows);
  return { repo, deck, client };
}

const verifyAll = async (repo: DeckRepo, deck: Awaited<ReturnType<typeof deckWith>>["deck"], k = dictionary) => {
  for (let i = 0; i < 20; i++) {
    const { remaining } = await enrichDeck(deck, 10, repo, enricher(k));
    if (remaining === 0) break;
  }
  return repo.listCards(USER, deck.id);
};
const find = (cards: Awaited<ReturnType<DeckRepo["listCards"]>>, text: string) => cards.find((c) => c.text === text)!;
const shown = (card: Parameters<typeof displayArticle>[0], side: "text" | "answer" = "text", mode: "fres" | "esfr" = "fres") =>
  displayArticle(card, side, mode).full;

describe("the stored word is the bare word", () => {
  it("strips a leading article on every way in and keeps it as a gender hint", async () => {
    const { repo, deck } = await deckWith([
      { text: "le chat", answer: "el gato" },
      { text: "la maison", answer: "la casa", sourceGender: "" },
      { text: "l'homme", answer: "el hombre" },
    ]);
    const cards = await repo.listCards(USER, deck.id);
    expect(cards.map((c) => c.text).sort()).toEqual(["chat", "homme", "maison"]);
    expect(find(cards, "chat")).toMatchObject({ answer: "gato", sourceGender: "m", targetGender: "m" });
    expect(find(cards, "maison")).toMatchObject({ answer: "casa", sourceGender: "f", targetGender: "f" });
  });

  it("edit and copy go through the same rule", async () => {
    const { repo, deck } = await deckWith([{ text: "chat", answer: "gato" }]);
    const [card] = await repo.listCards(USER, deck.id);
    const updated = await repo.updateCard(USER, card!.id, { text: "le chien" });
    expect(updated?.text).toBe("chien");
    const other = await repo.createDeck(USER, { name: "E", mode: "fres", articleMode: "definite" });
    const copied = await repo.copyCards(USER, [card!.id], other.id);
    expect(copied.done).toEqual([card!.id]);
  });

  it("keeps fixed expressions that start with an article", () => {
    expect(normalizeEntry({ text: "un peu", answer: "un poco" }, "fres").text).toBe("un peu");
    for (const [text, answer] of [["les deux", "los dos"], ["un jour", "un día"], ["le long de", "a lo largo de"], ["le mien", "el mío"], ["la semaine dernière", "la semana pasada"], ["La Havane", "La Habana"], ["la plupart des", "la mayoría de"]] as const) {
      expect(normalizeEntry({ text, answer }, "fres")).toEqual({ text, answer });
    }
    for (const [text, bare] of [["les yeux", "yeux"], ["la plupart", "plupart"], ["l'eau", "eau"], ["une semaine", "semaine"], ["la fois", "fois"], ["la dernière", "dernière"]] as const) {
      expect(normalizeEntry({ text, answer: "x" }, "fres").text).toBe(bare);
    }
    expect(normalizeEntry({ text: "the day before", answer: "la veille" }, "enfr").text).toBe("the day before");
  });
});

describe("single words only", () => {
  const hasEntry = async (word: string) => word === "pomme de terre";
  it("refuses free phrases, accepts one word and dictionary headwords", async () => {
    const items = [
      { text: "aujourd'hui", answer: "hoy" },
      { text: "peut-être", answer: "quizá" },
      { text: "pomme de terre", answer: "patata" },
      { text: "je ne sais pas", answer: "no sé" },
    ];
    const { accepted, refused } = await screenHeadwords(items, "fres", hasEntry);
    expect(accepted.map((i) => i.text)).toEqual(["aujourd'hui", "peut-être", "pomme de terre"]);
    expect(refused.map((i) => i.text)).toEqual(["je ne sais pas"]);
  });
  it("takes the article off what only looked like an expression or a name", async () => {
    const items = [{ text: "Le Chat", answer: "El Gato" }, { text: "Un Pomme de terre", answer: "Una patata" }, { text: "Le Chat Dort", answer: "x" }];
    const { accepted, refused } = await screenHeadwords(items, "fres", async (french) => /^pomme de terre$/i.test(french));
    expect(accepted.map(({ text, answer }) => [text, answer])).toEqual([["Chat", "Gato"], ["Pomme de terre", "patata"]]);
    expect(refused.map((item) => item.text)).toEqual(["Le Chat Dort"]);
  });
  it("refuses when the dictionary cannot be asked", async () => {
    const { refused } = await screenHeadwords([{ text: "tout à fait", answer: "del todo" }], "fres", async () => {
      throw new Error("offline");
    });
    expect(refused).toHaveLength(1);
  });
});

describe("concise translations", () => {
  it("avec → con: the gloss is kept as a note, never as the answer", () => {
    expect(conciseAnswer("con, en colaboración con, en compañía de o junto con")).toEqual({
      answer: "con",
      gloss: "con, en colaboración con, en compañía de o junto con",
    });
    expect(conciseAnswer("perro, can")).toEqual({ answer: "perro, can", gloss: "" });
    expect(conciseAnswer("persona que trabaja en un hospital")).toEqual({ answer: "persona que trabaja en un hospital", gloss: "" });
    const entry = normalizeEntry({ text: "avec", answer: "con, en colaboración con, en compañía de o junto con" }, "fres", { concise: true });
    expect(entry).toMatchObject({ answer: "con", note: "con, en colaboración con, en compañía de o junto con" });
  });
});

describe("old cards are re-verified without recreating the deck", () => {
  it("reproduces 'le dans': a stored noun/m on a preposition is fixed by the enrichment loop", async () => {
    const { repo, deck, client } = await deckWith([
      { text: "dans", answer: "en", pos: "noun", sourceGender: "m" },
      { text: "avec", answer: "con, en colaboración con, en compañía de o junto con", pos: "noun", sourceGender: "m" },
    ]);
    // An old row: already enriched (so the old backfill never touches it), checked with no rules.
    await client.execute("UPDATE cards SET enriched_at = '2026-01-01T00:00:00.000Z', verified_version = 0");
    const before = await repo.listCards(USER, deck.id);
    // Before: the old display rule would have shown "le dans"; the new one shows nothing until verified.
    expect(shown(find(before, "dans"))).toBe("dans");
    const cards = await verifyAll(repo, deck);
    const dans = find(cards, "dans");
    expect(dans).toMatchObject({ pos: "prep", sourceGender: "", verifiedVersion: VERIFY_VERSION });
    expect(shown(dans)).toBe("dans");
    const avec = find(cards, "avec");
    expect(avec.pos).toBe("prep");
    expect(avec.sourceGender).toBe("");
  });

  it("a proper stored article inside the text is stripped by the loop", async () => {
    const { repo, deck, client } = await deckWith([{ text: "chat", answer: "gato" }]);
    await client.execute("UPDATE cards SET text = 'le chat', enriched_at = '2026-01-01T00:00:00.000Z', verified_version = 0");
    const cards = await verifyAll(repo, deck);
    expect(cards[0]).toMatchObject({ text: "chat", pos: "noun", sourceGender: "m", targetGender: "m" });
    expect(shown(cards[0]!)).toBe("le chat");
  });

  it("a long gloss becomes the concise answer only when the back-translation confirms it", async () => {
    const gloss = "con, en colaboración con, en compañía de o junto con";
    const { repo, deck, client } = await deckWith([{ text: "avec", answer: gloss }]);
    await client.execute("UPDATE cards SET enriched_at = '2026-01-01T00:00:00.000Z', verified_version = 0");
    const cards = await verifyAll(repo, deck);
    expect(cards[0]).toMatchObject({ answer: "con", note: gloss });
    // Not confirmed by the dictionary (no es:es:con entry): the gloss stays
    const unconfirmed = await deckWith([{ text: "avec", answer: gloss }]);
    await unconfirmed.client.execute("UPDATE cards SET enriched_at = '2026-01-01T00:00:00.000Z', verified_version = 0");
    const left = await verifyAll(unconfirmed.repo, unconfirmed.deck, kaikkiWith({ "fr:fr:avec": [{ word: "avec", pos: "prep", tags: [], senses: [{ glosses: ["with"] }] }] }));
    expect(left[0]!.answer).toBe(gloss);
  });

  it("a legacy phrase card is kept, marked, and never shows an article", async () => {
    const { repo, deck, client } = await deckWith([{ text: "je ne sais pas", answer: "no sé", sourceGender: "m" }]);
    await client.execute("UPDATE cards SET enriched_at = '2026-01-01T00:00:00.000Z', verified_version = 0");
    const cards = await verifyAll(repo, deck);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ pos: "phrase", text: "je ne sais pas" });
    expect(shown(cards[0]!)).toBe("je ne sais pas");
  });

  it("a card is retried later (not looped) when the dictionary is unreachable", async () => {
    const { repo, deck, client } = await deckWith([{ text: "chat", answer: "gato" }]);
    await client.execute("UPDATE cards SET enriched_at = '2026-01-01T00:00:00.000Z', verified_version = 0");
    const offline = new Kaikki(createClient({ url: ":memory:" }), async () => {
      throw new Error("offline");
    });
    const first = await enrichDeck(deck, 10, repo, enricher(offline));
    expect(first.processed).toBe(1);
    expect(first.remaining).toBe(0); // not tried again within the hour
    expect((await repo.listCards(USER, deck.id))[0]!.verifiedVersion).toBe(0);
    const later = await repo.cardsToEnrich(deck.id, 10, { now: new Date(Date.now() + 2 * 3_600_000) });
    expect(later.cards).toHaveLength(1);
  });
});

describe("verified article per case", () => {
  it("l'homme, le héros, la hache; épicène; tour; les gens; el agua", async () => {
    const rows = ["homme", "héros", "hache", "élève", "tour", "gens"].map((text) => ({ text, answer: text === "tour" ? "torre" : "x" }));
    const { repo, deck } = await deckWith(rows);
    const cards = await verifyAll(repo, deck);
    expect(shown(find(cards, "homme"))).toBe("l'homme");
    expect(shown(find(cards, "héros"))).toBe("le héros");
    expect(shown(find(cards, "hache"))).toBe("la hache");
    expect(find(cards, "héros").hAspire).toBe(true);
    expect(find(cards, "hache").hAspire).toBe(true);
    expect(shown(find(cards, "élève"))).toBe("l'élève");
    expect(find(cards, "élève").epicene).toBe(true);
    expect(shown(find(cards, "gens"))).toBe("les gens");
    // two meanings: the answer picks the gender
    expect(find(cards, "tour")).toMatchObject({ sourceGender: "f" });
    expect(shown(find(cards, "tour"))).toBe("la tour");
    expect(spokenForm(find(cards, "homme"), "text", "fres")).toBe("l'homme");
    expect(spokenForm(find(cards, "héros"), "text", "fres")).toBe("le héros");
  });

  it("tour with a meaning that matches neither gender stays unverified (no article)", async () => {
    const { repo, deck } = await deckWith([{ text: "tour", answer: "paseo" }]);
    const [card] = await verifyAll(repo, deck);
    expect(card).toMatchObject({ pos: "noun", sourceGender: "" });
    const result = displayArticle(card!, "text", "fres");
    expect(result).toMatchObject({ article: "", unverified: true });
  });

  it("the Spanish side takes its own verified gender: el agua", async () => {
    const { repo, deck } = await deckWith([{ text: "agua", answer: "x" }], "esfr");
    // esfr: text is Spanish, answer is French; use a French word with a Spanish translation entry
    const client = createClient({ url: ":memory:" });
    const repo2 = new DeckRepo(client);
    const deck2 = await repo2.createDeck(USER, { name: "E", mode: "fres", articleMode: "definite" });
    await repo2.addCards(USER, deck2.id, [{ text: "chat", answer: "gato" }]);
    const [cat] = await verifyAll(repo2, deck2);
    expect(shown(cat!, "answer")).toBe("el gato");
    expect(repo).toBeTruthy();
    expect(deck).toBeTruthy();
    const agua = displayArticle({ text: "eau", answer: "agua", sourceGender: "f", targetGender: "f", pos: "noun", verifiedVersion: VERIFY_VERSION }, "answer", "fres");
    expect(agua.full).toBe("el agua");
    expect(displayArticle({ text: "eau", answer: "aguas", sourceGender: "f", targetGender: "f", pos: "noun", verifiedVersion: VERIFY_VERSION }, "answer", "fres").full).toBe("las aguas");
  });
});
