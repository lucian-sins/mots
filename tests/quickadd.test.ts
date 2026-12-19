import { describe, expect, it } from "vitest";
import { isList, parseEntries, stripArticle } from "../src/lib/quickadd";

describe("quick add parsing", () => {
  it("reads a single word and its article", () => {
    expect(parseEntries("la maison", "fr")).toEqual([
      { word: "maison", gender: "f", translation: "", translationGender: "" },
    ]);
    expect(stripArticle("l'arbre", "fr")).toEqual({ word: "arbre", gender: "" });
    expect(stripArticle("la", "fr")).toEqual({ word: "la", gender: "" });
  });

  it("splits pasted lists, bullets and numbers, and drops duplicates", () => {
    const out = parseEntries("1. le chat\n- chien\n\n• Chat\n2) une pomme", "fr");
    expect(out.map((e) => [e.word, e.gender])).toEqual([
      ["chat", "m"],
      ["chien", ""],
      ["pomme", "f"],
    ]);
  });

  it("splits a comma or semicolon list on one line", () => {
    expect(parseEntries("chat, chien; maison", "fr").map((e) => e.word)).toEqual(["chat", "chien", "maison"]);
    expect(isList("chat, chien")).toBe(true);
    expect(isList("arc-en-ciel")).toBe(false);
  });

  it("reads pairs with several separators", () => {
    const out = parseEntries("le chat = el gato\nla maison\tla casa\npomme - manzana\nlivre: libro", "fr");
    expect(out).toEqual([
      { word: "chat", gender: "m", translation: "gato", translationGender: "m" },
      { word: "maison", gender: "f", translation: "casa", translationGender: "f" },
      { word: "pomme", gender: "", translation: "manzana", translationGender: "" },
      { word: "livre", gender: "", translation: "libro", translationGender: "" },
    ]);
  });

  it("keeps hyphenated words whole and reads gender marks", () => {
    expect(parseEntries("arc-en-ciel", "fr")[0]?.word).toBe("arc-en-ciel");
    expect(parseEntries("voiture (f)", "fr")[0]).toMatchObject({ word: "voiture", gender: "f" });
  });

  it("uses Spanish articles when typing in Spanish", () => {
    expect(parseEntries("las manzanas = les pommes", "es")[0]).toMatchObject({
      word: "manzanas",
      gender: "f",
      translation: "pommes",
    });
  });
});
