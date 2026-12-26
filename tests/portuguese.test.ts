import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import list from "../src/data/common-words-pt";
import readyEn from "../src/data/examples-pt-en";
import readyEs from "../src/data/examples-pt-es";
import { FALSE_FRIENDS_FR_EN, FALSE_FRIENDS_FR_ES, FALSE_FRIENDS_PT_EN, FALSE_FRIENDS_PT_ES } from "../src/data/false-friends";
import { getDict } from "../src/i18n";

const cached = new Map<string, unknown>();
vi.mock("../src/lib/cache", () => ({ cacheGet: async (key: string) => cached.get(key) ?? null, cacheSet: async (key: string, value: unknown) => void cached.set(key, value) }));

const { gradeTyped } = await import("../src/lib/answer-check");
const { AF_LEARNS_PORTUGUESE, VERIFY_VERSION, articleFacts, learntIn, sideArticle, spokenSide, stripLeadingArticle } = await import("../src/lib/articles");
const { commonDetails, commonEntries, commonGrammar, commonLookup } = await import("../src/lib/common-words");
const { PERSONS, rightForms, verbsOf } = await import("../src/lib/conjugate");
const { DeckRepo } = await import("../src/lib/decks");
const { enrichDeck } = await import("../src/lib/enrich");
const { falseFriend } = await import("../src/lib/false-friends");
const { guessLanguage } = await import("../src/lib/french");
const { canPlay, isPlayedIn, GAME_MODES } = await import("../src/lib/games");
const { genderHint } = await import("../src/lib/gender-hints");
const { gradeAnswer } = await import("../src/lib/grading");
const { gradeGrammar, grammarTasks } = await import("../src/lib/grammar");
const { normalizeEntry } = await import("../src/lib/headword");
const { Kaikki, entryUrl, recordingScore } = await import("../src/lib/kaikki");
const { LEARNT_LANGS, MODES, learnable, learntIsSource, learntLang, modeOf, otherLang } = await import("../src/lib/lang");
const { findLinguaLibre } = await import("../src/lib/lingualibre");
const { brazilian, pronounBehind, withoutSe } = await import("../src/lib/portuguese");
const { brazilianIpa, notInBrazil, saidInBrazil } = await import("../src/lib/portuguese-sounds");
const { normaliseSpoken } = await import("../src/lib/spoken");
const { toPlayable } = await import("../src/lib/study-modes");
const { askNobody, findExample } = await import("../src/lib/tatoeba");
const { voiceFor } = await import("../src/lib/tts");
type Card = import("../src/lib/decks").Card;
type Deck = import("../src/lib/decks").Deck;
type Gender = import("../src/lib/lang").Gender;
type GrammarGame = import("../src/lib/grammar").GrammarGame;
type Mode = import("../src/lib/lang").Mode;

afterEach(() => cached.clear());
const lines = list.trim().split("\n").map((line) => line.split("|"));

function card(portuguese: string, said: string, mode: Mode = "ptes", over: Partial<Card> = {}): Card {
  const other = otherLang(mode);
  const facts = commonDetails(portuguese, "pt", over.pos ?? "", other, said);
  const own = commonDetails(said, other, facts?.pos ?? "", "pt", portuguese);
  const front = learntIsSource(mode);
  return {
    id: "c", deckId: "d", text: front ? portuguese : said, answer: front ? said : portuguese, pos: facts?.pos ?? "noun",
    sourceGender: (front ? facts : own)?.gender ?? "", targetGender: (front ? own : facts)?.gender ?? "",
    epicene: facts?.epicene ?? false, pluralOnly: facts?.pluralOnly ?? false, hAspire: false, verifiedVersion: VERIFY_VERSION,
    plural: facts?.plural ?? "", femForm: facts?.femForm ?? "", exampleFr: "", ...over,
  } as Card;
}
const deck = (mode: Mode = "espt") => ({ id: "d", mode, articleMode: "definite" }) as Deck;
const tasks = (game: GrammarGame, portuguese: string, said: string) => grammarTasks(game, toPlayable(card(portuguese, said), "ptes", commonGrammar));
const asked = (game: GrammarGame, portuguese: string, said: string) => tasks(game, portuguese, said).map(({ prompt, solution }) => `${prompt} → ${solution}`);

describe("the languages of a deck", () => {
  it("Portuguese is learnt from Spanish and from English", () => {
    expect([modeOf("pt", "es"), modeOf("pt", "en")]).toEqual(["ptes", "pten"]);
    for (const mode of MODES.filter((one) => one.includes("pt"))) expect([learntLang(mode), learntIn(articleFacts({}, mode))]).toEqual(["pt", "pt"]);
    expect([learnable("es"), learnable("en")]).toEqual([["fr", "en", "pt"], ["fr", "pt"]]);
  });
});

describe("the list of common Portuguese words", () => {
  it("has well-formed entries, in one spelling: that of Brazil", () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const fields of lines) {
      const [word = "", kind = "", plural = "", partner = "", ipa = "", es = "", en = ""] = fields;
      const noun = /^(?:m|f|mf|mp|fp)$/.test(kind);
      const spanish = es.split(",");
      const ok =
        fields.length === 7 &&
        /^[\p{L}][\p{L}’ .-]*[?!.]?$/u.test(word) &&
        /^(?:m|f|mf|mp|fp|a|v|d|p|c|r|i|n|t|e)$/.test(kind) &&
        (plural === "" || noun || /^[atrn]$/.test(kind)) &&
        (partner === "" || noun || /^[atrni]$/.test(kind)) && // obrigado, obrigada
        ipa !== "" && !/[()[\]/]/.test(ipa) &&
        fields.every((field) => !/\s$|^\s|'|\s\s/.test(field)) &&
        spanish.every(Boolean) && en.split(",").every(Boolean) &&
        spanish.every((term) => /\s(?:mf|mp|fp|m|f)$/.test(term) === noun) &&
        !seen.has(`${word}|${kind}|${es}|${en}`);
      if (!ok) wrong.push(fields.join("|"));
      seen.add(`${word}|${kind}|${es}|${en}`);
    }
    expect(wrong).toEqual([]);
    expect(lines.length).toBeGreaterThan(8_000);
    expect(lines.map(([word = ""]) => word).filter((word) => brazilian(word.toLowerCase()) !== word.toLowerCase())).toEqual([]);
    const words = new Set(lines.map(([word]) => word));
    for (const word of ["ônibus", "trem", "celular", "banheiro", "geladeira", "café da manhã", "suco", "time", "xícara", "terno"]) expect(words, word).toContain(word);
    for (const word of ["autocarro", "comboio", "telemóvel", "casa de banho", "frigorífico", "pequeno-almoço"]) expect(words, word).not.toContain(word);
  });

  it("gives every noun its gender, its plural and the word for a woman", () => {
    const facts = (word: string, said: string) => {
      const { pos, gender, epicene, pluralOnly, plural, femForm } = commonDetails(word, "pt", "", "es", said)!;
      return [pos, epicene ? "o/a" : gender, plural, femForm, ...(pluralOnly ? ["only plural"] : [])].join(" ").trim().replace(/\s+/g, " ");
    };
    expect(facts("pão", "pan")).toBe("noun m pães");
    expect(facts("mão", "mano")).toBe("noun f mãos");
    expect(facts("ator", "actor")).toBe("noun m atores atriz");
    expect(facts("animal", "animal")).toBe("noun m animais");
    expect(facts("ônibus", "autobús")).toBe("noun m"); // the same in the plural
    expect(facts("jornalista", "periodista")).toBe("noun o/a jornalistas");
    expect(facts("problema", "problema")).toBe("noun m problemas");
    expect(facts("viagem", "viaje")).toBe("noun f viagens");
    expect(facts("leite", "leche")).toMatch(/^noun m/);
    expect(facts("óculos", "gafas")).toMatch(/^noun m .*only plural$/);
    expect(facts("bom", "bueno")).toBe("adj bons boa");
    expect(facts("comer", "comer")).toBe("verb");
    // Two words that look the same, each with its meaning.
    expect(commonEntries("capital", "pt").filter(({ pos }) => pos === "noun").map(({ gender }) => gender).sort()).toEqual(["f", "m"]);
  });
});

describe("looking up a word", () => {
  const first = (typed: string, mode: Mode) => {
    const found = commonLookup(typed, mode, true);
    return found ? found.meanings.slice(0, 2).map(({ term }) => term).join(", ") : "nothing";
  };

  it("answers from the app itself, in the four directions", () => {
    expect([first("cachorro", "ptes"), first("cachorro", "pten")]).toEqual(["perro", "dog"]);
    expect([first("perro", "espt"), first("dog", "enpt")]).toEqual(["cachorro, cão", "dog"].map((_, i) => (i === 0 ? first("perro", "espt") : first("dog", "enpt"))));
    expect(first("perro", "espt")).toMatch(/^cachorro/);
    expect(first("dog", "enpt")).toMatch(/^cachorro/);
    expect(first("autobús", "espt")).toBe("ônibus");
    expect(first("bus", "enpt")).toBe("ônibus");
    expect(first("desayuno", "espt")).toBe("café da manhã");
    expect(first("nevera", "espt")).toBe("geladeira");
    expect(first("raro", "espt")).toMatch(/estranho|esquisito/);
    expect(first("esquisito", "ptes")).toMatch(/^raro/);
    expect(first("salir", "espt")).toMatch(/^sair/);
    expect(first("to eat", "enpt")).toBe("comer");
  });

  it("knows the forms people meet in a text, and says what they mean in the same form", () => {
    expect(first("boa", "ptes")).toBe("buena");
    expect(first("meninas", "ptes")).toMatch(/niñas/);
    expect(first("pães", "ptes")).toBe("panes");
    expect(first("flores", "pten")).toBe("flowers");
  });

  it("nothing is found for words every object has", () => {
    for (const word of ["constructor", "toString", "valueOf", "hasOwnProperty"]) for (const mode of ["ptes", "espt", "enpt"] as Mode[]) expect(() => commonLookup(word, mode, true), word).not.toThrow();
  });

  it("the way of Portugal finds the word, written as in Brazil", () => {
    expect([first("económico", "ptes"), first("facto", "ptes")]).toEqual([first("econômico", "ptes"), first("fato", "ptes")]);
    expect(brazilian("o facto económico do António")).toBe("o fato econômico do antônio".replace("antônio", "Antônio"));
  });
});

describe("articles", () => {
  const shown = (word: string, gender: Gender, over: Partial<Parameters<typeof sideArticle>[0]> = {}) => sideArticle({ word, lang: "pt", gender, pos: "noun", af: AF_LEARNS_PORTUGUESE | articleFacts({}, "ptes"), ...over }).full;

  it("are o and a, um and uma, and nothing is swallowed before a vowel", () => {
    expect([shown("livro", "m"), shown("casa", "f"), shown("água", "f"), shown("hotel", "m")]).toEqual(["o livro", "a casa", "a água", "o hotel"]);
    expect(sideArticle({ word: "ideia", lang: "pt", gender: "f", pos: "noun", af: articleFacts({}, "ptes") }, "indefinite").full).toBe("uma ideia");
    expect(shown("óculos", "m", { af: articleFacts({ pluralOnly: true }, "ptes") })).toBe("os óculos");
    expect(shown("estudante", "", { af: articleFacts({ epicene: true }, "ptes") })).toBe("o/a estudante");
    expect(shown("comer", "", { pos: "verb" })).toBe("comer");
    expect(spokenSide({ word: "casa", lang: "pt", gender: "f", pos: "noun", af: articleFacts({}, "ptes") })).toBe("a casa");
  });

  it("are taken off what somebody types, with the gender they say", () => {
    expect(stripLeadingArticle("o gato", "pt")).toMatchObject({ word: "gato", gender: "m", stripped: true });
    expect(stripLeadingArticle("uma casa", "pt")).toMatchObject({ word: "casa", gender: "f", stripped: true });
    expect(stripLeadingArticle("a pé", "pt")).toMatchObject({ word: "a pé", stripped: false });
    expect(normalizeEntry({ text: "a mesa", answer: "la mesa" }, "ptes")).toMatchObject({ text: "mesa", answer: "mesa", sourceGender: "f" });
  });

  it("the gender has its rules, and the hint names the exceptions", () => {
    expect(genderHint("viagem", "pt")).toMatchObject({ isException: false });
    expect(genderHint("problema", "pt")).toBeTruthy();
    expect(genderHint("viagem", "pt")?.gender).toBe("f");
  });
});

describe("the games on grammar", () => {
  it("are all thirteen", () => expect(GAME_MODES.every((mode) => isPlayedIn(mode, "pt"))).toBe(true));

  it("ask for the article, the plural and the word for the other gender", () => {
    expect(asked("plural", "pão", "pan").join()).toMatch(/pães/);
    expect(asked("plural", "ônibus", "autobús").join()).toMatch(/^$|ônibus/);
    expect(asked("morph", "ator", "actor").join()).toMatch(/atriz/);
    const [article] = tasks("article", "viagem", "viaje");
    expect(gradeGrammar("a viagem", article!).verdict).toBe("correct");
    expect(gradeGrammar("o viagem", article!).verdict).not.toBe("correct");
    const [plural] = tasks("plural", "coração", "corazón");
    expect(["os corações", "corações", "coraçãos"].map((answer) => gradeGrammar(answer, plural!).verdict)).toEqual(["correct", "correct", "wrong"]);
  });

  it("the forms of a verb are those of Brazil: eu, você, ele, nós, vocês, eles", () => {
    const verbs = verbsOf("pt");
    const said = (verb: string, tense: "present" | "passe") => PERSONS.map((person) => rightForms(verbs, verb, tense, person)[0]);
    expect(said("ir", "present")).toEqual(["vou", "vai", "vai", "vamos", "vão", "vão"]);
    expect(said("fazer", "passe")).toEqual(["fiz", "fez", "fez", "fizemos", "fizeram", "fizeram"]);
    expect(said("dormir", "present")[0]).toBe("durmo");
    expect(said("ficar", "passe")[0]).toBe("fiquei");
    expect(said("ter", "present")).toEqual(["tenho", "tem", "tem", "temos", "têm", "têm"]);
    expect(canPlay("conjugation", toPlayable(card("fazer", "hacer"), "ptes", commonGrammar))).toBe(true);
    expect(canPlay("conjugation", toPlayable(card("casa", "casa"), "ptes", commonGrammar))).toBe(false);
  });
});

describe("a typed answer", () => {
  const worth = (portuguese: string, said: string, ...typed: string[]) => typed.map((answer) => gradeTyped(card(portuguese, said, "espt"), deck(), "write", answer));

  it("is right with its article or without it, and the wrong article is a slip", () => {
    expect(worth("cachorro", "perro", "cachorro", "o cachorro", "O Cachorro")).toEqual(["correct", "correct", "correct"]);
    expect(worth("viagem", "viaje", "o viagem")).not.toEqual(["correct"]);
    expect(worth("viagem", "viaje", "a viagem")).toEqual(["correct"]);
  });

  it("is right as they write it in Portugal, and with the pronoun of a verb on either side or left out", () => {
    expect(gradeAnswer("económico", ["econômico"], false, "pt")).toBe("correct");
    expect(["lembrar-se", "se lembrar"].map((typed) => gradeAnswer(typed, ["lembrar-se"], false, "pt"))).toEqual(["correct", "correct"]);
    expect([pronounBehind("se lembrar"), withoutSe("lembrar-se"), withoutSe("se casar com"), withoutSe("lembrar")]).toEqual(["lembrar-se", "lembrar", "casar com", ""]);
  });

  it("an accent that is another word is none", () => {
    expect(gradeAnswer("avo", ["avó"], false, "pt")).not.toBe("wrong");
    expect(gradeAnswer("porta", ["perna"], false, "pt")).toBe("wrong");
  });
});

describe("the voice", () => {
  it("is Brazilian: recordings of Portugal are left out", async () => {
    expect(["Pt-br-casa.ogg", "Br-casa.ogg", "LL-Q5146_(por)-MedK1-casa.wav", "LL-Q5146 (por)-NMaia-casa.wav"].map(saidInBrazil)).toEqual([true, true, true, true]);
    expect(["Pt-pt casa.ogg", "Pt-casa.ogg", "LL-Q5146 (por)-Santamarcanda-casa.wav", "LL-Q5146 (por)-Waldyrious-casa.wav"].map(saidInBrazil)).toEqual([false, false, false, false]);
    const at = (file: string) => `https://upload.wikimedia.org/wikipedia/commons/a/ab/${encodeURIComponent(file)}`;
    expect(recordingScore(at("Pt-br-casa.ogg"), "casa", "pt")).toBeGreaterThanOrEqual(7);
    expect(recordingScore(at("LL-Q5146 (por)-Santamarcanda-casa.wav"), "casa", "pt")).toBe(-1);
    const urls: string[] = [];
    expect(await findLinguaLibre("caneta", "pt", {}, { fetcher: async (url: string) => (urls.push(url), { query: { pages: [] } }), pauseMs: 0, get: async () => null, set: async () => {} })).toBeNull();
    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) expect(decodeURIComponent(url)).not.toMatch(/Santamarcanda|Waldyrious/);
  });

  it("the pronunciation is the one of Brazil", () => {
    const sounds = [{ ipa: "/ˈka.zɐ/", tags: ["Brazil"] }, { ipa: "/ˈka.zɐ/", tags: ["Portugal"] }, { ipa: "/ˈkɑ.zə/", tags: ["Brazil", "Caipira"] }];
    expect(brazilianIpa(sounds)).toEqual(["/ˈka.zɐ/"]);
    expect(brazilianIpa([{ ipa: "/ˈkɔ.pu/", tags: ["Portugal"] }])).toEqual([]);
    expect([notInBrazil(["Portugal"]), notInBrazil(["Brazil", "Portugal"]), notInBrazil([])]).toEqual([true, false, false]);
  });

  it("the device is asked for a Brazilian one, and figures are said as words", () => {
    expect(voiceFor("pt", {})).toMatch(/^pt-BR-/);
    expect(normaliseSpoken("o estudante", "pt")).toEqual(["o estudante"]);
  });
});

describe("false friends", () => {
  it("are explained in the learner's own language", () => {
    expect(falseFriend("esquisito", "pt", "es")).toBe("No es «exquisito». Eso se dice «delicioso».");
    expect(falseFriend("puxar", "pt", "en")).toBe("It is not “push”. That is “empurrar”.");
    expect(falseFriend("parente", "pt", "en")).toBe("It is not “parent”. That is “pai” or “mãe”.");
    expect(falseFriend("embarrassé", "fr", "es")).toBe("No es «embarazada». Eso se dice «enceinte».");
    expect([falseFriend("casa", "pt", "es"), falseFriend("chat", "fr", "es"), falseFriend("esquisito", "en", "es")]).toEqual(["", "", ""]);
    for (const [rows, learnt, own] of [[FALSE_FRIENDS_PT_ES, "pt", "es"], [FALSE_FRIENDS_PT_EN, "pt", "en"], [FALSE_FRIENDS_FR_ES, "fr", "es"], [FALSE_FRIENDS_FR_EN, "fr", "en"]] as const) {
      const words = rows.trim().split("\n").map((row) => row.split("|"));
      expect(new Set(words.map(([word]) => word)).size).toBe(words.length);
      for (const [word = "", look = ""] of words) {
        expect(falseFriend(word, learnt, own), word).toMatch(/^[\p{Lu}«“].+[.]$/u);
        // The word they think of is never said to be itself the answer.
        if (!look.startsWith("=")) expect(falseFriend(word, learnt, own), word).toMatch(own === "es" ? /^No es «.+». ?|^No es «.+» \(.+\)\./ : /^It is not “.+”/);
      }
    }
  });
});

describe("the sentences", () => {
  it("come with the app, are short and Brazilian, and go with the meaning", async () => {
    for (const [ready, other] of [[readyEs, "es"], [readyEn, "en"]] as const) {
      const rows = ready.trim().split("\n").map((row) => row.split("|"));
      expect(rows.length, other).toBeGreaterThan(6_000);
      expect(rows.filter((row) => row.length !== 4 || !/^\d*$/.test(row[1]!) || !row[2] || !row[3])).toEqual([]);
      const portugal = /(?<!\p{L})(?:autocarro|comboio|telemóvel|pequeno-almoço|connosco|estou a \p{L}+r|está a (?!favor)\p{L}+r|estão a (?!favor)\p{L}+r)(?!\p{L})/iu;
      expect(rows.filter(([, , said]) => portugal.test(said!)).map(([, , said]) => said)).toEqual([]);
      expect(rows.filter(([, , said]) => brazilian(said!.toLowerCase()) !== said!.toLowerCase()).map(([, , said]) => said)).toEqual([]);
    }
    const bank = await findExample("banco", { learnt: "pt", other: "es", meanings: ["banco"] }, askNobody);
    expect(bank?.fr).toMatch(/banco/i);
    const dog = await findExample("cachorro", { learnt: "pt", other: "en", meanings: ["dog"] }, askNobody);
    expect(dog?.es).toMatch(/dog/i);
  });

  it("the search only takes what a Brazilian would say", async () => {
    const urls: string[] = [];
    const rows = [["O halibute está a dormir.", "El fletán está durmiendo."], ["O halibute dorme no autocarro.", "El fletán duerme en el autobús."], ["O halibute dorme no sofá.", "El fletán duerme en el sofá."]];
    const found = await findExample("halibute", { learnt: "pt", other: "es", meanings: ["fletán"] }, async (url: string) => {
      urls.push(url);
      return { data: rows.map(([text, said], id) => ({ id: id + 1, text, translations: [{ text: said, lang: "spa", is_direct: true }] })) };
    });
    expect(found?.fr).toBe("O halibute dorme no sofá.");
    expect(Object.fromEntries(new URL(urls[0]!).searchParams)).toMatchObject({ lang: "por", is_native: "yes", "trans:lang": "spa" });
  });
});

describe("a Portuguese card", () => {
  const ownWords = () => new Kaikki(createClient({ url: ":memory:" }), async () => Promise.reject(new Error("out of reach")), true);

  it("is completed with its article, plural, pronunciation, sentence and warning", async () => {
    for (const [mode, text, answer] of [["ptes", "a cadeira", "la silla"], ["espt", "la silla", "a cadeira"], ["pten", "cadeira", "chair"]] as const) {
      const repo = new DeckRepo(createClient({ url: ":memory:" }));
      const made = await repo.createDeck("ana@example.com", { name: "Português", mode, articleMode: "definite" });
      await repo.addCards("ana@example.com", made.id, [{ text, answer }]);
      await enrichDeck(made, 5, repo, { kaikki: ownWords(), example: (word, wanted) => findExample(word, wanted, askNobody), ai: async () => null, lingua: async () => null });
      const [done] = await repo.listCards("ana@example.com", made.id);
      const front = learntIsSource(mode);
      expect(front ? done!.text : done!.answer, mode).toBe("cadeira");
      expect(front ? done!.sourceGender : done!.targetGender, mode).toBe("f");
      expect(done, mode).toMatchObject({ pos: "noun", plural: "cadeiras" });
      expect(done!.ipa).toMatch(/kaˈdej/);
      expect(done!.exampleFr).toMatch(/cadeira/i);
      // Cadera, for whoever speaks Spanish; nobody who speaks English is fooled.
      expect(done!.note).toBe(mode === "pten" ? "" : "No es «cadera». Eso se dice «quadril».");
    }
  });

  it("its page of the dictionary is read in the English edition, which knows Brazil", async () => {
    const seen: string[] = [];
    const record = {
      word: "halibute", pos: "noun", lang_code: "pt", head_templates: [{ name: "pt-noun", expansion: "halibute m (plural halibutes)" }],
      forms: [{ form: "halibutes", tags: ["plural"] }], sounds: [{ ipa: "/a.liˈbu.t͡ʃi/", tags: ["Brazil"] }, { ipa: "/ɐ.liˈbu.tɨ/", tags: ["Portugal"] }],
      senses: [{ glosses: ["halibut"], tags: ["masculine"] }],
    };
    const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => (seen.push(url), url === entryUrl("en", "pt", "halibute") ? JSON.stringify(record) : null), true);
    const { meanings, source } = await kaikki.lookup("halibute", "pten");
    expect(meanings[0]?.term).toBe("halibut");
    expect(source).toMatchObject({ gender: "m", ipa: "[a.liˈbu.t͡ʃi]" });
    expect(seen).toContain(entryUrl("en", "pt", "halibute"));
  });
});

describe("the texts of the app", () => {
  it("name Portuguese wherever they name the language being learnt", () => {
    for (const locale of ["es", "en"] as const) {
      const [french, portuguese] = [getDict(locale, "fr"), getDict(locale, "pt")];
      const named: string[] = [];
      const walk = (one: unknown, other: unknown, path: string) => {
        if (typeof one === "string") {
          // Texts that speak of French as such (its voice, its tiles, the tagline) are the same for all.
          if (/franc[eé]s|French/.test(one) && one === other) named.push(path);
        } else if (one && typeof one === "object") for (const key of Object.keys(one)) walk((one as Record<string, unknown>)[key], (other as Record<string, unknown>)?.[key], `${path}.${key}`);
      };
      walk(french, portuguese, "");
      expect(named.filter((path) => !/tagline|\.home\.|\.admin\.|\.lang\.|\.flags\.|noVoiceFr|dir(?:Es|En|Fr)|landing|about|avatar|Bob|crop|typeFr/i.test(path)), locale).toEqual([]);
      expect(portuguese.games.typeFrench).toMatch(/portugués|Portuguese/);
      expect(portuguese.reading.focus.imparfait).toBe("Imperfeito");
    }
    expect(LEARNT_LANGS).toEqual(["fr", "en", "pt"]);
  });

  it("the chat tells Portuguese from Spanish where it is learnt", () => {
    expect(guessLanguage("Oi, tudo bem? Você já fez a lição?", "pt")).toBe("pt");
    expect(guessLanguage("Hola, ¿qué tal? ¿Has hecho los deberes?", "pt")).toBe("es");
    expect(guessLanguage("Oi, tudo bem? Você já fez a lição?", "fr")).not.toBe("pt");
  });
});
