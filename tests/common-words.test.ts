import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import list from "../src/data/common-words";
import { commonDetails, commonEntries, commonEntry, commonLookup } from "../src/lib/common-words";
import { VERIFY_VERSION } from "../src/lib/articles";
import type { Card } from "../src/lib/decks";
import { type Enricher, buildEnrichment } from "../src/lib/enrich";
import { Kaikki, entryUrl } from "../src/lib/kaikki";
import type { Lang, Mode } from "../src/lib/lang";
import { translationOptions } from "../src/lib/translations";

const lines = list.trim().split("\n").map((line) => line.split("|"));
const isNoun = (kind: string) => /^(?:mf|mp|fp|m|f)$/.test(kind);

/** The app's dictionary with its own list, and `pages` instead of the network; without them nothing can be reached. */
function dictionary(pages?: Record<string, string>) {
  const asked: string[] = [];
  const kaikki = new Kaikki(
    createClient({ url: ":memory:" }),
    async (url) => {
      asked.push(url);
      if (!pages) throw new Error("out of reach");
      return pages[url] ?? null;
    },
    true,
  );
  return { kaikki, asked };
}

describe("the list of common words", () => {
  it("has well-formed entries", () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const fields of lines) {
      const [word = "", kind = "", plural = "", partner = "", ipa = "", es = "", en = ""] = fields;
      const said = [es.split(","), en.split(",")];
      const ok =
        fields.length === 7 &&
        word !== "" &&
        /^(?:mf|mp|fp|[mfavdpcrinte])$/.test(kind) &&
        // First the form to learn, then in brackets what is right as well.
        [plural, partner].every((forms) => /^(?:[^(),]+(?:,[^(),]+)*(?:,\([^(),]+\))*)?$/.test(forms)) &&
        !seen.has(`${word}|${kind}|${es}`) &&
        ipa !== "" &&
        fields.every((field) => !/\s$|^\s|'|\s\s|[[\]\\^]/.test(field)) &&
        said.every((terms) => terms.length >= 1 && terms.length <= 5 && terms.every(Boolean) && new Set(terms).size === terms.length) &&
        // Spanish nouns have their gender, and no other word has one.
        es.split(",").every((term) => /\s(?:mf|mp|fp|m|f)$/.test(term) === isNoun(kind)) &&
        (isNoun(kind) || kind === "a" || plural === "") &&
        (isNoun(kind) || /^[art]$/.test(kind) || partner === "") &&
        (!/^[mf]p$/.test(kind) || plural === "");
      if (!ok) wrong.push(fields.join("|"));
      seen.add(`${word}|${kind}|${es}`);
    }
    expect(wrong).toEqual([]);
    expect(lines.length).toBeGreaterThan(4000);
  });

  it("has partners of the other gender that lead back to the word", () => {
    const nouns = new Map<string, { kind: string; partners: string[] }[]>();
    for (const [word = "", kind = "", , partner = ""] of lines) if (isNoun(kind)) nouns.set(word, [...(nouns.get(word) ?? []), { kind, partners: partner ? partner.split(",").filter((one) => !one.startsWith("(")) : [] }]);
    const wrong: string[] = [];
    for (const [word, entries] of nouns) {
      for (const { kind, partners } of entries) {
        for (const partner of partners) {
          const back = nouns.get(partner)?.filter((entry) => entry.partners.includes(word)) ?? [];
          if (!back.some((entry) => entry.kind !== kind && /^[mf]$/.test(entry.kind + kind) === false)) wrong.push(`${word} ${kind} → ${partner}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});

describe("looking up a common word", () => {
  const { kaikki } = dictionary();
  const found = async (typed: string, mode: Mode) => {
    const { word, source, meanings, correctedFrom, unsure } = await kaikki.lookup(typed, mode);
    return [word, source.gender, meanings.slice(0, 2).map(({ term }) => term).join(", "), ...(correctedFrom ? [`for ${correctedFrom}`] : []), ...(unsure ? ["unsure"] : [])];
  };

  it("needs no dictionary, in any direction", async () => {
    expect(await found("cheval", "fres")).toEqual(["cheval", "m", "caballo"]);
    expect(await found("cheval", "fren")).toEqual(["cheval", "m", "horse"]);
    expect(await found("caballo", "esfr")).toEqual(["caballo", "m", "cheval"]);
    expect(await found("horse", "enfr")).toEqual(["horse", "", "cheval"]);
    expect(await found("comprendre", "fres")).toEqual(["comprendre", "", "comprender, entender"]);
  });

  it("takes a word as people type it", async () => {
    expect(await found("ecole", "fres")).toEqual(["école", "f", "escuela, colegio", "for ecole"]);
    expect(await found("Chat", "fres")).toEqual(["chat", "m", "gato", "for Chat"]);
    expect(await found("l'école", "fren")).toEqual(["école", "f", "school", "for l'école"]);
    expect(await found("aujourd'hui", "fres")).toEqual(["aujourd'hui", "", "hoy"]);
    expect(await found("to eat", "enfr")).toEqual(["to eat", "", "manger, bouffer"]);
    expect(await found("The house", "enfr")).toEqual(["house", "", "maison", "for The house"]);
    expect(await found("noël", "fres")).toEqual(["Noël", "m", "Navidad", "for noël"]);
  });

  it("knows the words that are two words", async () => {
    expect((await kaikki.lookup("livre", "fres")).meanings.map(({ term, context }) => `${term} (${context})`)).toEqual(["libro (le livre)", "libra (la livre)"]);
    expect(await found("la livre", "fres")).toEqual(["livre", "f", "libra, libro", "for la livre"]);
    expect(await found("libra", "esfr")).toEqual(["libra", "f", "livre"]);
  });

  it("leaves names, other words and forms to the dictionary", async () => {
    const { kaikki, asked } = dictionary({});
    for (const [typed, mode] of [["Turkey", "enfr"], ["any", "enfr"], ["may", "enfr"], ["mangeais", "fres"], ["gribouiller", "fres"]] as const) {
      asked.length = 0;
      await kaikki.lookup(typed, mode);
      expect([typed, asked.length > 0]).toEqual([typed, true]);
    }
    expect(commonLookup("turkey", "enfr")?.meanings[0]?.term).toBe("dinde");
    expect(commonLookup("May", "enfr")?.meanings[0]?.term).toBe("mai");
  });

  it("answers a plural with the plural of what its word means", async () => {
    const plural = (lang: Lang, word: string, of: string) => ({
      [entryUrl(lang, lang, word)]: JSON.stringify({ word, lang_code: lang, pos: "noun", senses: [{ glosses: [{ fr: `Pluriel de ${of}.`, es: `Forma del plural de ${of}.`, en: `plural of ${of}` }[lang]], form_of: [{ word: of }], tags: ["form-of"] }] }),
    });
    const { kaikki } = dictionary({
      ...plural("fr", "fleurs", "fleur"), ...plural("fr", "enfants", "enfant"), ...plural("fr", "maisons", "maison"),
      ...plural("es", "flores", "flor"), ...plural("es", "casas", "casa"), ...plural("en", "houses", "house"),
    });
    const said = async (typed: string, mode: Mode) => (await kaikki.lookup(typed, mode)).meanings.map(({ term }) => term);
    expect(await said("fleurs", "fres")).toEqual(["flores"]);
    expect((await said("enfants", "fres"))[0]).toBe("niños");
    expect((await said("maisons", "fren"))[0]).toBe("houses");
    expect((await said("flores", "esfr"))[0]).toBe("fleurs");
    expect((await said("casas", "esfr"))[0]).toBe("maisons");
    expect((await said("houses", "enfr"))[0]).toBe("maisons");
  });

  it("only gives what it is less sure of when there is nobody else to ask", async () => {
    // Usually clair is claro; only the dictionary knows what else luminoso can be.
    expect(commonLookup("prójimo", "esfr")).toBeNull();
    const [guess] = lines.flatMap(([word = "", , , , , es = ""]) => es.split(",").slice(1).map((term) => [word, term.replace(/ (?:mf|mp|fp|m|f)$/, "")])).filter(([, term]) => !commonLookup(term!, "esfr") && commonLookup(term!, "esfr", true));
    const { kaikki } = dictionary();
    const answer = await kaikki.lookup(guess![1]!, "esfr");
    expect(answer.unsure).toBe(true);
    expect(answer.meanings.map(({ term }) => term)).toContain(guess![0]);
    await expect(kaikki.lookup("gribouiller", "fres")).rejects.toThrow();
  });
});

describe("the grammar of a common word", () => {
  it("goes with the meaning on the card", () => {
    const facts = (french: string, meaning: string, other: "es" | "en" = "es") => {
      const found = commonDetails(french, "fr", "", other, meaning);
      return found && [found.gender, found.plural, found.femForm];
    };
    expect(facts("livre", "libro")).toEqual(["m", "livres", ""]);
    expect(facts("livre", "libra")).toEqual(["f", "livres", ""]);
    expect(facts("livre", "pound", "en")).toEqual(["f", "livres", ""]);
    expect(facts("cheval", "caballo")).toEqual(["m", "chevaux", "jument"]);
    expect(facts("table", "mesa")).toEqual(["f", "tables", ""]);
    expect(facts("père", "padre")).toEqual(["m", "pères", "mère"]);
    expect(facts("mère", "madre")).toEqual(["f", "mères", ""]);
    expect(facts("beau", "guapo")).toEqual(["", "beaux", "belle"]);
    // A meaning the list does not have is for the dictionary.
    expect(facts("livre", "tomo")).toBeUndefined();
  });

  it("tells what is only used in the plural, has one form for both, or an aspirated h", () => {
    expect(commonDetails("vacances", "fr", "", "es", "vacaciones")).toMatchObject({ gender: "f", pluralOnly: true });
    expect(commonDetails("vacaciones", "es", "noun", "fr", "vacances")).toMatchObject({ pos: "noun", gender: "f", pluralOnly: true });
    expect(commonDetails("élève", "fr", "", "es", "alumno")).toMatchObject({ gender: "", epicene: true });
    expect(commonDetails("héros", "fr", "", "es", "héroe")).toMatchObject({ gender: "m", hAspire: true, plural: "" });
    expect(commonDetails("book", "en", "", "fr", "livre")).toMatchObject({ pos: "noun", gender: "", plural: "" });
  });

  it("has an entry for each kind of word", () => {
    expect(commonEntries("devoir").map(({ pos }) => pos).sort()).toEqual(["noun", "verb"]);
    expect(commonEntry("devoir", "deber", "es", "noun")?.gender).toBe("m");
    expect(commonEntry("devoir", "deber", "es", "verb")?.pos).toBe("verb");
  });
});

describe("a card about a common word", () => {
  const card = (text: string, answer: string, extra: Partial<Card> = {}) =>
    ({ text, answer, sourceGender: "", targetGender: "", pos: "", audioUrl: "", audioUrlEs: "", exampleFr: "", exampleEs: "", verifiedVersion: 0, ...extra }) as Card;
  const enricher = (kaikki: Kaikki, extra: Partial<Enricher> = {}): Enricher => ({ kaikki, example: async () => null, ai: async () => null, ...extra });

  it("is complete when the dictionary is out of reach, except for its recording", async () => {
    const lingua = async () => {
      throw new Error("out of reach");
    };
    const patch = await buildEnrichment(card("la livre", "la libra"), { mode: "fres" }, enricher(dictionary().kaikki, { lingua }));
    expect(patch).toMatchObject({ text: "livre", answer: "libra", pos: "noun", sourceGender: "f", targetGender: "f", plural: "livres", verifiedVersion: VERIFY_VERSION });
    expect(patch.audioCheckedAt).toBeUndefined();
    // Nobody could tell whether there is one, even when the other source of recordings has none.
    expect((await buildEnrichment(card("livre", "libro"), { mode: "fres" }, enricher(dictionary().kaikki, { lingua: async () => null }))).audioCheckedAt).toBeUndefined();
    expect((await buildEnrichment(card("livre", "libro"), { mode: "fres" }, enricher(dictionary({}).kaikki, { lingua: async () => null }))).audioCheckedAt).toBeDefined();
  });

  it("loses the dictionary's mark of the h in its pronunciation", async () => {
    const { kaikki } = dictionary({});
    expect((await buildEnrichment(card("habitar", "habiter", { ipa: "[^((h muet))\\a.bi.te\\]" }), { mode: "esfr" }, enricher(kaikki))).ipa).toBe("[a.bi.te]");
    expect((await buildEnrichment(card("habitar", "habiter", { ipa: "[a.bi.te]" }), { mode: "esfr" }, enricher(kaikki))).ipa).toBeUndefined();
    expect((await kaikki.lookup("habiter", "fres")).source.ipa).toBe("[a.bi.te]");
  });

  it("has the recording of the dictionary's page", async () => {
    const audio = "https://upload.wikimedia.org/wikipedia/commons/a/a1/Fr-livre.ogg";
    const page = JSON.stringify({ word: "livre", lang_code: "fr", pos: "noun", senses: [{ glosses: ["Ouvrage."] }], sounds: [{ ogg_url: audio }] });
    const { kaikki } = dictionary({ [entryUrl("fr", "fr", "livre")]: page });
    expect((await kaikki.details("livre", "fr", "", "es", "libro")).audioUrl).toBe(audio);
  });

  it("may have several words on its French side", async () => {
    const { kaikki, asked } = dictionary();
    expect(await kaikki.isFrenchSide("pomme de terre", "patata", "es")).toBe(true);
    expect(asked).toEqual([]);
  });

  it("offers the translations of the list first, and then those of the dictionary", async () => {
    const page = JSON.stringify({ word: "cheval", lang_code: "fr", pos: "noun", senses: [{ glosses: ["Animal."] }], translations: [{ lang_code: "es", word: "caballo" }, { lang_code: "es", word: "corcel" }] });
    const { kaikki } = dictionary({ [entryUrl("fr", "fr", "cheval")]: page });
    expect((await translationOptions(kaikki, "cheval", "fres")).map(({ term }) => term)).toEqual(["caballo", "corcel"]);
    const alone = await translationOptions(dictionary().kaikki, "livre", "fres");
    expect(alone.map(({ term, gender, wordGender, contextLang }) => [term, gender, wordGender, contextLang])).toEqual([["libro", "m", "m", "fr"], ["libra", "f", "f", "fr"]]);
  });
});
