import { VERIFY_VERSION } from "../src/lib/articles";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { conjugate, isConjugable, withPronoun } from "../src/lib/conjugate";
import { DeckRepo } from "../src/lib/decks";
import { buildEnrichment, enrichDeck } from "../src/lib/enrich";
import { chatLanguage, contentWords, guessLanguage, tokenize } from "../src/lib/french";
import { chatDeckMode } from "../src/components/GroupChat";
import { genderHint } from "../src/lib/gender-hints";
import { gradeAnswer, levenshtein } from "../src/lib/grading";
import { candidatesIn, containsWord } from "../src/lib/tatoeba";

describe("french text", () => {
  it("tokenizes and strips elided articles", () => {
    const words = tokenize("L'école est à côté de l’hôtel!").filter((t) => t.isWord).map((t) => t.word);
    expect(words).toEqual(["école", "est", "à", "côté", "de", "hôtel"]);
    expect(tokenize("Bonjour, ça va?").map((t) => t.text).join("")).toBe("Bonjour, ça va?");
  });

  it("guesses French vs Spanish", () => {
    expect(guessLanguage("Je ne sais pas où est la gare")).toBe("fr");
    expect(guessLanguage("¿Dónde está la estación?")).toBe("es");
    expect(guessLanguage("Hola, ¿qué tal estás?")).toBe("es");
    expect(guessLanguage("C'est très joli")).toBe("fr");
  });

  it("counts greetings and courtesies as language evidence", () => {
    expect(guessLanguage("Bonjour")).toBe("fr");
    expect(guessLanguage("Hola")).toBe("es");
    expect(guessLanguage("Hello")).toBe("en");
    expect(guessLanguage("Merci")).toBe("fr");
    expect(guessLanguage("Gracias")).toBe("es");
    expect(guessLanguage("Thanks")).toBe("en");
    expect(guessLanguage("s'il vous plaît")).toBe("fr");
    expect(guessLanguage("Buenos días")).toBe("es");
    expect(guessLanguage("Bye")).toBe("en");
  });

  it("treats unsure chat messages as French", () => {
    expect(chatLanguage("Bonjour")).toBe("fr");
    expect(chatLanguage("Hola")).toBe("es");
    expect(chatLanguage("Hello")).toBe("en");
    expect(chatLanguage("chat")).toBe("fr");
  });

  it("prefers a French-first direction for a chat deck", () => {
    expect(chatDeckMode("es", undefined)).toBe("fres");
    expect(chatDeckMode("en", undefined)).toBe("fren");
    expect(chatDeckMode("es", "enfr")).toBe("fren");
    expect(chatDeckMode("en", "esfr")).toBe("fres");
    expect(chatDeckMode("es", "fren")).toBe("fren");
    expect(chatDeckMode("en", "fres")).toBe("fres");
  });

  it("extracts content words", () => {
    expect(contentWords("Le chat dort sur le canapé avec le chat")).toEqual(["chat", "dort", "canapé"]);
  });
});

describe("gender hints", () => {
  it("knows common endings and exceptions", () => {
    expect(genderHint("nation")).toMatchObject({ gender: "f", isException: false });
    expect(genderHint("fromage")).toMatchObject({ gender: "m", isException: false });
    expect(genderHint("plage")).toMatchObject({ gender: "m", isException: true });
    expect(genderHint("été")).toMatchObject({ gender: "f", isException: true });
    expect(genderHint("chat")).toBeNull();
  });
});

describe("conjugation", () => {
  it("conjugates regular and irregular verbs", () => {
    expect(conjugate("parler", "present", 3)).toBe("parlons");
    expect(conjugate("finir", "present", 5)).toBe("finissent");
    expect(conjugate("vendre", "present", 2)).toBe("vend");
    expect(conjugate("être", "present", 4)).toBe("êtes");
    expect(conjugate("manger", "present", 3)).toBe("mangeons");
    expect(conjugate("parler", "passe", 0)).toBe("ai parlé");
    expect(conjugate("aller", "passe", 2)).toBe("est allé");
    expect(conjugate("aller", "passe", 3)).toBe("sommes allés");
    expect(withPronoun(0, "ai parlé")).toBe("j'ai parlé");
    expect(withPronoun(1, "parles")).toBe("tu parles");
    expect(isConjugable("parler")).toBe(true);
    expect(isConjugable("chat")).toBe(false);
  });

  it("conjugates naître, mourir and every être/irregular verb correctly", () => {
    expect(conjugate("naître", "present", 0)).toBe("nais");
    expect(conjugate("naître", "present", 2)).toBe("naît");
    expect(conjugate("naître", "present", 3)).toBe("naissons");
    expect(conjugate("naître", "passe", 0)).toBe("suis né");
    expect(conjugate("naître", "passe", 3)).toBe("sommes nés");
    expect(conjugate("mourir", "present", 0)).toBe("meurs");
    expect(conjugate("mourir", "present", 2)).toBe("meurt");
    expect(conjugate("mourir", "present", 3)).toBe("mourons");
    expect(conjugate("mourir", "present", 5)).toBe("meurent");
    expect(conjugate("mourir", "passe", 0)).toBe("suis mort");
    expect(conjugate("descendre", "passe", 0)).toBe("suis descendu");
    expect(conjugate("devenir", "present", 3)).toBe("devenons");
    expect(conjugate("devenir", "passe", 3)).toBe("sommes devenus");
    expect(conjugate("revenir", "present", 5)).toBe("reviennent");
    expect(conjugate("revenir", "passe", 5)).toBe("sont revenus");

    const êtreVerbs = [
      "aller", "venir", "partir", "sortir", "arriver", "entrer", "rentrer", "rester", "tomber",
      "naître", "mourir", "monter", "descendre", "passer", "retourner", "devenir", "revenir",
    ];
    const irregulars = [
      "être", "avoir", "aller", "faire", "pouvoir", "vouloir", "venir", "prendre", "dire", "voir",
      "savoir", "devoir", "mettre", "partir", "sortir", "dormir", "lire", "écrire", "boire",
      "connaître", "manger", "commencer",
    ];
    for (const verb of new Set([...êtreVerbs, ...irregulars])) {
      expect(isConjugable(verb)).toBe(true);
      expect(conjugate(verb, "present", 0)).toBeTruthy();
      expect(conjugate(verb, "present", 5)).toBeTruthy();
      expect(conjugate(verb, "passe", 3)).toBeTruthy();
    }
    expect(conjugate("manger", "passe", 0)).toBe("ai mangé");
    expect(conjugate("commencer", "passe", 0)).toBe("ai commencé");
  });
});

describe("answer grading", () => {
  it("accepts exact answers with or without the article", () => {
    expect(gradeAnswer("chat", ["chat"])).toBe("correct");
    expect(gradeAnswer("le chat", ["chat"])).toBe("correct");
    expect(gradeAnswer("Le Chat!", ["le chat"])).toBe("correct");
    expect(gradeAnswer("gato", ["gato / felino"])).toBe("correct");
  });

  it("flags accents, typos and gender mistakes", () => {
    expect(gradeAnswer("ecole", ["école"])).toBe("almost");
    expect(gradeAnswer("maisom", ["maison"])).toBe("almost");
    expect(gradeAnswer("le maison", ["la maison"])).toBe("gender");
    expect(gradeAnswer("perro", ["gato"])).toBe("wrong");
    expect(gradeAnswer("", ["gato"])).toBe("wrong");
    expect(gradeAnswer("cat", ["chat"])).toBe("wrong"); // short words get no typo tolerance
    expect(levenshtein("kitten", "sitting")).toBe(3);
  });
});

describe("tatoeba", () => {
  const sample = {
    data: [
      { id: 1, text: "Le chat dort.", translations: [{ text: "El gato duerme.", lang: "spa", is_direct: true }] },
      { id: 2, text: "Je n'aime pas les chats.", translations: [{ text: "No me gustan los gatos.", lang: "spa", is_direct: true }] },
      { id: 3, text: "Le chat noir.", translations: [{ text: "Black cat.", lang: "eng", is_direct: true }] },
    ],
  };
  it("matches whole words and takes the translated sentences", () => {
    expect(containsWord("Le chat dort.", "chat")).toBe(true);
    expect(containsWord("Les chats dorment.", "chat")).toBe(false);
    expect(containsWord("L'école est fermée.", "école")).toBe(true);
    expect(candidatesIn(sample, "chat", "spa")).toEqual([{ id: 1, fr: "Le chat dort.", to: ["El gato duerme."] }]);
    expect(candidatesIn({ data: [] }, "chat", "spa")).toEqual([]);
    expect(candidatesIn(null, "chat", "spa")).toEqual([]);
  });
});

describe("enrichment", () => {
  const enricher = {
    kaikki: {
      details: async (word: string) =>
        word === "cheval"
          ? { gender: "m" as const, ipa: "", pos: "noun", plural: "chevaux", femForm: "jument", audioUrl: "https://upload.wikimedia.org/x.mp3", lemma: "" }
          : { gender: "" as const, ipa: "", pos: "", plural: "", femForm: "", audioUrl: "", lemma: "" },
    },
    example: async (word: string) =>
      word === "cheval" ? { fr: "Le cheval court.", es: "El caballo corre.", source: "tatoeba" as const } : null,
    ai: async () => ({
      gender: "f" as const, femForm: "", plural: "", pos: "noun",
      exampleFr: "La table est grande.", exampleEs: "La mesa es grande.", falseFriend: false, note: "",
    }),
  };

  it("prefers Wiktionary and Tatoeba, uses AI only for examples (never for gender)", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const deck = await repo.createDeck("a@x.com", { name: "D", mode: "fres", articleMode: "definite" });
    await repo.addCards("a@x.com", deck.id, [
      { text: "cheval", answer: "caballo" },
      { text: "table", answer: "mesa" },
    ]);
    const result = await enrichDeck(deck, 10, repo, enricher);
    expect(result).toEqual({ processed: 2, remaining: 0 });
    const cards = await repo.listCards("a@x.com", deck.id);
    const cheval = cards.find((c) => c.text === "cheval")!;
    expect(cheval).toMatchObject({ sourceGender: "m", plural: "chevaux", femForm: "jument", exampleFr: "Le cheval court." });
    const table = cards.find((c) => c.text === "table")!;
    // The AI fills examples only: a gender it guesses is never stored (no verified article, no guess).
    expect(table).toMatchObject({ sourceGender: "", exampleFr: "La table est grande.", pos: "", verifiedVersion: VERIFY_VERSION });
    // Existing user data is never overwritten
    const patch = await buildEnrichment({ ...cheval, sourceGender: "f" }, deck, enricher);
    await repo.applyEnrichment(cheval.id, patch);
    expect((await repo.getCard("a@x.com", cheval.id))?.sourceGender).toBe("m");
  });

  it("looks up the word without its bracketed note", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const deck = await repo.createDeck("a@x.com", { name: "D", mode: "esfr", articleMode: "definite" });
    await repo.addCards("a@x.com", deck.id, [{ text: "caballo", answer: "cheval (animal)" }]);
    const [card] = await repo.listCards("a@x.com", deck.id);
    const patch = await buildEnrichment(card!, deck, enricher);
    expect(patch).toMatchObject({ targetGender: "m", audioUrl: "https://upload.wikimedia.org/x.mp3", exampleFr: "Le cheval court." });
  });
});
