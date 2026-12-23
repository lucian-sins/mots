import { createClient } from "@libsql/client";
import { h } from "preact";
import { renderToString } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { TranslationOptions, type TranslationOptionsProps } from "../src/components/TranslationOptions";
import { getDict } from "../src/i18n";
import { mainWord, sideArticle } from "../src/lib/articles";
import { Kaikki, type Meaning, entryUrl } from "../src/lib/kaikki";
import { type Lang, MODE_LANGS, type Mode } from "../src/lib/lang";
import { candidates, translationOptions } from "../src/lib/translations";

const meaning = (term: string, patch: Partial<Meaning> = {}): Meaning => ({ term, source: "es.wikt noun", context: term, verified: false, ...patch });
const terms = (list: { term: string }[]) => list.map((c) => c.term);

describe("candidates", () => {
  it("puts what leads back to the word first, the shortest of them before the others", () => {
    const list = candidates([meaning("hacia"), meaning("por lo tocante a", { verified: true }), meaning("en cuanto a", { verified: true }), meaning("en", { verified: true })], "es");
    expect(terms(list)).toEqual(["en", "en cuanto a", "por lo tocante a", "hacia"]);
  });

  it("does not count the pronoun of a reflexive verb as a word", () => {
    expect(terms(candidates([meaning("se lever", { verified: true }), meaning("sursauter", { verified: true })], "fr"))).toEqual(["se lever", "sursauter"]);
  });

  it("leaves explanations out, but keeps the translations a long one begins with", () => {
    const long = "con, en colaboración con, en compañía de o junto con";
    expect(terms(candidates([meaning(long), meaning("persona que trabaja en un hospital"), meaning("mes₁₋₃"), meaning("for ~"), meaning("con ella etc")], "es"))).toEqual(["con", "en colaboración con"]);
  });

  it("leaves out what only says which form of a word it is", () => {
    const grammar = new Set(["Forma del plural de œil."]);
    expect(candidates([meaning("forma del plural de œil", { context: "Forma del plural de œil." })], "es", grammar)).toEqual([]);
    expect(candidates([meaning("pluriel de eye"), meaning("forme pronominale de llamar"), meaning("participe passé de faire")], "fr")).toEqual([]);
    // Not every "forme" is grammar.
    expect(terms(candidates([meaning("forme"), meaning("plural")], "fr"))).toEqual(["forme", "plural"]);
  });

  it("writes a term the way a card stores it, once", () => {
    expect(terms(candidates([meaning("la casa"), meaning("casa"), meaning("A")], "es"))).toEqual(["casa", "a"]);
    expect(terms(candidates([meaning("s'appeler"), meaning("s’appeler")], "fr"))).toEqual(["s'appeler"]);
  });

  it("says which meaning it is only when the dictionary does", () => {
    const context = (patch: Partial<Meaning>) => candidates([meaning("libro", patch)], "es")[0]!.context;
    expect(context({ context: "Libro." })).toBe("");
    expect(context({ context: "Libro (colección de papeles)." })).toBe("colección de papeles");
    const translation = { source: "fr.wikt translation" };
    expect(context({ ...translation, context: "1. Assemblage de feuilles." })).toBe("Assemblage de feuilles");
    expect(context({ ...translation, context: "Traductions à trier suivant le sens" })).toBe("");
    expect(context({ ...translation, context: "tous les sens" })).toBe("");
    expect(context({ ...translation, context: "word ".repeat(60) }).length).toBeLessThanOrEqual(141);
    expect(candidates([meaning("libro", translation)], "es")[0]!.contextLang).toBe("fr");
  });

  it("lists at most twenty", () => {
    expect(candidates(Array.from({ length: 30 }, (_, i) => meaning("palabra" + "a".repeat(i))), "es")).toHaveLength(20);
  });
});

/** A dictionary made of "edition:language:word" → records. */
function dictionary(entries: Record<string, object[]>): Kaikki {
  const pages = new Map(Object.entries(entries).map(([key, records]) => {
    const [edition, lang, word] = key.split(":") as [Lang, Lang, string];
    return [entryUrl(edition, lang, word), records.map((r) => JSON.stringify(r)).join("\n")];
  }));
  return new Kaikki(createClient({ url: ":memory:" }), async (url) => pages.get(url) ?? null);
}
const entry = (word: string, pos: string, tags: string[], glosses: string[], es: string[] = [], extra: object = {}) => ({
  word, pos, tags, senses: glosses.map((g) => ({ glosses: [g] })), translations: es.map((w) => ({ lang_code: "es", word: w })), ...extra,
});

const kaikki = dictionary({
  "fr:fr:livre": [entry("livre", "noun", ["masculine"], ["Assemblage de feuilles."], ["libro"]), entry("livre", "noun", ["feminine"], ["Unité de masse."], ["libra"])],
  "es:es:libro": [entry("libro", "noun", ["masculine"], ["Conjunto de hojas."])],
  "es:es:libra": [entry("libra", "noun", ["feminine"], ["Unidad de masa."])],
  "fr:es:libra": [entry("libra", "noun", ["feminine"], ["Livre, mesure de masse."])],
  "fr:fr:yeux": [{ word: "yeux", pos: "noun", tags: ["form-of"], senses: [{ glosses: ["Pluriel de œil."], form_of: [{ word: "œil" }] }] }],
  "fr:fr:œil": [entry("œil", "noun", ["masculine"], ["Organe de la vue."], ["ojo", "mirar"])],
  "es:es:ojo": [entry("ojo", "noun", ["masculine"], ["Órgano de la vista."], [], { forms: [{ form: "ojos", tags: ["plural"] }] })],
  "fr:fr:se laver": [{ word: "se laver", pos: "verb", tags: [], senses: [{ glosses: ["Forme pronominale de laver, faire sa toilette ou celle d’autrui."], form_of: [{ word: "autrui" }] }] }],
  "fr:fr:laver": [entry("laver", "verb", [], ["Nettoyer avec de l’eau."], ["lavar", "limpiar"])],
  "fr:fr:autrui": [entry("autrui", "pron", [], ["Les autres."], ["otros"])],
  "es:es:lavarse": [entry("lavarse", "verb", [], ["Asearse."])],
  "fr:fr:se réveiller": [entry("se réveiller", "verb", [], ["Sortir du sommeil."], ["despedirse"])],
  "fr:fr:réveiller": [entry("réveiller", "verb", [], ["Tirer du sommeil."], ["despertar", "avivar"])],
  "es:es:despertarse": [entry("despertarse", "verb", [], ["Dejar de dormir."])],
  "fr:fr:suis": [{ word: "suis", pos: "verb", tags: ["form-of"], senses: [{ glosses: ["Première personne du singulier de être."], form_of: [{ word: "être" }] }, { glosses: ["Première personne du singulier de suivre."], form_of: [{ word: "suivre" }] }] }],
  "fr:fr:être": [entry("être", "verb", [], ["Définit un état."], ["ser", "estar"])],
  "fr:fr:suivre": [entry("suivre", "verb", [], ["Aller derrière."], ["seguir"])],
  "fr:en:wash": [entry("wash", "verb", [], ["Laver."])],
});
const shown = async (word: string, mode: Mode) =>
  (await translationOptions(kaikki, word, mode)).map((o) => sideArticle({ word: o.term, lang: MODE_LANGS[mode].target, gender: o.gender, pos: o.pos, af: o.af }).full);

describe("translationOptions", () => {
  it("gives each meaning with the genders of both words", async () => {
    expect((await translationOptions(kaikki, "livre", "fres")).map((o) => [o.term, o.gender, o.wordGender])).toEqual([["libra", "f", "f"], ["libro", "m", "m"]]);
    expect(await shown("livre", "fres")).toEqual(["la libra", "el libro"]);
  });

  it("asks for the word a side is about", async () => {
    expect(await shown("le livre (papier), le bouquin", "fres")).toEqual(["la libra", "el libro"]);
    expect(await shown("to wash", "enfr")).toEqual(["laver"]);
    expect(await shown("  ", "fres")).toEqual([]);
  });

  it("offers for the French side only what can be saved there: words, and expressions the dictionary has", async () => {
    expect(await shown("libra", "esfr")).toEqual(["la livre"]);
  });

  it("finds the translations of a form through its word, in the same form", async () => {
    expect(await shown("yeux", "fres")).toEqual(["ojos"]);
    expect(await shown("suis", "fres")).toEqual(["ser", "estar", "seguir"]);
  });

  it("finds those of a reflexive verb through the verb, with the pronoun where the dictionary has it", async () => {
    expect(await shown("se laver", "fres")).toEqual(["lavarse", "limpiar"]);
    // It has one of its own: only real reflexive verbs are added to it.
    expect(await shown("se réveiller", "fres")).toEqual(["despedirse", "despertarse"]);
  });

  it("has nothing for a word nobody knows", async () => {
    expect(await shown("zzz", "fres")).toEqual([]);
  });
});

describe("mainWord", () => {
  it("is the first translation, bare", () => {
    expect(mainWord("la libra, el medio kilo (peso)", "es")).toBe("libra");
    expect(mainWord("libro (de papel) / tomo", "es")).toBe("libro");
    expect(mainWord("", "es")).toBe("");
  });
});

describe("TranslationOptions", () => {
  const es = getDict("es");
  const option = (term: string, patch = {}) => ({ term, context: "", contextLang: "fr" as const, pos: "noun" as const, gender: "m" as const, af: 8, wordGender: "m" as const, ...patch });
  const view = (patch: Partial<TranslationOptionsProps> = {}) =>
    renderToString(h(TranslationOptions, { id: "l", word: "livre", lang: "es", options: [option("libro", { context: "Assemblage de feuilles" }), option("libra", { gender: "f" })], chosen: 1, active: 0, articleMode: "definite", labels: es.deck.translations, gender: es.gender, ...patch }));

  it("is a list box that says which one the card has", () => {
    const html = view();
    expect(html).toContain('<ul id="l" role="listbox" aria-label="Traducciones de «livre»">');
    expect(html.match(/role="option"/g)).toHaveLength(2);
    expect(html).toMatch(/id="l-0"[^>]*aria-selected="false"[^>]*is-active/);
    expect(html).toMatch(/id="l-1"[^>]*aria-selected="true"/);
    expect(html).toContain('<span class="combo-context" lang="fr">Assemblage de feuilles</span>');
    expect(html.replace(/<[^>]+>/g, "")).toContain("el libro");
    expect(html).not.toContain(es.deck.translations.none);
  });

  it("says when it looks, when it failed, and when there is nothing else to choose", () => {
    expect(view({ options: "loading" })).toContain(es.deck.translations.searching);
    expect(view({ options: "failed" })).toContain(es.deck.translations.failed);
    expect(view({ options: [] })).toContain(es.deck.translations.none);
    expect(view({ options: [option("libro")], chosen: 0 })).toContain(es.deck.translations.none);
    expect(view({ options: [option("libro")], chosen: -1 })).not.toContain(es.deck.translations.none);
  });
});
