import { describe, expect, it } from "vitest";
import { matchesCard, normalizeForSearch, type SearchableCard } from "../src/lib/card-search";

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
