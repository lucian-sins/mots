import { describe, expect, it } from "vitest";
import { isRarelyNoun, meantAsNoun } from "../src/data/nouns";
import { type ArticleCard, SHOWN_VERSION, articleForms, displayArticle, sideArticle, spokenForm } from "../src/lib/articles";
import type { Mode } from "../src/lib/lang";
import { dictionary, entry, formOf, plural } from "./fixtures/dictionary";

const card = (text: string, answer: string, facts: Partial<ArticleCard> = {}): ArticleCard => ({ text, answer, sourceGender: "", targetGender: "", pos: "noun", verifiedVersion: SHOWN_VERSION, ...facts });
const both = (one: ArticleCard, mode: Mode = "fres", kind: "definite" | "indefinite" = "definite") => `${displayArticle(one, "text", mode, kind).full} = ${displayArticle(one, "answer", mode, kind).full}`;

describe("articles of the Spanish and the English side", () => {
  it("follow the number of their own word, not the one of the French word", () => {
    expect(both(card("yeux", "ojos", { pluralOnly: true, otherPlural: true, targetGender: "m" }))).toBe("les yeux = los ojos");
    expect(both(card("lunettes", "gafas", { pluralOnly: true, otherPlural: true, targetGender: "f" }), "fres", "indefinite")).toBe("des lunettes = unas gafas");
    expect(both(card("raisin", "uvas", { sourceGender: "m", otherPlural: true, targetGender: "f" }))).toBe("le raisin = las uvas");
    expect(both(card("cheveux", "pelo", { pluralOnly: true, targetGender: "m" }))).toBe("les cheveux = el pelo");
    // Without its gender a Spanish plural has no article: never a guess.
    expect(both(card("yeux", "ojos", { pluralOnly: true, otherPlural: true }))).toBe("les yeux = ojos");
  });

  it("show both for a word with one form for men and women", () => {
    expect(both(card("touriste", "turista", { epicene: true, otherEpicene: true }))).toBe("le/la touriste = el/la turista");
    expect(both(card("touriste", "turista", { epicene: true, otherEpicene: true }), "fres", "indefinite")).toBe("un/une touriste = un/una turista");
    const parents = { word: "habitantes", lang: "es", gender: "", pos: "noun", af: 8 | 16 | 32 } as const;
    expect(sideArticle(parents).full).toBe("los/las habitantes");
    expect(articleForms(parents)).toEqual(["los habitantes", "las habitantes"]);
    expect(spokenForm(card("touriste", "turista", { epicene: true, otherEpicene: true }), "answer", "fres")).toBe("el turista");
  });

  it("are left out where nobody says them", () => {
    expect(both(card("janvier", "enero", { sourceGender: "m", targetGender: "m" }))).toBe("janvier = enero");
    expect(both(card("Noël", "Navidad", { sourceGender: "m", targetGender: "f" }))).toBe("Noël = la Navidad");
    expect(both(card("lundi", "Monday", { sourceGender: "m" }), "fren")).toBe("le lundi = Monday");
    // Not every capital is that of a name.
    expect(both(card("tee-shirt", "T-shirt", { sourceGender: "m" }), "fren")).toBe("le tee-shirt = the T-shirt");
    expect(both(card("télé", "TV", { sourceGender: "f" }), "fren")).toBe("la télé = the TV");
    expect(both(card("lunettes", "glasses", { pluralOnly: true, otherPlural: true }), "fren", "indefinite")).toBe("des lunettes = glasses");
  });

  it("stay on a card that waits for the check with the newest rules", () => {
    expect(both(card("maison", "casa", { sourceGender: "f", targetGender: "f", verifiedVersion: SHOWN_VERSION }))).toBe("la maison = la casa");
    expect(both(card("maison", "casa", { sourceGender: "f", targetGender: "f", verifiedVersion: SHOWN_VERSION - 1 }))).toBe("maison = casa");
  });
});

const words = dictionary({
  "fr:fr:dîner": [entry("dîner", "noun m", ["Repas du soir."], { es: ["cena"] }), entry("dîner", "verb", ["Prendre le repas du soir."], { es: ["cenar"] })],
  "es:es:cena": [entry("cena", "noun f", ["Comida de la noche."], { fr: ["dîner"] })],
  "es:es:cenar": [entry("cenar", "verb", ["Tomar la cena."], { fr: ["dîner"] })],
  "fr:fr:merci": [entry("merci", "noun f", ["Pitié."], { es: ["merced"] }), entry("merci", "intj", ["Terme de politesse."], { es: ["gracias"] })],
  "es:es:gracias": [entry("gracias", "intj", ["Expresión de cortesía."], { fr: ["merci"] })],
  "fr:fr:meurtrier": [entry("meurtrier", "noun m", ["Personne qui a commis un meurtre."], { es: ["asesino"] })],
  "es:es:asesino": [entry("asesino", "adj", ["Que asesina."], { fr: ["meurtrier"] })],
  "fr:fr:patient": [entry("patient", "noun m", ["Personne soignée."], { es: ["paciente"] })],
  "es:es:paciente": [entry("paciente", "noun mf", ["Persona enferma."], { fr: ["patient"] })],
  "fr:fr:lunettes": [{ ...entry("lunettes", "noun f", ["Verres pour mieux voir."], { es: ["gafas"] }), tags: ["feminine", "plural-only"] }],
  "es:es:gafas": [entry("gafas", "noun f", ["Lentes con montura."], { fr: ["lunettes"] }), formOf("gafas", "gafa", "Forma del plural de gafa.", "noun")],
  "fr:fr:porte": [entry("porte", "noun f", ["Ouverture."], { es: ["puerta"] }), formOf("porte", "porter", "Première personne du singulier de porter.")],
  "es:es:quedar": [entry("quedar", "verb", ["Permanecer."], {}, { forms: [{ form: "quedo", tags: ["first-person"] }, { form: "ha quedado", tags: [] }] })],
  "es:es:libro": [entry("libro", "noun m", ["Obra."], {}, plural("libros"))],
});

describe("the kind of word a card is about", () => {
  it("is the one of the translation on it", async () => {
    const kind = async (french: string, other: string) => {
      const { pos, gender } = await words.kaikki.details(french, "fr", "", "es", other);
      return `${pos} ${gender}`.trim();
    };
    expect(await kind("dîner", "cena")).toBe("noun m");
    expect(await kind("dîner", "cenar")).toBe("verb");
    expect(await kind("merci", "gracias")).toBe("intj");
    expect(await kind("porte", "puerta")).toBe("noun f");
  });

  it("gives the Spanish word its own gender and number", async () => {
    const facts = async (spanish: string, french: string) => {
      const { gender, epicene, pluralOnly } = await words.kaikki.details(spanish, "es", "noun", "fr", french);
      return { gender, epicene, pluralOnly };
    };
    // The dictionary has asesino only as an adjective: its ending and the French noun say which gender it has.
    expect(await facts("asesino", "meurtrier")).toEqual({ gender: "m", epicene: false, pluralOnly: false });
    expect(await facts("paciente", "patient")).toEqual({ gender: "", epicene: true, pluralOnly: false });
    expect(await facts("gafas", "lunettes")).toEqual({ gender: "f", epicene: false, pluralOnly: true });
  });

  it("is a noun only where people use it as one", () => {
    expect(["ancien", "bon", "elle", "devoir"].map(isRarelyNoun)).toEqual([true, true, true, false]);
    expect(isRarelyNoun("maison")).toBe(false);
    expect(meantAsNoun("petit-déjeuner", "desayuno")).toEqual({ fr: "m", other: "" });
    expect(meantAsNoun("patient", "paciente")?.other).toBe("mf");
    expect(meantAsNoun("maison", "casa")).toBeUndefined();
  });
});

it("knows the forms of a word, those of a verb with its pronoun too", async () => {
  expect(await words.kaikki.forms("libro", "es")).toEqual(["libro", "libros"]);
  // "me quedo", "se ha quedado"
  expect(await words.kaikki.forms("quedarse", "es")).toEqual(["quedarse", "quedo", "quedado"]);
  expect(await words.kaikki.forms("zzyzx", "es")).toEqual(["zzyzx"]);
});
