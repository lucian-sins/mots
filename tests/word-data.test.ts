import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import commonEnglish from "../src/data/common-words-en";
import examplesEn from "../src/data/examples-en";
import examplesEnglish from "../src/data/examples-english";
import examplesEs from "../src/data/examples-es";
import { firstTranslation } from "../src/data/first-translations";
import { nameMeant } from "../src/data/names";
import { stripLeadingArticle } from "../src/lib/articles";
import { ANSWER, isAboutAWord } from "../src/lib/kaikki";
import type { Lang } from "../src/lib/lang";
import { containsWord, normalizeForMatch } from "../src/lib/tatoeba";
import { wordRank } from "../src/lib/word-rank";

/** The lines of the lists as they are written, to find what a person edited wrongly. */
const source = (file: string) => readFileSync(new URL(`../src/data/${file}`, import.meta.url), "utf8");
const wrong = (lines: string[], isRight: (line: string) => boolean) => lines.filter((line) => !isRight(line));

describe("the example sentences", () => {
  for (const [name, text] of [["Spanish", examplesEs], ["English", examplesEn]] as const) {
    it(`have the French word in the sentence and one line each (${name})`, () => {
      const lines = text.trim().split("\n");
      expect(lines.length).toBeGreaterThan(3_000);
      // Without a number: written for Mots.
      expect(wrong(lines, (line) => /^[^|=]+=[^|=]+\|\d*\|[^|]+[.!?]\|[^|]+[.!?]$/u.test(line))).toEqual([]);
      const keys = lines.map((line) => line.split("|")[0]!);
      expect(keys.filter((key, index) => keys.indexOf(key) !== index)).toEqual([]);
      expect(wrong(keys, (key) => key === normalizeForMatch(key))).toEqual([]);
      // French has a space before ? and !, which must not break the line.
      expect(wrong(lines, (line) => !/[^\u00a0?!][?!]/.test(line.split("|")[2]!) && !/[’‘]| {2}/.test(line))).toEqual([]);
      const says = (sentence: string, word: string) => containsWord(sentence, word) || ` ${normalizeForMatch(sentence)} `.replace(/[^\p{L}'-]+/gu, " ").includes(` ${word.replace(/[^\p{L}'-]+/gu, " ")} `) || normalizeForMatch(sentence).includes(`'${word}`);
      // The word itself, or a form of it: les huîtres, elle se maquille.
      const saysAForm = (sentence: string, word: string) => {
        const words = normalizeForMatch(sentence).split(/[^\p{L}]+/u);
        const parts = word.replace(/^s(?:e |')/, "").split(/[^\p{L}]+/u).filter((part) => part.length > 2);
        return parts.length > 0 && parts.every((part) => words.some((one) => one.startsWith(part.slice(0, Math.max(3, Math.ceil(part.length * 0.6))))));
      };
      const forms = lines.filter((line) => !says(line.split("|")[2]!, line.split("=")[0]!));
      expect(forms.length).toBeLessThan(120);
      expect(wrong(forms, (line) => saysAForm(line.split("|")[2]!, line.split("=")[0]!))).toEqual([]);
    });
  }

  it("for English have the word itself in the sentence, and only ask for words and meanings of our list", () => {
    const lines = examplesEnglish.trim().split("\n");
    expect(lines.length).toBeGreaterThan(7_000);
    // Without a number: written for Mots.
    expect(wrong(lines, (line) => /^[^|=]+=[^|=]+\|\d*\|\p{Lu}[^|]*[.!?]\|[\p{Lu}¿¡][^|]*[.!?]$/u.test(line))).toEqual([]);
    const keys = lines.map((line) => line.split("|")[0]!);
    expect(keys).toEqual([...new Set(keys)].sort((a, b) => (a < b ? -1 : 1)));
    expect(wrong(lines, (line) => !/[’‘«»"“”]| {2}/.test(line))).toEqual([]);
    const words = (text: string) => ` ${normalizeForMatch(text).split(/[^\p{L}'-]+/u).filter(Boolean).join(" ")} `;
    expect(wrong(lines, (line) => words(line.split("|")[2]!).includes(words(line.split("=")[0]!)))).toEqual([]);
    const listed = new Set(commonEnglish.trim().split("\n").flatMap((line) => {
      const [word, , , , es] = line.split("|") as [string, string, string, string, string];
      return es.split(",").map((meaning) => normalizeForMatch(`${word.replace(/\*$/, "")}=${meaning.replace(/ (?:m|f|mf|mp|fp)$/, "")}`));
    }));
    expect(wrong(keys, (key) => listed.has(key))).toEqual([]);
    // Nearly every meaning has one.
    expect(listed.size - keys.length).toBeLessThan(30);
  });
});

describe("the translations checked by hand", () => {
  const lists = [...source("first-translations.ts").matchAll(/"(\w\w):(\w\w)": `([^`]+)`/g)].map(([, from, to, text]) => ({ from: from as Lang, to: to as Lang, pairs: text!.split(",").map((pair) => pair.trim().split("=")) }));

  it("are there for every direction", () => {
    expect(lists.map(({ from, to }) => `${from}:${to}`).sort()).toEqual(["en:es", "en:fr", "en:pt", "es:en", "es:fr", "es:pt", "fr:en", "fr:es"]);
    // English and Portuguese have their own lists, so few of their words need one here.
    for (const { from, to, pairs } of lists) expect(pairs.length, `${from}:${to}`).toBeGreaterThan([from, to].includes("fr") ? 300 : 10);
  });

  it("are pairs of words as a card stores them, each word once", () => {
    for (const { from, to, pairs } of lists) {
      expect(pairs.filter((pair) => pair.length !== 2 || !pair[0])).toEqual([]);
      expect(pairs.filter(([, said]) => said !== "" && (!ANSWER.test(said!) || isAboutAWord(said!) || said!.includes("'")))).toEqual([]);
      expect(pairs.filter(([word, said]) => said && !/\s/.test(word!) && stripLeadingArticle(said, to).stripped && word !== "aux").map((pair) => pair.join("="))).toEqual([]);
      const words = pairs.map(([word]) => word!);
      expect(words.filter((word, index) => words.indexOf(word) !== index)).toEqual([]);
      expect(firstTranslation(words[0]!, from, to)).toBe(pairs[0]![1]);
    }
  });
});

describe("the nouns", () => {
  it("are pairs of words with a gender, m, f or both, or none, and p for a plural", () => {
    const text = source("nouns.ts");
    const pairs = [...text.slice(text.indexOf("MEANT")).matchAll(/`([^`]+)`/g)].flatMap(([, list]) => list!.split(/[\s,]+/).filter((pair) => pair.includes("=") && !pair.includes("${")));
    expect(pairs.length).toBeGreaterThan(100);
    expect(wrong(pairs, (pair) => /^[\p{L}_'’-]+(?::(?:(?:m|f|mf)p?|p))?=[\p{L}_'’-]+(?::(?:(?:m|f|mf)p?|p))?$/u.test(pair))).toEqual([]);
  });

  it("with a gender of their own have one", () => {
    const text = source("nouns.ts");
    const lists = [...text.slice(text.indexOf("const ONE_GENDER"), text.indexOf("const ODD_FORMS")).matchAll(/words\(\s*[`"]([^`"]+)[`"]/g)].map(([, list]) => list!.trim().split(/\s+/));
    expect(lists.length).toBe(3);
    const nouns = lists.slice(0, 2).flat();
    expect(nouns.length).toBeGreaterThan(40);
    expect(nouns.filter((noun, index) => nouns.indexOf(noun) !== index)).toEqual([]);
  });
});

it("the names are spelled with their capital and accents, each once", () => {
  const lists = [...source("names.ts").matchAll(/(fr|es|en): `([^`]+)`/g)].map(([, lang, text]) => ({ lang: lang as Lang, names: text!.trim().split(/\s+/) }));
  expect(lists.map(({ lang }) => lang)).toEqual(["fr", "es", "en", "fr", "es", "en"]);
  for (const { lang, names } of lists) {
    expect(wrong(names, (name) => /^\p{Lu}[\p{L}]*(?:=\p{Lu}[\p{L}_]*)?$/u.test(name))).toEqual([]);
    expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
    for (const name of names) expect(nameMeant(name.split("=")[0]!, lang)).toBe((name.split("=")[1] ?? name).replace("_", " "));
  }
  expect([nameMeant("suede", "fr"), nameMeant("habana", "es"), nameMeant("turkey", "en"), nameMeant("Turkey", "en"), nameMeant("chat", "fr")]).toEqual(["Suède", "La Habana", "", "Turkey", ""]);
});

it("the frequency lists are complete", () => {
  for (const [word, lang] of [["le", "fr"], ["de", "es"], ["the", "en"]] as const) expect(wordRank(word, lang)).toBeGreaterThan(0);
  for (const [word, lang] of [["maison", "fr"], ["casa", "es"], ["house", "en"]] as const) expect(wordRank(word, lang)).toBeLessThan(500);
});
