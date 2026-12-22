import { createClient } from "@libsql/client";
import { Kaikki, entryUrl } from "../src/lib/kaikki";
import { articleNotAllowed } from "../src/lib/grading";
import { describe, expect, it } from "vitest";
import { acceptedFor, gradeTyped } from "../src/lib/answer-check";
import { VERIFY_VERSION, sideArticle, spokenForm, type ArticleCard } from "../src/lib/articles";
import type { Card, Deck } from "../src/lib/decks";
import { voiceSource } from "../src/lib/voice-source";

const deck = { id: "d", mode: "esfr", articleMode: "definite" } as Deck;
/** Spanish → French card whose French answer is `word`. */
const card = (word: string, extra: Partial<Card> = {}): Card =>
  ({
    id: "c", deckId: "d", text: "x", answer: word, sourceGender: "", targetGender: "m", pos: "noun",
    verifiedVersion: VERIFY_VERSION, hAspire: false, pluralOnly: false, epicene: false, ...extra,
  }) as Card;

describe("grading accepts exactly the article the card displays", () => {
  it("le héros is right, l'héros is not", () => {
    const hero = card("héros", { hAspire: true });
    expect(gradeTyped(hero, deck, "write", "le héros")).toBe("correct");
    expect(gradeTyped(hero, deck, "write", "héros")).toBe("correct");
    expect(gradeTyped(hero, deck, "write", "l'héros")).not.toBe("correct");
  });
  it("l'homme is right, le homme is not", () => {
    const homme = card("homme");
    expect(gradeTyped(homme, deck, "write", "l'homme")).toBe("correct");
    expect(gradeTyped(homme, deck, "write", "le homme")).not.toBe("correct");
  });
  it("no article is accepted for a non-noun, an unverified noun, or a card not verified yet", () => {
    // (the accepted lists hold no article form; grading itself stays lenient about a stray typed article)
    expect(acceptedFor(card("dans", { pos: "prep" }), deck, "write")!.accepted).toEqual(["dans"]);
    expect(acceptedFor(card("tour", { targetGender: "" }), deck, "write")!.accepted).toEqual(["tour"]);
    expect(acceptedFor(card("chat", { verifiedVersion: 0 }), deck, "write")!.accepted).toEqual(["chat"]);
    expect(acceptedFor(card("chat"), deck, "write")!.accepted).toEqual(["chat", "le chat"]);
  });
  it("les gens and either gender of an épicène noun", () => {
    expect(gradeTyped(card("gens", { pluralOnly: true }), deck, "write", "les gens")).toBe("correct");
    const ministre = card("ministre", { epicene: true });
    expect(gradeTyped(ministre, deck, "write", "le ministre")).toBe("correct");
    expect(gradeTyped(ministre, deck, "write", "la ministre")).toBe("correct");
  });
});

describe("the voice says the displayed form", () => {
  const available = { azure: true };
  const fr = (word: string, extra: Partial<ArticleCard> = {}): ArticleCard => ({
    text: "x", answer: word, sourceGender: "", targetGender: "m", pos: "noun", verifiedVersion: VERIFY_VERSION, ...extra,
  });
  const recording = "https://upload.wikimedia.org/x.mp3";
  it("a bare word goes to its recording, article + noun to the neural voice", () => {
    const bare = spokenForm(fr("dans", { pos: "prep" }), "answer", "esfr");
    expect(bare).toBe("dans");
    expect(voiceSource({ text: bare, lang: "fr", src: recording }, available)).toBe("recording");
    const full = spokenForm(fr("homme"), "answer", "esfr");
    expect(full).toBe("l'homme");
    expect(voiceSource({ text: full, lang: "fr", src: recording }, available)).toBe("azure");
    const hero = spokenForm(fr("héros", { hAspire: true }), "answer", "esfr");
    expect(hero).toBe("le héros");
    expect(voiceSource({ text: hero, lang: "fr", src: recording }, available)).toBe("azure");
  });
});

describe("a typed article on a word that takes none", () => {
  it("'le dans' for dans is almost, the bare word is correct", () => {
    const dans = card("dans", { pos: "prep", targetGender: "" });
    expect(gradeTyped(dans, deck, "write", "dans")).toBe("correct");
    expect(gradeTyped(dans, deck, "write", "le dans")).toBe("almost");
    expect(gradeTyped(dans, deck, "write", "le chat")).toBe("wrong");
    expect(articleNotAllowed("le dans", ["dans"], "fr")).toBe(true);
    expect(articleNotAllowed("dans", ["dans"], "fr")).toBe(false);
  });
  it("nouns are unaffected", () => {
    expect(gradeTyped(card("chat"), deck, "write", "le chat")).toBe("correct");
  });
});

describe("lookup previews show an article only with a verified noun", () => {
  const entry = (pos: string, tags: string[], extra: Record<string, unknown> = {}) =>
    JSON.stringify({ word: "w", pos, tags, senses: [{ glosses: ["g"] }], ...extra });
  const preview = async (word: string, ...lines: string[]) => {
    const k = new Kaikki(createClient({ url: ":memory:" }), async (url) => (url === entryUrl("fr", "fr", word) ? lines.join("\n") : null));
    const info = await k.wordInfo(word, "fr");
    return sideArticle({ word, lang: "fr", gender: info.gender, pos: info.af ? "noun" : "", af: info.af ?? 0 }).full;
  };
  it("elision, h aspiré, plural-only; none for non-nouns and ambiguous genders", async () => {
    expect(await preview("homme", entry("noun", ["masculine"]))).toBe("l'homme");
    expect(await preview("héros", entry("noun", ["masculine"], { head_templates: [{ expansion: "(h aspiré)" }] }))).toBe("le héros");
    expect(await preview("gens", entry("noun", ["masculine", "plural-only"]))).toBe("les gens");
    expect(await preview("dans", entry("prep", []))).toBe("dans");
    expect(await preview("tour", entry("noun", ["masculine"]), entry("noun", ["feminine"]))).toBe("tour");
  });
});
