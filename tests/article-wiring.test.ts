import { describe, expect, it } from "vitest";
import { acceptedFor, gradeTyped } from "../src/lib/answer-check";
import { VERIFY_VERSION, spokenForm, type ArticleCard } from "../src/lib/articles";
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
