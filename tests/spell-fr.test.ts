import { describe, expect, it } from "vitest";
import { checkFrench, checkablePieces, suggestFrench, warmSpellDictionary } from "../src/lib/spell-fr";
import { messagesToCheck, parseSpellTexts, SPELL_MAX_CHARS, SPELL_MAX_TEXTS } from "../src/lib/spell-select";

const bad = (text: string) => checkFrench(text).map((i) => i.word);

describe("spell-fr tokenizer", () => {
  it("splits elisions and keeps only the word itself", () => {
    expect(checkablePieces("l'ecole d’ecole qu'ecole jusqu'ecole").map((p) => p.text)).toEqual(["ecole", "ecole", "ecole", "ecole"]);
  });
  it("accepts known hyphenated forms and checks the parts of unknown ones", () => {
    expect(bad("peut-être est-ce dis-moi a-t-il")).toEqual([]);
    expect(bad("peut-etre")).toEqual(["peut-etre"]);
    expect(checkFrench("peut-etre")[0].suggestions[0]).toBe("peut-être");
  });
  it("skips names, URLs, emails, mentions, numbers, caps, emoji and interjections", () => {
    expect(bad("Salut Marie")).toEqual([]);
    expect(bad("Je vois Jean-Pierre et Zoé")).toEqual([]);
    expect(bad("va sur https://exempel.fr/pagee ou www.exempel.fr ou jean@exempel.fr")).toEqual([]);
    expect(bad("@marieb 2024 b2b 3ème 12h30")).toEqual([]);
    expect(bad("USA SMS OK 😀🎉")).toEqual([]);
    expect(bad("mdr lol ptdr hahaha ok bisous")).toEqual([]);
    expect(bad("/reto Zorglub")).toEqual([]);
    expect(bad("bravooo")).toEqual([]);
  });
  it("accepts a sentence-initial capital but flags the same unknown word", () => {
    expect(bad("Ecole fermée. Ecole ouverte")).toEqual(["Ecole", "Ecole"]);
    expect(bad("Bonjour. Maison")).toEqual([]);
    expect(bad("je vois Maisson")).toEqual([]); // capital inside a sentence = name
  });
  it("reports offsets of the word only", () => {
    const [issue] = checkFrench("Bonjour, l'ecole");
    expect(issue.word).toBe("ecole");
    expect("Bonjour, l'ecole".slice(issue.start, issue.end)).toBe("ecole");
  });
});

describe("spell-fr dictionary", () => {
  it("knows inflected forms", () => {
    expect(bad("nous mangeons les belles pommes qui étaient bonnes, aujourd'hui c'est l'été")).toEqual([]);
    expect(bad("Bonjour, je vais à l'école. C'est très bien, qu'est-ce que tu fais ?")).toEqual([]);
  });
  it("flags misspellings with the best suggestion first", () => {
    expect(suggestFrench("maisson")[0]).toBe("maison");
    expect(suggestFrench("bonjoru")[0]).toBe("bonjour");
    expect(suggestFrench("hopital")[0]).toBe("hôpital");
    expect(bad("Bonjour, je vais a l'ecole")).toEqual(["ecole"]);
    expect(bad("C'est tres bien")).toEqual(["tres"]);
    expect(suggestFrench("maisson").length).toBeLessThanOrEqual(3);
  });
  it("offers only the accent / ligature fix when there is one", () => {
    expect(suggestFrench("ecole")).toEqual(["école"]);
    expect(suggestFrench("tres")).toEqual(["très"]);
    expect(suggestFrench("coeur")).toEqual(["cœur"]);
    expect(suggestFrench("fenetre")[0]).toBe("fenêtre");
  });
  it("prefers suggestions that keep the first letter", () => {
    const [first] = suggestFrench("maisson");
    expect(first[0]).toBe("m");
  });
  it("combines a typo with missing accents", () => {
    expect(suggestFrench("fenetrre")[0]).toBe("fenêtre");
  });
  it("finds words two edits away", () => {
    expect(suggestFrench("bonjuuor")).toContain("bonjour");
  });
  it("gives no suggestion for nonsense", () => {
    expect(suggestFrench("xqzvwk")).toEqual([]);
    expect(bad("xqzvwk")).toEqual(["xqzvwk"]);
  });
  it("checks a message in well under 20 ms once warm", () => {
    warmSpellDictionary();
    const text = "Je mange une pomme et jai fait des erreurs dans cete fraze, ecriture bizar tres bien maisson bonjoru";
    checkFrench(text);
    const runs = 20;
    const start = performance.now();
    for (let i = 0; i < runs; i++) checkFrench(text + " ".repeat(i)); // new text each time; suggestions are cached per word
    expect((performance.now() - start) / runs).toBeLessThan(20);
    // Worst case: never-seen misspellings (no suggestion cache hits).
    const fresh = performance.now();
    checkFrench("zonjour mdisonn pomnme ecrtiure fenetrre voitrue");
    expect(performance.now() - fresh).toBeLessThan(500);
  });
});

describe("which messages get checked", () => {
  const msg = (id: string, body: string, extra: object = {}) => ({ id, userId: "u1", body, kind: "text" as const, ...extra });
  it("checks French and unsure messages, not Spanish, English, commands or system posts", () => {
    const list = [
      msg("a", "Bonjour, je vais à l'ecole"),
      msg("b", "hola, ¿cómo estás? muy bien gracias"),
      msg("c", "the cat is on the table and you are here"),
      msg("d", "/reto Semaine 1"),
      msg("e", "xyzzy"),
      msg("f", "Mot du jour", { kind: "word" }),
      msg("g", "Bonjour tout le monde", { userId: "mots" }),
      msg("h", "bonjour", { kind: "challenge" }),
      msg("i", "   "),
    ];
    expect(messagesToCheck(list, new Set()).map((m) => m.id)).toEqual(["a", "e"]);
  });
  it("skips messages already checked and caps the batch", () => {
    const many = Array.from({ length: 70 }, (_, i) => msg(`m${i}`, "Bonjour le monde"));
    expect(messagesToCheck(many, new Set(["m0"])).map((m) => m.id)).toHaveLength(SPELL_MAX_TEXTS);
    expect(messagesToCheck(many, new Set(["m0"]))[0].id).toBe("m1");
    expect(messagesToCheck([msg("long", "a".repeat(SPELL_MAX_CHARS + 1))], new Set())).toEqual([]);
  });
});

describe("POST /api/chat/spell request rules", () => {
  it("accepts up to 50 texts of up to 2000 characters", () => {
    expect(parseSpellTexts({ texts: [] })).toEqual({ ok: true, texts: [] });
    expect(parseSpellTexts({ texts: Array(50).fill("a".repeat(2000)) }).ok).toBe(true);
  });
  it("rejects missing, oversized or non-string input", () => {
    expect(parseSpellTexts({}).ok).toBe(false);
    expect(parseSpellTexts({ texts: "bonjour" }).ok).toBe(false);
    expect(parseSpellTexts({ texts: Array(51).fill("a") }).ok).toBe(false);
    expect(parseSpellTexts({ texts: ["a".repeat(2001)] }).ok).toBe(false);
    expect(parseSpellTexts({ texts: ["ok", 3] }).ok).toBe(false);
  });
});

describe("spell route wiring", () => {
  it("needs a session, is rate limited and makes no external calls", async () => {
    const { readFileSync } = await import("node:fs");
    const route = readFileSync("src/pages/api/chat/spell.ts", "utf8");
    expect(route).toContain("locals.user?.email");
    expect(route).toContain("limitRoute(email");
    expect(route).not.toMatch(/fetch\(/);
  });
});

describe("suggestion budget", () => {
  it("still flags unknown words when the budget is spent, without suggestions", async () => {
    const { checkFrench } = await import("../src/lib/spell-fr");
    const budget = { left: 1 };
    const issues = checkFrench("Je vais a la qzxwvut et au plmokjnb", budget);
    expect(issues.map((i) => i.word)).toEqual(["qzxwvut", "plmokjnb"]);
    expect(budget.left).toBe(0);
    expect(issues[1].suggestions).toEqual([]);
  });

  it("serves cached suggestions without spending budget", async () => {
    const { checkFrench } = await import("../src/lib/spell-fr");
    checkFrench("ecole");
    const budget = { left: 0 };
    expect(checkFrench("ecole", budget)[0].suggestions).toEqual(["école"]);
  });
});
