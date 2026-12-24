import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { genderTag, showsArticle } from "../src/lib/articles";
import { DeckRepo } from "../src/lib/decks";
import { buildEnrichment, enrichDeck, type Enricher } from "../src/lib/enrich";
import { canPlay } from "../src/lib/games";
import { gradeAnswer, hasArticle } from "../src/lib/grading";
import { Kaikki, entryUrl, isSpanishInfinitive, pickPos, posHint } from "../src/lib/kaikki";
import { parseFx } from "../src/lib/motion";

const rec = (...pos: string[]) => pos.map((p) => ({ pos: p }));

describe("pickPos", () => {
  it.each([
    ["parler", rec("noun", "verb"), "verb", "verb"],
    ["le parler", rec("verb", "noun"), "noun", "noun"],
    ["hablar", rec("verb"), "verb", "verb"],
    ["el habla", rec("noun"), "noun", "noun"],
    ["bon", rec("adj", "noun"), "", "adj"],
    ["bueno", rec("adj", "noun"), "", "adj"],
    ["savoir", rec("noun", "verb"), "verb", "verb"],
    ["saber", rec("verb", "noun"), "verb", "verb"],
    ["être", rec("noun", "verb"), "verb", "verb"],
    ["ser", rec("verb", "noun"), "verb", "verb"],
    ["avoir", rec("noun", "verb"), "verb", "verb"],
    ["tener", rec("verb"), "verb", "verb"],
    ["petit", rec("adj", "noun"), "", "adj"],
    ["pequeño", rec("adj"), "", "adj"],
    ["eau", rec("noun"), "noun", "noun"],
    ["agua", rec("noun"), "", "noun"],
    ["femme (hint verb but no verb record)", rec("noun"), "verb", "noun"],
    ["unknown", [], "verb", ""],
  ])("%s", (_word, records, hint, expected) => {
    expect(pickPos(records, hint as "" | "noun" | "verb")).toBe(expected);
  });

  it("hints come from the card: a user gender means noun, a Spanish infinitive means verb", () => {
    expect(posHint("f", "hablar")).toBe("noun");
    expect(posHint("", "hablar")).toBe("verb");
    expect(posHint("", "quedarse")).toBe("verb");
    expect(posHint("", "ser, estar")).toBe("verb");
    expect(posHint("", "agua")).toBe("");
    expect(isSpanishInfinitive("bueno")).toBe(false);
  });
});

describe("gender only from the chosen part of speech", () => {
  const line = (pos: string, tags: string[], extra: Record<string, unknown> = {}) =>
    JSON.stringify({ word: "parler", pos, tags, senses: [{ glosses: ["g"] }], ...extra });
  const kaikkiFor = (...lines: string[]) =>
    new Kaikki(createClient({ url: ":memory:" }), async (url) => (url === entryUrl("fr", "fr", "parler") ? lines.join("\n") : null));

  it("a verb never gets the gender of the noun with the same spelling", async () => {
    const k = kaikkiFor(line("noun", ["masculine"], { forms: [{ form: "parlers", tags: ["plural"] }] }), line("verb", []));
    const verb = await k.details("parler", "fr", "verb");
    expect(verb).toMatchObject({ pos: "verb", gender: "", plural: "" });
    const noun = await k.details("parler", "fr", "noun");
    expect(noun).toMatchObject({ pos: "noun", gender: "m", plural: "parlers" });
    expect((await k.wordInfo("parler", "fr", "verb")).gender).toBe("");
  });

  it("a verb never takes a conjugation as its plural (nous parlons)", async () => {
    const k = kaikkiFor(line("verb", [], { forms: [{ form: "parlons", tags: ["first-person", "plural", "present"] }] }));
    expect(await k.details("parler", "fr", "verb")).toMatchObject({ pos: "verb", plural: "", femForm: "" });
  });

  it("enrichment stores no gender for a verb and gives the Spanish noun its own", async () => {
    const enricher = (pos: string, gender: "" | "m"): Enricher => ({
      kaikki: { details: async () => ({ gender, ipa: "", pos, plural: "", femForm: "", audioUrl: "", lemma: "" }) },
      example: async () => null,
      ai: async () => null,
    });
    const card = { text: "parler", answer: "hablar", sourceGender: "", targetGender: "", pos: "", exampleFr: "x" } as never;
    const verb = await buildEnrichment(card, { mode: "fres" }, enricher("verb", ""));
    expect(verb.sourceGender).toBeUndefined();
    expect(verb.targetGender).toBeUndefined();
    const noun = await buildEnrichment({ ...(card as object), text: "temps", answer: "tiempo" } as never, { mode: "fres" }, enricher("noun", "m"));
    expect(noun).toMatchObject({ pos: "noun", sourceGender: "m", targetGender: "m" });
  });
});

describe("showsArticle", () => {
  it("nouns, and untyped cards where the user set a gender", () => {
    expect(showsArticle({ pos: "noun", gender: "m" })).toBe(true);
    expect(showsArticle({ pos: "", gender: "f" })).toBe(true);
    expect(showsArticle({ pos: "", gender: "" })).toBe(false);
  });
  it.each(["verb", "adj", "adv", "pron", "name", "phrase"])("%s never, even with an old stored gender", (pos) => {
    expect(showsArticle({ pos, gender: "m" })).toBe(false);
  });
});

describe("gender tag", () => {
  it("shows the gender the article hides (l'eau, el agua)", () => {
    expect(genderTag("eau", "fr", "f", "definite")).toBe("f");
    expect(genderTag("école", "fr", "f", "definite")).toBe("f");
    expect(genderTag("agua", "es", "f", "definite")).toBe("f");
    expect(genderTag("agua", "es", "f", "indefinite")).toBe("f");
  });
  it("is empty when the article already tells", () => {
    expect(genderTag("temps", "fr", "m", "definite")).toBe("");
    expect(genderTag("eau", "fr", "f", "indefinite")).toBe("");
    expect(genderTag("tiempo", "es", "m", "definite")).toBe("");
    expect(genderTag("casa", "es", "f", "definite")).toBe("");
    expect(genderTag("eau", "fr", "f", "none")).toBe("");
  });
});

describe("typing with the article setting", () => {
  // The same accepted lists the games build: show/hide accept both forms, practise only the full one.
  const both = ["chat", "le chat"];
  const full = ["le chat"];
  it("show and hide: with or without the article", () => {
    expect(gradeAnswer("chat", both)).toBe("correct");
    expect(gradeAnswer("le chat", both)).toBe("correct");
  });
  it("practise: the bare noun is only almost, the right article is correct, the wrong one is a gender slip", () => {
    expect(gradeAnswer("chat", full, true)).toBe("almost");
    expect(gradeAnswer("le chat", full, true)).toBe("correct");
    expect(gradeAnswer("la chat", full, true)).toBe("gender");
    expect(hasArticle("chat")).toBe(false);
    expect(hasArticle("le chat")).toBe(true);
    expect(gradeAnswer("eau", ["l'eau"], true)).toBe("almost");
    expect(gradeAnswer("l'eau", ["l'eau"], true)).toBe("correct");
  });
  it("a verb never requires an article (its accepted list has none)", () => {
    expect(gradeAnswer("parler", ["parler"], true)).toBe("correct");
  });
});

describe("gender game", () => {
  const base = { id: "c", isNew: false, stability: 0, frenchGender: "m" as const, french: "parler", pos: "verb", exampleFr: "" };
  it("only plays verified nouns", () => {
    expect(canPlay("gender", base)).toBe(false);
    expect(canPlay("gender", { ...base, pos: "adj" })).toBe(false);
    expect(canPlay("gender", { ...base, french: "chat", pos: "noun" })).toBe(true);
    // no part of speech from the dictionary: a gender alone is not enough
    expect(canPlay("gender", { ...base, french: "chat", pos: "" })).toBe(false);
    // not checked against the dictionary yet
    expect(canPlay("gender", { ...base, french: "chat", pos: "noun", af: 0 })).toBe(false);
    // épicène and plural-only nouns have no single gender to ask for
    expect(canPlay("gender", { ...base, french: "élève", pos: "noun", af: 8 | 4 })).toBe(false);
  });
});

describe("fx settings", () => {
  it("articles are asked for by default, whatever junk is stored", () => {
    expect(parseFx(null).articles).toBe("practice");
    expect(parseFx('{"articles":"practice"}').articles).toBe("practice");
    expect(parseFx('{"articles":"hide"}').articles).toBe("hide");
    expect(parseFx('{"articles":"x"}').articles).toBe("practice");
  });
});
