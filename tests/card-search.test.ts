import { describe, expect, it } from "vitest";
import { matchesCard, normalizeForSearch, type SearchableCard, searchCards } from "../src/lib/card-search";

const card = (patch: Partial<SearchableCard> = {}): SearchableCard => ({
  text: "le chat",
  answer: "el gato",
  plural: "chats",
  femForm: "chate",
  note: "",
  ...patch,
});

describe("normalizeForSearch", () => {
  it("lowercases, strips accents and collapses spaces", () => {
    expect(normalizeForSearch("  ÉCOLE  ")).toBe("ecole");
    expect(normalizeForSearch("Très   bien")).toBe("tres bien");
    expect(normalizeForSearch("Niño")).toBe("nino");
  });

  it("strips leading articles, including elided l'", () => {
    expect(normalizeForSearch("le chat")).toBe("chat");
    expect(normalizeForSearch("La maison")).toBe("maison");
    expect(normalizeForSearch("l’école")).toBe("ecole");
    expect(normalizeForSearch("les amis")).toBe("amis");
    expect(normalizeForSearch("un chien")).toBe("chien");
    expect(normalizeForSearch("une fleur")).toBe("fleur");
    expect(normalizeForSearch("el gato")).toBe("gato");
    expect(normalizeForSearch("los libros")).toBe("libros");
    expect(normalizeForSearch("las casas")).toBe("casas");
    expect(normalizeForSearch("unos días")).toBe("dias");
    expect(normalizeForSearch("unas flores")).toBe("flores");
  });

  it("does not strip a word that merely starts with an article", () => {
    expect(normalizeForSearch("lesion")).toBe("lesion");
    expect(normalizeForSearch("unique")).toBe("unique");
  });
});

describe("matchesCard", () => {
  it("finds an accented word typed without accents", () => {
    expect(matchesCard(card({ text: "l'école", answer: "la escuela" }), "ecole")).toBe(true);
    expect(matchesCard(card({ text: "l'école", answer: "la escuela" }), "ECOLE")).toBe(true);
  });

  it("finds a word typed without its article", () => {
    expect(matchesCard(card({ text: "le chat", answer: "el gato" }), "chat")).toBe(true);
  });

  it("matches the answer side too", () => {
    expect(matchesCard(card({ text: "le chat", answer: "el gato" }), "gato")).toBe(true);
    expect(matchesCard(card({ text: "le chat", answer: "la casa" }), "casa")).toBe(true);
  });

  it("matches plural, feminine form and note", () => {
    expect(matchesCard(card({ plural: "cheveux" }), "cheveux")).toBe(true);
    expect(matchesCard(card({ femForm: "actrice" }), "actrice")).toBe(true);
    expect(matchesCard(card({ note: "falso amigo" }), "falso amigo")).toBe(true);
  });

  it("does not match unrelated queries", () => {
    expect(matchesCard(card(), "perro")).toBe(false);
  });

  it("matches everything for an empty query", () => {
    expect(matchesCard(card(), "")).toBe(true);
    expect(matchesCard(card(), "   ")).toBe(true);
  });
});

describe("searchCards", () => {
  const deck: SearchableCard[] = [
    { text: "comprendre", answer: "entender" },
    { text: "tout de suite", answer: "enseguida" },
    { text: "souvent", answer: "a menudo", note: "En presente." },
    { text: "encore", answer: "todavía" },
    { text: "dans", answer: "dentro de, en" },
    { text: "en", answer: "en, por lo tocante a" },
    { text: "parler en public", answer: "dar un discurso" },
  ];
  const found = (query: string, match?: "contains" | "starts") => searchCards(deck, query, match).map((c) => c.text);

  it("puts the very word first, then what begins with it, then the rest", () => {
    expect(found("en")).toEqual(["dans", "en", "comprendre", "tout de suite", "encore", "souvent", "parler en public"]);
  });

  it("keeps only the words that begin with it when asked to", () => {
    expect(found("en", "starts")).toEqual(["dans", "en", "comprendre", "tout de suite", "encore"]);
    expect(found("prendre", "starts")).toEqual([]);
    expect(found("prendre")).toEqual(["comprendre"]);
  });

  it("does not take a note for a word", () => {
    expect(searchCards([{ text: "souvent", answer: "a menudo", note: "encima" }], "en", "starts")).toEqual([]);
    expect(searchCards([{ text: "banc", answer: "banco (enseres)" }], "en", "starts")).toEqual([]);
  });

  it("begins after the article, the reflexive pronoun and the English to", () => {
    const starts = (card: SearchableCard, query: string) => searchCards([card], query, "starts").length === 1;
    expect(starts({ text: "l’école", answer: "la escuela" }, "eco")).toBe(true);
    expect(starts({ text: "l’école", answer: "la escuela" }, "esc")).toBe(true);
    expect(starts({ text: "se laver", answer: "lavarse" }, "lav")).toBe(true);
    expect(starts({ text: "s’en aller", answer: "irse" }, "en")).toBe(true);
    expect(starts({ text: "laver", answer: "to wash" }, "wash")).toBe(true);
    // The article or the pronoun can be typed too.
    expect(starts({ text: "se laver", answer: "lavarse" }, "se la")).toBe(true);
    expect(starts({ text: "le chat", answer: "el gato" }, "le ch")).toBe(true);
  });

  it("finds plural and feminine forms by their beginning", () => {
    expect(searchCards([card({ text: "œil", answer: "ojo", plural: "yeux" })], "yeu", "starts")).toHaveLength(1);
    expect(searchCards([card({ text: "acteur", answer: "actor", femForm: "actrice" })], "actri", "starts")).toHaveLength(1);
  });

  it("gives every card back, in its order, when nothing is asked", () => {
    expect(found("  ", "starts")).toEqual(deck.map((c) => c.text));
  });

  it("sees a card that was edited", () => {
    const before = { text: "livre", answer: "libra" };
    expect(searchCards([before], "libro")).toEqual([]);
    expect(searchCards([{ ...before, answer: "libro" }], "libro")).toHaveLength(1);
  });
});
