import { describe, expect, it } from "vitest";
import { isOddForm, meantAsNoun, singularsOf, usualGender } from "../src/data/nouns";
import type { Lang } from "../src/lib/lang";
import { dictionary, entry, formOf, plural } from "./fixtures/dictionary";

const form = (word: string, ...tags: string[]) => ({ form: word, tags });
const inBoth = (french: string, spanish: string, kinds: [string, string], more: [object?, object?] = []) => ({
  [`fr:fr:${french}`]: [entry(french, kinds[0], ["…"], { es: [spanish] }, more[0])],
  [`es:es:${spanish}`]: [entry(spanish, kinds[1], ["…"], { fr: [french] }, more[1])],
});

const words = dictionary({
  ...inBoth("bus", "autobús", ["noun mf", "noun m"]),
  ...inBoth("journaliste", "periodista", ["noun mf", "noun mf"]),
  ...inBoth("mer", "mar", ["noun f", "noun mf"], [{}, plural("mares")]),
  ...inBoth("art", "arte", ["noun m", "noun mf"], [plural("arts"), plural("artes")]),
  "fr:fr:arts": [formOf("arts", "art", "Pluriel de art.", "noun")],
  "es:es:artes": [formOf("artes", "arte", "Forma del plural de arte.", "noun")],
  ...inBoth("ami", "amigo", ["noun m", "noun m"], [plural("amis"), plural("amigos")]),
  "fr:fr:amis": [entry("amis", "noun m", ["Langue de Taïwan."]), formOf("amis", "ami", "Pluriel de ami.", "noun")],
  "es:es:amigos": [formOf("amigos", "amigo", "Forma del plural de amigo.", "noun")],
  ...inBoth("bras", "brazo", ["noun m", "noun m"], [{}, plural("brazos")]),
  "es:es:brazos": [formOf("brazos", "brazo", "Forma del plural de brazo.", "noun")],
  "fr:fr:souris": [entry("souris", "noun m", ["Sourire."], { es: ["sonrisa"] }), entry("souris", "noun f", ["Petit rongeur."], { es: ["ratón"] })],
  "es:es:ratón": [entry("ratón", "noun m", ["Roedor."], { fr: ["souris"] }, plural("ratones"))],
  "es:es:ratones": [formOf("ratones", "ratón", "Forma del plural de ratón.", "noun")],
  // The Spanish edition says "estantería" is masculine, and the French one knows better.
  "fr:fr:étagère": [entry("étagère", "noun f", ["Meuble."], { es: ["estantería"] })],
  "es:es:estantería": [entry("estantería", "noun m", ["Mueble."], { fr: ["étagère"] }, plural("estanterías"))],
  "fr:es:estantería": [entry("estantería", "noun f", ["Étagère."])],
  "es:es:problema": [entry("problema", "noun m", ["Cuestión."], { fr: ["problème"] }, plural("problemas"))],
  "fr:es:problema": [entry("problema", "noun f", ["Problème."])],
  // The French edition marks perra as a plural.
  "fr:fr:chienne": [entry("chienne", "noun f", ["Femelle du chien."], { es: ["perra"] })],
  "es:es:perra": [entry("perra", "noun f", ["Hembra del perro."], { fr: ["chienne"] }, plural("perras"))],
  "fr:es:perra": [{ ...entry("perra", "noun f", ["Chienne."]), tags: ["feminine", "plural"] }],
  "fr:fr:boulangère": [entry("boulangère", "noun f", ["Femme qui fait du pain."], { es: ["panadera"] })],
  "es:es:panadera": [formOf("panadera", "panadero", "Forma del femenino singular de panadero.", "noun")],
  "fr:fr:étudiantes": [formOf("étudiantes", "étudiante", "Pluriel de étudiante.", "noun")],
  "fr:fr:étudiante": [entry("étudiante", "noun f", ["Femme qui étudie."], { es: ["estudiante"] })],
  "es:es:estudiante": [entry("estudiante", "noun mf", ["Persona que estudia."], { fr: ["étudiant", "étudiante"] }, plural("estudiantes"))],
  "es:es:estudiantes": [formOf("estudiantes", "estudiante", "Forma del plural de estudiante.", "noun")],
  "fr:fr:grands-mères": [{ ...formOf("grands-mères", "grand-mère", "Pluriels de grand-mère.", "noun") }],
  "fr:fr:grand-mère": [entry("grand-mère", "noun f", ["Mère d’un parent."], { es: ["abuela"] })],
  "es:es:abuela": [entry("abuela", "noun f", ["Madre de un padre."], { fr: ["grand-mère"] }, plural("abuelas"))],
  "es:es:abuelas": [formOf("abuelas", "abuela", "Forma del plural de abuela.", "noun")],
  "fr:fr:cours": [entry("cours", "noun m", ["Leçon."], { en: ["lesson"] }), formOf("cours", "courir", "Première personne du singulier de courir.")],
  "en:en:lessons": [formOf("lessons", "lesson", "third-person singular simple present indicative of lesson"), formOf("lessons", "lesson", "plural of lesson", "noun")],
  "en:en:lesson": [entry("lesson", "noun", ["A class."], { fr: ["cours", "leçon"] })],
  "fr:fr:mal de tête": [entry("mal de tête", "noun m", ["Douleur."], { es: ["dolor de cabeza"] })],
  "es:es:dolor": [entry("dolor", "noun m", ["Sensación."], {}, plural("dolores"))],
  "fr:fr:lunettes de soleil": [entry("lunettes de soleil", "noun f", ["Verres sombres."], { es: ["gafas de sol"] })],
  "es:es:gafas": [entry("gafas", "noun f", ["Lentes."]), formOf("gafas", "gafa", "Forma del plural de gafa.", "noun")],
  "es:es:gafa": [entry("gafa", "noun f", ["Grapa."], {}, plural("gafas"))],
});

describe("gender and number of a noun", () => {
  const facts = async (word: string, lang: Lang, said: string) => {
    const { gender, epicene, pluralOnly } = await words.kaikki.details(word, lang, "noun", lang === "fr" ? "es" : "fr", said);
    return `${epicene ? "both" : gender}${pluralOnly ? " plural" : ""}`;
  };

  it("are those of the plural it is", async () => {
    // Amis is a language too, but not with "amigos".
    expect(await facts("amis", "fr", "amigos")).toBe("m plural");
    expect(await facts("amigos", "es", "amis")).toBe("m plural");
    expect(await facts("bras", "fr", "brazo")).toBe("m");
    expect(await facts("bras", "fr", "brazos")).toBe("m plural");
    // Not the old word for a smile.
    expect(await facts("souris", "fr", "ratones")).toBe("f plural");
    expect(await facts("grands-mères", "fr", "abuelas")).toBe("f plural");
    expect(await facts("estudiantes", "es", "étudiantes")).toBe("both plural");
  });

  it("are the right ones where an edition is wrong", async () => {
    expect(await facts("estantería", "es", "étagère")).toBe("f");
    // Its ending says nothing: the dictionary of its own language counts.
    expect(await facts("problema", "es", "problème")).toBe("m");
    expect(await facts("perra", "es", "chienne")).toBe("f");
  });

  it("are the ones people use where the dictionaries have both", async () => {
    // Some say la bus and la mar; a journalist is a man or a woman.
    expect(await facts("bus", "fr", "autobús")).toBe("m");
    expect(await facts("mar", "es", "mer")).toBe("m");
    expect(await facts("journaliste", "fr", "periodista")).toBe("both");
    expect([await facts("arte", "es", "art"), await facts("artes", "es", "arts")]).toEqual(["m", "f plural"]);
    expect([usualGender("Vidéo", "fr"), usualGender("arte", "es"), usualGender("artes", "es"), usualGender("bus", "en"), usualGender("chat", "fr")]).toEqual(["f", "m", "f", "", ""]);
  });

  it("are known for a word that is only there as a feminine", async () => {
    expect(await facts("panadera", "es", "boulangère")).toBe("f");
  });

  it("go with the kind of word its singular is", async () => {
    // Cours and lessons are both forms of a verb too.
    const { pos, gender, pluralOnly } = await words.kaikki.details("cours", "fr", "", "en", "lessons");
    expect({ pos, gender, pluralOnly }).toEqual({ pos: "noun", gender: "m", pluralOnly: true });
  });

  it("are those of its first word for a Spanish expression", async () => {
    expect(await facts("dolor de cabeza", "es", "mal de tête")).toBe("m");
    expect(await facts("gafas de sol", "es", "lunettes de soleil")).toBe("f plural");
  });

  it("come from the pairs checked by hand, in the plural too and with either apostrophe", () => {
    expect(meantAsNoun("voisin", "vecino")).toEqual({ fr: "", other: "" });
    expect(meantAsNoun("voisins", "vecinos")).toEqual({ fr: "p", other: "p" });
    expect(meantAsNoun("boucle d'oreille", "pendiente")).toEqual({ fr: "f", other: "m" });
    expect(meantAsNoun("Boucle d’oreille", "pendiente")).toEqual({ fr: "f", other: "m" });
    expect(meantAsNoun("frites", "patatas fritas")).toEqual({ fr: "fp", other: "fp" });
    expect(meantAsNoun("pas", "pasos")).toEqual({ fr: "p", other: "p" });
    expect(meantAsNoun("vois", "ve")).toBeUndefined();
    expect(["ratones", "veces", "ladies", "oiseaux", "chat"].map((word) => singularsOf(word).find((one) => ["ratón", "vez", "lady", "oiseau"].includes(one)))).toEqual(["ratón", "vez", "lady", "oiseau", undefined]);
  });
});

describe("the plural and the feminine of a word", () => {
  const forms: Record<string, [string, ...ReturnType<typeof form>[]]> = {
    elle: ["pron", form("elle", "singular", "feminine"), form("il", "singular", "masculine"), form("ils", "plural", "masculine"), form("elles", "plural", "feminine")],
    ceux: ["pron", form("celui", "singular", "masculine"), form("celle", "singular", "feminine"), form("ceux", "plural", "masculine"), form("celles", "plural", "feminine")],
    chat: ["noun m", form("chat", "singular"), form("chats", "plural"), form("chatte", "feminine")],
    adorable: ["adj", form("adorable", "singular", "masculine", "feminine"), form("adorables", "plural", "masculine", "feminine")],
    enfant: ["noun mf", form("enfant", "singular"), form("enfants", "plural"), form("enfante", "feminine")],
    fils: ["noun m", form("fils", "singular"), form("fulus", "plural")],
    hongrois: ["adj", form("hongrois", "masculine"), form("^((h aspiré))\\ɔ̃.ɡʁwa\\", "plural", "masculine"), form("hongroise", "singular", "feminine")],
    "chauve-souris": ["noun f", form("chauve-souris", "singular"), form("chauves-souris", "plural")],
    y: ["noun m", form("y", "singular"), form("y z’", "plural", "familiar")],
    "boucles d’oreilles": ["noun f", form("boucle d'oreille", "singular"), form("boucles d'oreilles", "plural")],
  };
  const table = dictionary(Object.fromEntries(Object.entries(forms).map(([word, [kind, ...of]]) => [`fr:fr:${word}`, [entry(word, kind, ["…"], {}, { forms: of })]])));
  const shown = async (word: string) => {
    const { plural: many, femForm } = await table.kaikki.details(word, "fr");
    return [many, femForm];
  };

  it("are the ones that share its gender or its number", async () => {
    expect(await shown("elle")).toEqual(["elles", ""]);
    expect(await shown("ceux")).toEqual(["", "celles"]);
    expect(await shown("chat")).toEqual(["chats", "chatte"]);
    expect(await shown("adorable")).toEqual(["adorables", ""]);
    expect(await shown("chauve-souris")).toEqual(["chauves-souris", ""]);
  });

  it("are left out when nobody says them, or when they are no words", async () => {
    expect(await shown("enfant")).toEqual(["enfants", ""]);
    expect(await shown("fils")).toEqual(["", ""]);
    expect(await shown("hongrois")).toEqual(["", "hongroise"]);
    expect(await shown("y")).toEqual(["", ""]);
    // It is the plural already, whatever its apostrophe looks like.
    expect(await shown("boucles d’oreilles")).toEqual(["", ""]);
    expect(["enfante", "médecine", "voisine"].map(isOddForm)).toEqual([true, true, false]);
  });
});

it("offers other translations behind the one checked by hand", async () => {
  const { kaikki, asked } = dictionary({
    "fr:fr:cheveux": [formOf("cheveux", "cheveu", "Pluriel de cheveu.", "noun")],
    "fr:fr:cheveu": [entry("cheveu", "noun m", ["Poil de la tête."], { es: ["cabello"] })],
    "es:es:cabello": [entry("cabello", "noun m", ["Pelo de la cabeza."], { fr: ["cheveu"] }, plural("cabellos"))],
    "fr:fr:lunettes": [entry("lunettes", "noun f", ["Verres."], { es: ["gafas", "anteojos"] }), formOf("lunettes", "lunette", "Pluriel de lunette.", "noun")],
    "es:es:gafas": [entry("gafas", "noun f", ["Lentes."], { fr: ["lunettes"] })],
    "es:es:anteojos": [entry("anteojos", "noun m", ["Lentes."], { fr: ["lunettes"] })],
    "fr:fr:lunette": [entry("lunette", "noun f", ["Instrument d’optique."], { es: ["catalejo"] })],
  });
  const all = async (word: string) => (await kaikki.lookup(word, "fres")).meanings.map(({ term }) => term);
  expect(await all("cheveux")).toEqual(["pelo", "cabellos"]);
  // The dictionary knows glasses themselves: what one of them is does not matter.
  expect(await all("lunettes")).toEqual(["gafas", "anteojos"]);
  expect(asked.some((page) => page.includes("/lunette.jsonl"))).toBe(false);
});

it("offers no vulgar word for a harmless one", async () => {
  const { kaikki } = dictionary({
    "fr:fr:abricot": [entry("abricot", "noun m", ["Fruit."], { es: ["albaricoque", "vulva"] })],
    "es:es:albaricoque": [entry("albaricoque", "noun m", ["Fruto."], { fr: ["abricot"] })],
    "es:es:vulva": [entry("vulva", "noun f", ["Genitales."], { fr: ["vulve", "abricot"] })],
    "fr:fr:vulve": [entry("vulve", "noun f", ["Organe."], { es: ["vulva", "coño"] })],
    "es:es:coño": [entry("coño", "noun m", ["Vulva."], { fr: ["vulve"] })],
    "fr:fr:tante": [entry("tante", "noun f", ["Sœur du père ou de la mère."], { es: ["tía", "maricón"] })],
    "es:es:tía": [entry("tía", "noun f", ["Hermana del padre."], { fr: ["tante"] })],
    "es:es:maricón": [entry("maricón", "noun m", ["Homosexual."], { fr: ["tante", "pédé"] })],
    "fr:fr:merde": [entry("merde", "noun f", ["Excrément."], { es: ["mierda", "caca"] })],
    "es:es:mierda": [entry("mierda", "noun f", ["Excremento."], { fr: ["merde"] })],
  });
  const all = async (word: string) => (await kaikki.lookup(word, "fres")).meanings.map(({ term }) => term);
  expect(await all("tante")).toEqual(["tía"]);
  expect(await all("abricot")).toEqual(["albaricoque"]);
  expect(await all("vulve")).toEqual(["vulva"]);
  // Merde is one itself.
  expect(await all("merde")).toContain("mierda");
});
