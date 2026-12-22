import { describe, expect, it } from "vitest";
import { displayArticle, spokenForm, stripLeadingArticle, VERIFY_VERSION, type ArticleCard } from "../src/lib/articles";

/** A verified French → Spanish card: text is French. */
const fr = (text: string, extra: Partial<ArticleCard> = {}): ArticleCard => ({
  text,
  answer: "x",
  sourceGender: "",
  targetGender: "",
  pos: "noun",
  verifiedVersion: VERIFY_VERSION,
  ...extra,
});
const show = (card: ArticleCard) => displayArticle(card, "text", "fres").full;

describe("displayArticle (French side)", () => {
  it("non-nouns get no article, even with a stale gender (dans)", () => {
    expect(show(fr("dans", { pos: "prep", sourceGender: "m" }))).toBe("dans");
    expect(show(fr("avec", { pos: "prep" }))).toBe("avec");
  });
  it("elides before vowels and mute h, not before h aspiré", () => {
    expect(show(fr("homme", { sourceGender: "m" }))).toBe("l'homme");
    expect(show(fr("hôtel", { sourceGender: "m" }))).toBe("l'hôtel");
    expect(show(fr("héros", { sourceGender: "m" }))).toBe("le héros");
    expect(show(fr("hache", { sourceGender: "f" }))).toBe("la hache");
    expect(show(fr("haricot", { sourceGender: "m" }))).toBe("le haricot");
    expect(show(fr("maison", { sourceGender: "f" }))).toBe("la maison");
  });
  it("uses the dictionary's h aspiré flag for words not in the built-in list", () => {
    expect(show(fr("hurluberlu", { sourceGender: "m", hAspire: true }))).toBe("le hurluberlu");
  });
  it("shows both forms for épicène nouns", () => {
    expect(show(fr("ministre", { sourceGender: "m", epicene: true }))).toBe("le/la ministre");
    expect(show(fr("élève", { sourceGender: "m", epicene: true }))).toBe("l'élève");
    expect(displayArticle(fr("élève", { sourceGender: "m", epicene: true }), "text", "fres", "indefinite").full).toBe("un/une élève");
  });
  it("plural-only nouns take les", () => {
    expect(show(fr("gens", { sourceGender: "m", pluralOnly: true }))).toBe("les gens");
    expect(show(fr("vacances", { sourceGender: "f", pluralOnly: true }))).toBe("les vacances");
  });
  it("uncertain gender: no article and flagged unverified", () => {
    const result = displayArticle(fr("tour"), "text", "fres");
    expect(result).toMatchObject({ article: "", full: "tour", unverified: true });
  });
  it("a card not verified yet shows no article and no marker", () => {
    const result = displayArticle(fr("maison", { sourceGender: "f", verifiedVersion: 0 }), "text", "fres");
    expect(result).toMatchObject({ article: "", pending: true, unverified: false });
  });
  it("phrases never get an article", () => {
    expect(show(fr("je ne sais pas", { pos: "phrase", sourceGender: "m" }))).toBe("je ne sais pas");
  });
  it("tour has the gender of the chosen meaning", () => {
    expect(show(fr("tour", { sourceGender: "f" }))).toBe("la tour");
    expect(show(fr("tour", { sourceGender: "m" }))).toBe("le tour");
  });
  it("respects the 'no articles' mode", () => {
    expect(displayArticle(fr("maison", { sourceGender: "f" }), "text", "fres", "none").article).toBe("");
  });
});

describe("displayArticle (Spanish and English sides)", () => {
  const es = (answer: string, targetGender: "m" | "f", extra: Partial<ArticleCard> = {}) =>
    displayArticle(fr("eau", { answer, targetGender, sourceGender: "f", ...extra }), "answer", "fres").full;
  it("el agua, el hacha, la casa", () => {
    expect(es("agua", "f")).toBe("el agua");
    expect(es("hacha", "f")).toBe("el hacha");
    expect(es("casa", "f")).toBe("la casa");
    expect(es("gato", "m")).toBe("el gato");
  });
  it("English: the only for verified nouns, none for others", () => {
    const en = (extra: Partial<ArticleCard>) => displayArticle(fr("chat", { answer: "cat", ...extra }), "answer", "fren").full;
    expect(en({})).toBe("the cat");
    expect(en({ pos: "verb" })).toBe("cat");
  });
});

describe("spokenForm", () => {
  it("says article + noun, bare word otherwise", () => {
    expect(spokenForm(fr("homme", { sourceGender: "m" }), "text", "fres")).toBe("l'homme");
    expect(spokenForm(fr("héros", { sourceGender: "m" }), "text", "fres")).toBe("le héros");
    expect(spokenForm(fr("maison", { sourceGender: "f" }), "text", "fres")).toBe("la maison");
    expect(spokenForm(fr("dans", { pos: "prep" }), "text", "fres")).toBe("dans");
    expect(spokenForm(fr("ministre", { sourceGender: "f", epicene: true }), "text", "fres")).toBe("le ministre");
    expect(spokenForm(fr("eau", { answer: "agua", targetGender: "f" }), "answer", "fres")).toBe("el agua");
  });
});

describe("stripLeadingArticle", () => {
  it("strips the article and keeps the gender as a hint", () => {
    expect(stripLeadingArticle("le chat", "fr")).toMatchObject({ word: "chat", gender: "m" });
    expect(stripLeadingArticle("la maison", "fr")).toMatchObject({ word: "maison", gender: "f" });
    expect(stripLeadingArticle("l'homme", "fr")).toMatchObject({ word: "homme", gender: "" });
    expect(stripLeadingArticle("les gens", "fr")).toMatchObject({ word: "gens", plural: true });
    expect(stripLeadingArticle("el agua", "es")).toMatchObject({ word: "agua", gender: "m" });
    expect(stripLeadingArticle("the cat", "en")).toMatchObject({ word: "cat" });
    expect(stripLeadingArticle("la", "fr")).toMatchObject({ word: "la", stripped: false });
  });
});
