import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import list from "../src/data/common-words-en";
import { FALSE_FRIENDS } from "../src/data/false-friends";
import { firstTranslation } from "../src/data/first-translations";
import { englishDetails, englishEntries, englishEntry, englishGrammar, englishLookup } from "../src/lib/common-english";
import { commonDetails, commonLookup } from "../src/lib/common-words";
import { americanToo, asBritish, british } from "../src/lib/english";
import { englishSounds, isBritishRecording, nameOfRecording, saysInEnglish } from "../src/lib/english-sounds";
import { regularVerb } from "../src/lib/english-verbs";
import { falseFriend } from "../src/lib/false-friends";
import { Kaikki, entryUrl } from "../src/lib/kaikki";
import type { Mode } from "../src/lib/lang";

const lines = list.trim().split("\n").map((line) => line.split("|"));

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

describe("the list of common English words", () => {
  it("has well-formed entries", () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    const FORMS = /^(?:[^(),;]+(?:,[^(),;]+)*(?:,\([^(),;]+\))*)?$/;
    for (const fields of lines) {
      const [starred = "", kind = "", forms = "", ipa = "", es = ""] = fields;
      const word = starred.replace(/\*$/, "");
      const terms = es.split(",");
      const isNoun = /^(?:n|u|np)$/.test(kind);
      const parts = forms.split(";");
      const ok =
        fields.length === 5 &&
        /^[\p{L}][\p{L}' .-]*$/u.test(word) &&
        /^(?:n|u|np|v|a|d|p|c|r|i|m|t)$/.test(kind) &&
        (forms === "" || /^(?:n|v)$/.test(kind)) &&
        parts.length <= (kind === "v" ? 2 : 1) &&
        parts.every((part) => FORMS.test(part)) &&
        !seen.has(`${word}|${kind}|${es}`) &&
        // Its own signs, in one style: no American oʊ, and an r only before a vowel… except where only Americans say it.
        /^(?:[ˈˌpbtdkɡfvθðszʃʒhmnŋlrwj ]|aɪ|aʊ|eɪ|ɔɪ|əʊ|oʊ|ɪə|eə|ʊə|[iuɑɔɜ]ː|[iuɪeæʌɒʊəɑɔɚɝ])+$/u.test(ipa) &&
        fields.every((field) => !/\s$|^\s|’|\s\s|[[\]\\^/]/.test(field)) &&
        terms.length >= 1 && terms.length <= 5 && terms.every(Boolean) && new Set(terms).size === terms.length &&
        // Spanish nouns have their gender, and no other word has one.
        terms.every((term) => /\s(?:mf|mp|fp|m|f)$/.test(term) === isNoun);
      if (!ok) wrong.push(fields.join("|"));
      seen.add(`${word}|${kind}|${es}`);
    }
    expect(wrong).toEqual([]);
    expect(lines.length).toBeGreaterThan(6_000);
  });

  it("is in alphabetical order and in British English", () => {
    const words = lines.map(([word = ""]) => word.replace(/\*$/, ""));
    // A star is for what only Americans say: apartment, sidewalk.
    expect(lines.filter(([word = ""]) => !word.endsWith("*") && asBritish(word) !== word).map(([word]) => word)).toEqual([]);
    for (const word of ["colour", "grey", "travel", "programme", "tyre", "autumn", "flat", "lift"]) expect(words).toContain(word);
    for (const word of ["color", "gray", "theater"]) expect(words).not.toContain(word);
  });

  it("says every verb with its past, and no other word", () => {
    // Must and ought have none.
    const without = lines.filter(([, kind, forms]) => kind === "v" && !forms).map(([word]) => word);
    expect(without.length).toBeLessThan(15);
    expect(without).toContain("must");
    const past = (word: string) => englishEntries(word).find(({ pos }) => pos === "verb");
    expect(past("go")).toMatchObject({ past: ["went"], participle: ["gone"] });
    expect(past("be")).toMatchObject({ past: ["was", "were"], participle: ["been"] });
    expect(past("buy")).toMatchObject({ past: ["bought"], participle: ["bought"] });
    // The one to learn, and in brackets what is right as well.
    expect(past("burn")).toMatchObject({ past: ["burnt"], otherPast: ["burned"] });
    expect(past("get")).toMatchObject({ past: ["got"], participle: ["got"], otherParticiple: ["gotten"] });
    expect(past("travel")).toMatchObject({ past: ["travelled"] });
  });
});

describe("looking up a common English word", () => {
  const { kaikki } = dictionary();
  const found = async (typed: string, mode: Mode) => {
    const { word, source, meanings, correctedFrom, unsure } = await kaikki.lookup(typed, mode);
    return [word, source.gender, meanings.slice(0, 2).map(({ term }) => term).join(", "), ...(correctedFrom ? [`for ${correctedFrom}`] : []), ...(unsure ? ["unsure"] : [])];
  };

  it("needs no dictionary, in either direction", async () => {
    expect(await found("dog", "enes")).toEqual(["dog", "", "perro"]);
    expect(await found("perro", "esen")).toEqual(["perro", "m", "dog"]);
    expect(await found("casa", "esen")).toEqual(["casa", "f", "house, home"]);
    expect(await found("understand", "enes")).toEqual(["understand", "", "entender, comprender"]);
    expect(await found("embarazada", "esen")).toEqual(["embarazada", "", "pregnant"]);
  });

  it("takes a word as people type it", async () => {
    expect((await found("The dog", "enes")).slice(0, 3)).toEqual(["dog", "", "perro"]);
    expect((await found("to go", "enes")).slice(0, 3)).toEqual(["go", "", "ir"]);
    expect((await found("Monday", "enes")).slice(0, 3)).toEqual(["Monday", "", "lunes"]);
    expect((await found("monday", "enes")).slice(0, 3)).toEqual(["Monday", "", "lunes"]);
    expect((await found("el árbol", "esen")).slice(0, 3)).toEqual(["árbol", "m", "tree"]);
    expect((await found("arbol", "esen")).slice(0, 3)).toEqual(["árbol", "m", "tree"]);
    expect((await found("consejos", "esen")).slice(0, 3)).toEqual(["consejos", "m", "advice, councils"]);
    expect((await found("acuarela", "esen")).slice(0, 3)).toEqual(["acuarela", "f", "watercolour"]);
    // As Americans write it: the word stays the way it was typed.
    expect((await found("color", "enes")).slice(0, 3)).toEqual(["color", "", "color"]);
  });

  it("knows the words that are two words, and which one was meant", async () => {
    const said = async (typed: string) => (await kaikki.lookup(typed, "enes")).meanings.map(({ term, context }) => `${term} (${context})`);
    expect(await said("book")).toEqual(["libro (a book)", "reservar (to book)"]);
    expect((await said("to book"))[0]).toBe("reservar (to book)");
    // Small letters are the word, a capital is the name.
    expect((await found("polish", "enes"))[2]).toMatch(/^pulir/);
    expect((await found("Polish", "enes"))[2]).toMatch(/^polaco/);
    expect((await found("turkey", "enes"))[2]).toBe("pavo");
    expect((await found("Turkey", "enes"))[2]).toBe("Turquía");
  });

  it("knows a Spanish word also without the one that has to follow it", async () => {
    for (const [typed, english] of [["asistir", "attend"], ["depender", "depend on, rely on"], ["Convertirse", "become, turn into"], ["darse cuenta", "realise, notice"], ["dar un puñetazo", "punch"]] as const) {
      expect((await found(typed, "esen")).slice(0, 3)).toEqual([typed.toLowerCase(), "", english]);
    }
    // Where the list has both, each one comes first for its own word.
    expect((await found("casarse", "esen"))[2]).toBe("get married, marry");
    expect((await found("casarse con", "esen"))[2]).toBe("marry");
    expect((await found("tirar", "esen"))[2]).toBe("throw, throw away");
    expect((await found("tirar de", "esen"))[2]).toBe("pull");
    // Without its last word it is another one.
    expect((await found("dejar de", "esen"))[2]).toBe("stop, give up");
    expect((await found("dejar", "esen"))[2]).not.toMatch(/stop|give up/);
  });

  it("answers a plural with a plural, without the dictionary", async () => {
    for (const [typed, spanish] of [["houses", "casas"], ["children", "niños, hijos"], ["feet", "pies"], ["the books", "libros"], ["beans", "judías"], ["colors", "colores"], ["advice", "consejos, consejo"], ["woods", "bosque, bosques"], ["times", "veces, tiempos"]] as const) {
      expect((await found(typed, "enes"))[2], typed).toBe(spanish);
    }
    for (const [typed, english] of [["casas", "houses, homes"], ["niños", "children, boys"], ["los libros", "books"], ["pies", "feet"], ["exámenes", "exams, tests"], ["examenes", "exams, tests"], ["muebles", "furniture, pieces of furniture"]] as const) {
      expect((await found(typed, "esen"))[2], typed).toBe(english);
    }
    // With the capital of the word, and in the spelling that was typed.
    expect((await found("mondays", "enes")).slice(0, 3)).toEqual(["Mondays", "", "lunes"]);
    expect((await found("Germans", "enes")).slice(0, 3)).toEqual(["Germans", "", "alemanes"]);
    expect((await found("alemanes", "esen")).slice(0, 3)).toEqual(["alemanes", "", "Germans"]);
    expect((await found("colors", "enes"))[0]).toBe("colors");
    // A word of the list comes before the plural of another one.
    expect((await found("glasses", "enes"))[2]).toBe("gafas");
    expect((await found("customs", "enes"))[2]).toBe("aduana");
    // Works and looks are rather forms of the verb, and the British have no plural.
    for (const other of ["works", "looks", "Britishs", "to houses"]) expect(englishLookup(other, "en"), other).toBeNull();
  });

  it("every plural of the list leads to the plural of what its word means", () => {
    const wrong: string[] = [];
    for (const [starred = "", kind, forms = ""] of lines) {
      const plural = forms.split(",")[0]!;
      const word = starred.replace(/\*$/, "");
      if (kind !== "n" || !plural || plural === word || englishEntries(plural).length > 0) continue;
      const [first] = englishEntries(word).filter(({ pos }) => pos === "noun" || pos === "verb");
      const found = englishLookup(plural, "en");
      const right = first?.pos === "noun" ? found?.word === plural && found.meanings.length > 0 : !found;
      if (!right && firstTranslation(plural, "en", "es") === undefined) wrong.push(plural);
    }
    // Names, and curry: the dictionary knows better.
    expect(wrong).toEqual(["Bibles", "Christmas Eves", "Cokes", "curries", "DVDs", "Popes", "whiskies", "World Cups"]);
  });

  it("does not disturb French: the same words lead to their own list there", () => {
    expect(commonLookup("dog", "enfr")?.meanings[0]?.term).toBe("chien");
    expect(commonLookup("perro", "esfr")?.meanings[0]?.term).toBe("chien");
    expect(commonLookup("perro", "esen")?.meanings[0]?.term).toBe("dog");
  });
});

describe("the grammar of an English word", () => {
  it("is found with a shorter meaning on the card, and with a longer one", () => {
    expect(englishEntry("attend", "asistir")).toBe(englishEntry("attend", "asistir a"));
    expect(englishEntry("under", "debajo")?.pos).toBe("prep");
    expect(englishEntry("enter", "entrar a")?.word).toBe("enter");
    expect(englishDetails("asistir", "es", "", "attend")).toMatchObject({ pos: "verb", gender: "" });
    expect(englishGrammar({ text: "attend", answer: "asistir", pos: "verb" }, "enes")?.verb?.past).toEqual(["attended"]);
    expect(englishEntry("stop", "dejar")).toBeUndefined();
    expect(englishEntry("some", "algo")).toBeUndefined();
  });

  it("goes with the meaning on the card", () => {
    expect(englishEntry("book", "libro")).toMatchObject({ pos: "noun", plural: "books" });
    expect(englishEntry("book", "reservar")).toMatchObject({ pos: "verb", past: ["booked"] });
    expect(englishEntry("to book", "")).toMatchObject({ pos: "verb" });
    expect(englishEntry("book", "tomo")).toBeUndefined();
    expect(englishDetails("child", "en", "", "niño")).toMatchObject({ pos: "noun", plural: "children", gender: "" });
    expect(englishDetails("consejo", "es", "", "advice")).toMatchObject({ pos: "noun", gender: "m" });
    expect(commonDetails("child", "en", "", "es", "niño")).toMatchObject({ plural: "children" });
    // For who learns French an English word has no grammar.
    expect(commonDetails("child", "en", "", "fr", "enfant")?.plural).toBe("");
  });

  it("has no plural where nobody uses one", () => {
    expect(englishDetails("advice", "en", "", "consejo")).toMatchObject({ pluralOnly: true, plural: "" });
    expect(englishDetails("trousers", "en", "", "pantalones")).toMatchObject({ pluralOnly: true, plural: "" });
  });

  it("follows the spelling on the card", () => {
    const forms = (text: string, answer: string, pos: string) => englishGrammar({ text, answer, pos }, "enes");
    expect(forms("travel", "viajar", "verb")?.verb).toMatchObject({ past: ["travelled"] });
    expect(forms("color", "color", "noun")).toMatchObject({ word: "color", plural: "colors" });
    expect(forms("colour", "color", "noun")).toMatchObject({ word: "colour", plural: "colours" });
    expect(forms("to go", "ir", "verb")).toMatchObject({ word: "go", noun: false, verb: { past: ["went"], participle: ["gone"] } });
    // Two words: the meaning says which one.
    expect(forms("book", "reservar", "verb")?.verb?.past).toEqual(["booked"]);
    expect(forms("book", "libro", "noun")).toMatchObject({ plural: "books" });
    expect(forms("book", "libro", "noun")?.verb).toBeUndefined();
  });

  it("knows the forms of other verbs only where the rule leaves no doubt", () => {
    const past = (verb: string) => regularVerb(verb)?.past[0] ?? "";
    expect(["walk", "tidy", "sparkle", "enjoy", "grab", "tow", "photocopy"].map(past)).toEqual(["walked", "tidied", "sparkled", "enjoyed", "grabbed", "towed", "photocopied"]);
    // Irregular, or with a last letter that is doubled or not: it does not say.
    expect(["overeat", "rewrite", "undergo", "typeset", "transfer", "outdo", "Google", "log in"].map(past)).toEqual(["", "", "", "", "", "", "", ""]);
    const phrasal = (text: string) => englishGrammar({ text, answer: "x", pos: "verb" }, "enes")?.verb?.past;
    expect(phrasal("take over")).toEqual(["took over"]);
    expect(phrasal("sparkle up")).toEqual(["sparkled up"]);
    expect(phrasal("lie down on")).toBeUndefined();
    expect(phrasal("take advantage")).toBeUndefined();
  });
});

describe("British and American spelling", () => {
  it("are the same word", () => {
    for (const [there, here] of [["gray colors", "grey colours"], ["realize", "realise"], ["organization", "organisation"], ["traveling", "travelling"], ["centered", "centred"], ["neighborhoods", "neighbourhoods"], ["fulfill", "fulfil"], ["analyze", "analyse"], ["favorite", "favourite"], ["jewelry", "jewellery"], ["watercolor", "watercolour"], ["savory", "savoury"], ["toward", "towards"], ["cataloged", "catalogued"], ["axed", "axed"], ["aging", "ageing"]]) {
      expect(british(there!)).toBe(here);
      expect(british(here!)).toBe(here);
    }
    for (const same of ["size", "prize", "seize", "horizon", "controlled", "smiled", "story", "check"]) expect(british(same)).toBe(same);
  });

  it("a word of the dictionary becomes British, unless it is right here too or a name", () => {
    expect([asBritish("gray"), asBritish("Pearl Harbor"), asBritish("computer program"), asBritish("to practise")]).toEqual(["grey", "Pearl Harbor", "computer program", "to practise"]);
  });

  it("the ones that are another word here are only taken as an answer", () => {
    expect([americanToo("tyre"), americanToo("tyres"), americanToo("storeys"), americanToo("story"), americanToo("dog")]).toEqual(["tire", "tires", "stories", "", ""]);
  });
});

describe("how an English word sounds", () => {
  const sound = (ipa: string, tags: string[] = [], extra: Record<string, unknown> = {}) => ({ ipa, tags, ...extra });
  const ipaOf = (word: string, sounds: unknown[], pos = "noun") => englishSounds({ word, pos, sounds }).ipa;

  it("is the British one, in the style of the learner's dictionaries", () => {
    expect(ipaOf("go", [sound("/ɡoʊ/", ["General-American"]), sound("/ɡəʊ/", ["Received-Pronunciation"])], "verb")).toBe("/ɡəʊ/");
    expect(ipaOf("happy", [sound("/ˈhæpi/")])).toBe("/ˈhæpi/");
    expect(ipaOf("dress", [sound("/dɹɛs/")])).toBe("/dres/");
    expect(ipaOf("bird", [sound("/bɝd/", ["US"]), sound("/bɜːd/", ["UK"])])).toBe("/bɜːd/");
    // Said like this in Canada too, and one that is not said here at all.
    expect(ipaOf("women", [sound("/ˈwɪmɪn/", ["Canada", "General-American", "Received-Pronunciation"]), sound("/ˈwʊmən/", ["New-Zealand"])])).toBe("/ˈwɪmɪn/");
    expect(ipaOf("women", [sound("/ˈwʊmən/", ["New-Zealand"]), sound("/ˈwɪmən/", ["Scotland", "UK"])])).toBe("");
    // Nobody but an American said it: as it is.
    expect(ipaOf("sidewalk", [sound("/ˈsaɪdˌwɔk/", ["US"])])).toMatch(/^\/ˈsaɪdwɔk\/$/);
    expect(ipaOf("x", [])).toBe("");
  });

  it("the name of a recording tells what it says and where it is from", () => {
    const url = (name: string) => `https://upload.wikimedia.org/wikipedia/commons/a/a1/${encodeURIComponent(name)}`;
    expect(nameOfRecording(url("En-uk-to go.ogg"))).toMatchObject({ says: "to go", british: true });
    expect(nameOfRecording(url("En-us-house.ogg"))).toMatchObject({ says: "house", british: false });
    expect(nameOfRecording(url("LL-Q1860_(eng)-Vealhurl-use2.wav"))).toMatchObject({ says: "use", british: true });
    expect(nameOfRecording(url("En-us-suspect-verb.ogg"))).toMatchObject({ says: "suspect", kinds: ["verb"] });
    expect(isBritishRecording(url("En-uk-house.ogg"), "house")).toBe(true);
    expect(isBritishRecording(url("En-us-house.ogg"), "house")).toBe(false);
    expect(saysInEnglish(url("En-us-color.ogg"), "colour")).toBe(true);
    expect(saysInEnglish(url("En-us-house.ogg"), "mouse")).toBe(false);
  });
});

describe("false friends", () => {
  it("are one line each, in order, with what it is not and how that is said", () => {
    const rows = FALSE_FRIENDS.trim().split("\n");
    expect(rows.length).toBeGreaterThan(200);
    expect(rows.filter((row) => !/^[^|]+\|(?:=[^|]+|[^|]+\|[^|]+)$/.test(row))).toEqual([]);
    const words = rows.map((row) => row.split("|")[0]!);
    expect(words).toEqual([...new Set(words)].sort((a, b) => a.localeCompare(b, "en")));
  });

  it("say it in one sentence", () => {
    expect(falseFriend("embarrassed", "en", "es")).toBe("No es «embarazada». Eso se dice «pregnant».");
    expect(falseFriend("Embarrassed ", "en", "es")).toBe(falseFriend("embarrassed", "en", "es"));
    expect(falseFriend("house", "en", "es")).toBe("");
    for (const row of FALSE_FRIENDS.trim().split("\n")) expect(falseFriend(row.split("|")[0]!, "en", "es"), row).toMatch(/^[\p{Lu}«].+[.]$/u);
  });

  it("never warn of what the word does mean on a card of our list", () => {
    const clashes = FALSE_FRIENDS.trim().split("\n").flatMap((row) => {
      const [word = "", look = ""] = row.split("|");
      const fake = look.replace(/ \(.+\)$/, "");
      // With a remark in brackets it is about another sense of the same word.
      if (look.startsWith("=") || look !== fake) return [];
      return englishEntries(word).flatMap(({ es }) => es.map(({ term }) => term)).includes(fake) ? [row] : [];
    });
    expect(clashes).toEqual([]);
  });
});

it("a Spanish word that is not in the list is asked of the dictionary too, and its English is British", async () => {
  const page = (word: string, code: string, to: string, others: string[]) => JSON.stringify({ word, lang_code: code, pos: "noun", senses: [{ glosses: ["g"] }], translations: others.map((one) => ({ lang_code: to, word: one })) });
  const { kaikki } = dictionary({
    [entryUrl("es", "es", "cenador")]: page("cenador", "es", "en", ["arbor", "gazebo"]),
    [entryUrl("en", "en", "arbor")]: page("arbor", "en", "es", ["cenador"]),
    [entryUrl("en", "en", "gazebo")]: page("gazebo", "en", "es", ["cenador"]),
  });
  expect((await kaikki.lookup("cenador", "esen")).meanings.map(({ term }) => term)).toEqual(["arbour", "gazebo"]);
});

it("a word that is not in the list is asked of the English dictionary", async () => {
  const page = JSON.stringify({
    word: "gazebo", lang_code: "en", pos: "noun", senses: [{ glosses: ["A roofed structure."] }],
    translations: [{ lang_code: "es", word: "cenador", tags: ["masculine"] }],
    forms: [{ form: "gazebos", tags: ["plural"] }], sounds: [{ ipa: "/ɡəˈziːbəʊ/", tags: ["Received-Pronunciation"] }],
  });
  const { kaikki, asked } = dictionary({ [entryUrl("en", "en", "gazebo")]: page });
  const found = await kaikki.lookup("gazebo", "enes");
  expect([found.word, found.meanings.map(({ term }) => term)]).toEqual(["gazebo", ["cenador"]]);
  expect(asked).toContain(entryUrl("en", "en", "gazebo"));
  expect(await kaikki.details("gazebo", "en", "", "es", "cenador")).toMatchObject({ pos: "noun", plural: "gazebos", ipa: "/ɡəˈziːbəʊ/", gender: "" });
});

it("a plural on a card has the sound of its own page, and never an a", async () => {
  const entry = (word: string, rest: object) => JSON.stringify({ word, lang_code: "en", pos: "noun", ...rest });
  const { kaikki } = dictionary({
    [entryUrl("en", "en", "feet")]: [
      entry("feet", { senses: [{ glosses: ["plural of foot"], form_of: [{ word: "foot" }] }], sounds: [{ ipa: "/ˈfiːt/" }] }),
      entry("feet", { senses: [{ glosses: ["Fact; performance; feat."] }] }),
    ].join("\n"),
    [entryUrl("en", "en", "arms")]: [
      entry("arms", { senses: [{ glosses: ["plural of arm"], form_of: [{ word: "arm" }] }] }),
      entry("arms", { senses: [{ glosses: ["Weaponry."] }], translations: [{ lang_code: "es", word: "arma" }] }),
    ].join("\n"),
  });
  expect(await kaikki.details("feet", "en", "", "es", "pies")).toMatchObject({ pos: "noun", ipa: "/fiːt/", plural: "", pluralOnly: true });
  expect(await kaikki.details("arms", "en", "", "es", "brazos")).toMatchObject({ pos: "noun", plural: "", pluralOnly: true });
  // While it is looked up nothing goes in front of it.
  expect(await kaikki.wordInfo("feet", "en", "", "es", "pies")).toEqual({ gender: "", ipa: "/fiːt/" });
});
