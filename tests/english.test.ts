import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { articleFor, articleParts, genderTag, withArticle } from "../src/lib/articles";
import { gradeAnswer } from "../src/lib/grading";
import { Kaikki, entryUrl, posHint, recordingScore } from "../src/lib/kaikki";
import { MODES, flipMode, isLang, isMode, learntIsSource, learntLang, modeOf, otherLang, MODE_LANGS } from "../src/lib/lang";
import { wordVariants } from "../src/lib/lingualibre";
import { guessLanguage } from "../src/lib/french";
import { normaliseSpoken } from "../src/lib/spoken";
import { pickVoice } from "../src/lib/speech";
import { candidatesIn } from "../src/lib/tatoeba";
import { buildSsml, isTtsLang, voiceFor } from "../src/lib/tts";
import { buildEnrichment, sides } from "../src/lib/enrich";
import { parseEntries } from "../src/lib/quickadd";
import { matchesCard } from "../src/lib/card-search";
import { commonGrammar } from "../src/lib/common-words";
import { toPlayable } from "../src/lib/study-modes";
import type { Card } from "../src/lib/decks";

describe("mode helpers", () => {
  it("knows both directions of French and of Portuguese with Spanish and with English, and of English with Spanish", () => {
    expect([...MODES].sort()).toEqual(["enes", "enfr", "enpt", "esen", "esfr", "espt", "fren", "fres", "pten", "ptes"]);
    for (const mode of MODES) {
      expect(isMode(mode)).toBe(true);
      const { source, target } = MODE_LANGS[mode];
      expect([source, target]).toContain(/fr/.test(mode) ? "fr" : /pt/.test(mode) ? "pt" : "en");
      expect(modeOf(learntLang(mode), otherLang(mode))).toBe(learntIsSource(mode) ? mode : flipMode(mode));
    }
    expect(isMode("frfr")).toBe(false);
    expect(isLang("en")).toBe(true);
  });

  it("finds the learner's language and the side of the one being learnt", () => {
    expect(otherLang("esfr")).toBe("es");
    expect(otherLang("fres")).toBe("es");
    expect(otherLang("enfr")).toBe("en");
    expect(otherLang("fren")).toBe("en");
    expect(learntIsSource("fren")).toBe(true);
    expect(learntIsSource("fres")).toBe(true);
    expect(learntIsSource("enfr")).toBe(false);
    expect(learntIsSource("esfr")).toBe(false);
    expect([otherLang("enes"), learntIsSource("enes"), otherLang("esen"), learntIsSource("esen")]).toEqual(["es", true, "es", false]);
  });
});

describe("English articles", () => {
  it("uses the / a / an without any gender", () => {
    expect(articleFor("dog", "en", "", "definite")).toBe("the");
    expect(articleFor("dog", "en", "", "indefinite")).toBe("a");
    expect(articleFor("apple", "en", "", "indefinite")).toBe("an");
    expect(articleFor("hour", "en", "", "indefinite")).toBe("an");
    expect(articleFor("university", "en", "", "indefinite")).toBe("a");
    expect(articleFor("dog", "en", "", "none")).toBe("");
    expect(withArticle("apple", "en", "", "indefinite")).toBe("an apple");
    expect(withArticle("dog", "en", "", "definite")).toBe("the dog");
    expect(articleParts("dog", "en", "", "definite")).toEqual({ article: "the", joiner: " ", word: "dog" });
    expect(genderTag("apple", "en", "", "definite")).toBe("");
  });

  it("leaves French and Spanish alone", () => {
    expect(withArticle("eau", "fr", "f", "definite")).toBe("l'eau");
    expect(withArticle("agua", "es", "f", "definite")).toBe("el agua");
    expect(articleFor("chat", "fr", "", "definite")).toBe("");
  });
});

describe("grading with English articles", () => {
  it("accepts the answer with or without its article", () => {
    expect(gradeAnswer("dog", ["the dog"], false, "en")).toBe("correct");
    expect(gradeAnswer("the dog", ["dog"], false, "en")).toBe("correct");
    expect(gradeAnswer("a dog", ["the dog"], false, "en")).toBe("correct");
    expect(gradeAnswer("an apple", ["an apple"], false, "en")).toBe("correct");
    expect(gradeAnswer("apple", ["an apple"], false, "en")).toBe("correct");
  });

  it("never gives a gender verdict for English", () => {
    for (const typed of ["the dog", "a dog", "dog"]) {
      expect(gradeAnswer(typed, ["a dog"], false, "en")).not.toBe("gender");
    }
  });

  it("asks for the article when required, and keeps typo tolerance", () => {
    expect(gradeAnswer("dog", ["the dog"], true, "en")).toBe("almost");
    expect(gradeAnswer("the dog", ["the dog"], true, "en")).toBe("correct");
    expect(gradeAnswer("the dgo", ["the dog"], false, "en")).toBe("wrong");
    expect(gradeAnswer("understnd", ["understand"], false, "en")).toBe("almost");
    expect(gradeAnswer("cafe", ["café"], false, "en")).toBe("almost");
    expect(gradeAnswer("cat", ["dog"], false, "en")).toBe("wrong");
  });

  it("does not eat the start of words that begin with an article letter", () => {
    expect(gradeAnswer("apple", ["apple"], false, "en")).toBe("correct");
    expect(gradeAnswer("theory", ["theory"], false, "en")).toBe("correct");
    expect(gradeAnswer("theory", ["the ory"], false, "en")).not.toBe("correct");
  });

  it("still grades Spanish and French with their genders", () => {
    expect(gradeAnswer("la chat", ["le chat"])).toBe("gender");
    expect(gradeAnswer("el gato", ["el gato"])).toBe("correct");
    expect(gradeAnswer("gato", ["el gato"], true)).toBe("almost");
    // "a" is a preposition in Spanish and a verb in French, never an article there.
    expect(gradeAnswer("menudo", ["a menudo"])).not.toBe("correct");
    expect(gradeAnswer("a menudo", ["a menudo"])).toBe("correct");
  });
});

// -- kaikki -----------------------------------------------------------------

const rec = (obj: Record<string, unknown>) => JSON.stringify(obj);

function fakeData(): Record<string, string> {
  return {
    // en.wiktionary, French entry "comprendre": glosses in English (the first one is NOT the right one).
    [entryUrl("en", "fr", "comprendre")]: rec({
      word: "comprendre",
      pos: "verb",
      senses: [{ glosses: ["to include"] }, { glosses: ["to comprise"] }, { glosses: ["to understand"] }],
      sounds: [{ ipa: "/kɔ̃.pʁɑ̃dʁ/" }],
    }),
    // fr.wiktionary, French entry: English translations.
    [entryUrl("fr", "fr", "comprendre")]: rec({
      word: "comprendre",
      pos: "verb",
      senses: [{ glosses: ["Contenir"], sense_index: "1" }],
      translations: [
        { word: "include", lang_code: "en", sense: "Contenir" },
        { word: "understand", lang_code: "en", sense: "Saisir" },
      ],
    }),
    // en.wiktionary, English entries: translations back to French.
    [entryUrl("en", "en", "understand")]: rec({
      word: "understand",
      pos: "verb",
      senses: [{ glosses: ["to comprehend"] }],
      translations: [
        { word: "comprendre", lang_code: "fr", sense: "comprehend" },
        { word: "piger", lang_code: "fr", sense: "comprehend" },
      ],
    }),
    [entryUrl("en", "en", "include")]: rec({
      word: "include",
      pos: "verb",
      senses: [{ glosses: ["to contain"] }],
      translations: [{ word: "inclure", lang_code: "fr", sense: "contain" }],
    }),
    // fr.wiktionary, English entry "dog": French glosses (enfr).
    [entryUrl("fr", "en", "dog")]: rec({
      word: "dog",
      pos: "noun",
      senses: [{ glosses: ["Chien"] }],
      tags: ["masculine"],
    }),
    [entryUrl("en", "en", "dog")]: rec({
      word: "dog",
      pos: "noun",
      senses: [{ glosses: ["a canine"] }],
      translations: [{ word: "chien", lang_code: "fr", sense: "canine" }],
      forms: [{ form: "dogs", tags: ["plural"] }],
      tags: ["masculine"],
    }),
  };
}

function setup() {
  const data = fakeData();
  const calls: string[] = [];
  const kaikki = new Kaikki(createClient({ url: ":memory:" }), async (url) => {
    calls.push(url);
    return data[url] ?? null;
  });
  return { kaikki, calls };
}

describe("kaikki English sections", () => {
  it("builds the English edition and English-entry URLs", () => {
    expect(entryUrl("en", "fr", "comprendre")).toBe(
      "https://kaikki.org/dictionary/French/meaning/c/co/comprendre.jsonl",
    );
    expect(entryUrl("en", "en", "understand")).toBe(
      "https://kaikki.org/dictionary/English/meaning/u/un/understand.jsonl",
    );
    expect(entryUrl("en", "es", "perro")).toBe("https://kaikki.org/dictionary/Spanish/meaning/p/pe/perro.jsonl");
    expect(entryUrl("fr", "en", "understand")).toBe(
      "https://kaikki.org/frwiktionary/Anglais/meaning/u/un/understand.jsonl",
    );
    expect(decodeURIComponent(entryUrl("es", "en", "dog"))).toBe(
      "https://kaikki.org/eswiktionary/Inglés/meaning/d/do/dog.jsonl",
    );
  });

  it("ranks the back-translated meaning first: fren comprendre → understand", async () => {
    const { kaikki } = setup();
    const meanings = await kaikki.meanings("comprendre", "fren");
    expect(meanings[0].term).toBe("understand");
    expect(meanings[0].verified).toBe(true);
    const terms = meanings.map((m) => m.term);
    expect(terms).toContain("include");
    expect(terms).not.toContain("to understand");
    expect(meanings.find((m) => m.term === "include")?.verified).toBe(false);
  });

  it("looks up English → French through the French edition and en.wiktionary translations", async () => {
    const { kaikki } = setup();
    const meanings = await kaikki.meanings("dog", "enfr");
    expect(meanings.map((m) => m.term)).toContain("chien");
    expect(meanings.map((m) => m.term)).toContain("Chien".toLowerCase());
  });

  it("gives English words no gender but keeps plural and IPA data", async () => {
    const { kaikki } = setup();
    const details = await kaikki.details("dog", "en", "", "fr");
    expect(details.gender).toBe("");
    expect(details.pos).toBe("noun");
    expect(details.plural).toBe("dogs");
    const info = await kaikki.wordInfo("dog", "en", "", "fr");
    expect(info.gender).toBe("");
  });

  it("lookup of a French word reports no gender problems and uses the English target", async () => {
    const { kaikki } = setup();
    const result = await kaikki.lookup("comprendre", "fren");
    expect(result.meanings[0].term).toBe("understand");
    expect(result.source.ipa).toBe("[kɔ̃.pʁɑ̃dʁ]");
  });

  it("scores English recordings and rejects them for French", () => {
    expect(recordingScore("https://upload.wikimedia.org/x/LL-Q1860_(eng)-Speaker-dog.wav.mp3", "dog", "en")).toBeGreaterThanOrEqual(7);
    expect(recordingScore("https://upload.wikimedia.org/x/En-us-dog.ogg", "dog", "en")).toBeGreaterThanOrEqual(5);
    expect(recordingScore("https://upload.wikimedia.org/x/En-us-dog.ogg", "dog", "fr")).toBe(-1);
    expect(recordingScore("https://upload.wikimedia.org/x/Fr-chien.ogg", "chien", "en")).toBe(-1);
    expect(recordingScore("https://upload.wikimedia.org/x/Fr-chien.ogg", "chien", "fr")).toBeGreaterThanOrEqual(7);
  });

  it("hints verbs from an English infinitive", () => {
    expect(posHint("", "to understand", "en")).toBe("verb");
    expect(posHint("", "understand", "en")).toBe("");
    expect(posHint("m", "dog", "en")).toBe("noun");
    expect(posHint("", "hablar")).toBe("verb");
  });
});

describe("Tatoeba French–English", () => {
  const data = {
    data: [
      {
        id: 1,
        text: "Le chat dort sur le canapé.",
        translations: [{ text: "El gato duerme en el sofá.", lang: "spa" }, { text: "The cat sleeps on the sofa.", lang: "eng" }],
      },
    ],
  };

  it("picks the translation of the requested language", () => {
    expect(candidatesIn(data, "chat", "eng")).toEqual([{ id: 1, fr: "Le chat dort sur le canapé.", to: ["The cat sleeps on the sofa."] }]);
    expect(candidatesIn(data, "chat", "spa")[0]?.to).toEqual(["El gato duerme en el sofá."]);
    const onlySpanish = { data: [{ id: 2, text: "Le chat dort.", translations: [{ text: "El gato duerme.", lang: "spa" }] }] };
    expect(candidatesIn(onlySpanish, "chat", "eng")).toEqual([]);
  });
});

describe("speech and TTS for English", () => {
  it("accepts en for the server voice, with its own voice variable", () => {
    expect(isTtsLang("en")).toBe(true);
    expect(isTtsLang("de")).toBe(false);
    expect(voiceFor("en", {})).toBe("en-GB-SoniaNeural");
    expect(voiceFor("en", { AZURE_TTS_VOICE_EN: "en-US-JennyNeural", AZURE_TTS_VOICE_ES: "x" })).toBe("en-US-JennyNeural");
    expect(voiceFor("es", { AZURE_TTS_VOICE_EN: "en-US-JennyNeural" })).toBe("es-ES-ElviraNeural");
    expect(buildSsml("dog", "en", "en-GB-SoniaNeural")).toContain("xml:lang='en-GB'");
  });

  it("picks only English voices for en", () => {
    const voices = [
      { lang: "fr-FR", name: "Hortense" },
      { lang: "en-US", name: "David" },
      { lang: "en-GB", name: "Hazel", localService: true },
    ];
    expect(pickVoice(voices, "en")?.name).toBe("Hazel");
    expect(pickVoice([{ lang: "fr-FR" }], "en")).toBeUndefined();
  });

  it("cleans English card text", () => {
    expect(normaliseSpoken("the dog / a dog", "en")).toEqual(["the dog", "a dog"]);
    expect(normaliseSpoken("cat or dog", "en")).toEqual(["cat", "dog"]);
    expect(normaliseSpoken("Dr. Smith", "en")).toEqual(["doctor Smith"]);
    expect(normaliseSpoken("the 2nd & 3rd", "en", { sentence: true })).toEqual(["the second and third"]);
    expect(normaliseSpoken("50%", "en")).toEqual(["50 percent"]);
  });
});

describe("English in other helpers", () => {
  it("builds Lingua Libre variants without English articles and plurals", () => {
    expect(wordVariants("the dog", "en")).toContain("dog");
    // "Box" is no recording of "boxes".
    expect(wordVariants("boxes", "en", { lemma: "box", guessSingular: true })).toEqual(["boxes"]);
  });

  it("guesses English text", () => {
    expect(guessLanguage("This is what you have with the dog")).toBe("en");
    expect(guessLanguage("Je ne sais pas où est la gare")).toBe("fr");
  });

  it("parses English quick-add pairs", () => {
    expect(parseEntries("the dog = le chien", "en", "fr")).toEqual([
      { word: "dog", gender: "", translation: "chien", translationGender: "m" },
    ]);
    expect(parseEntries("le chien = the dog", "fr", "en")).toEqual([
      { word: "chien", gender: "m", translation: "dog", translationGender: "" },
    ]);
  });

  it("searches cards ignoring an English article", () => {
    expect(matchesCard({ text: "chien", answer: "the dog" }, "dog")).toBe(true);
    expect(matchesCard({ text: "chien", answer: "dog" }, "a dog")).toBe(true);
  });
});

// -- enrichment --------------------------------------------------------------

function card(over: Partial<Card>): Card {
  return {
    id: "c1",
    deckId: "d1",
    text: "",
    answer: "",
    sourceGender: "",
    targetGender: "",
    pos: "",
    femForm: "",
    exampleFr: "",
    exampleEs: "",
    audioUrl: "",
    audioUrlEs: "",
    fsrs: null,
    ...over,
  } as unknown as Card;
}

describe("enrichment and games on French–English decks", () => {
  it("finds the French and English sides in both directions", () => {
    const fren = sides(card({ text: "chien", answer: "dog" }), { mode: "fren" });
    expect(fren).toMatchObject({ other: "en", fr: "chien", es: "dog", frGenderKey: "sourceGender" });
    const enfr = sides(card({ text: "dog", answer: "chien" }), { mode: "enfr" });
    expect(enfr).toMatchObject({ other: "en", fr: "chien", es: "dog", frGenderKey: "targetGender" });
    expect(sides(card({ text: "gato", answer: "chat" }), { mode: "esfr" }).other).toBe("es");
  });

  it("enriches with English details, an English example and no English gender", async () => {
    const calls: unknown[][] = [];
    const patch = await buildEnrichment(card({ text: "chien", answer: "dog" }), { mode: "fren" }, {
      kaikki: {
        details: async (word: string, lang: string, hint?: string, other?: string) => {
          calls.push([word, lang, hint, other]);
          return lang === "fr"
            ? { gender: "m", ipa: "", pos: "noun", plural: "chiens", femForm: "chienne", audioUrl: "", lemma: "" }
            : { gender: "", ipa: "", pos: "noun", plural: "dogs", femForm: "", audioUrl: "", lemma: "" };
        },
      },
      example: async (_word, { other }) => ({ fr: "Le chien dort.", es: `[${other}] The dog sleeps.`, source: "tatoeba" as const }),
      ai: async () => null,
      lingua: async (word, lang) => ({ url: `https://upload.wikimedia.org/${lang}/${word}.mp3`, credit: "" }),
    });
    expect(patch.sourceGender).toBe("m");
    expect(patch.targetGender).toBeUndefined();
    expect(patch.audioUrl).toContain("/fr/chien");
    expect(patch.audioUrlEs).toContain("/en/dog");
    expect(patch.exampleEs).toBe("[en] The dog sleeps.");
    expect(calls).toContainEqual(["dog", "en", "", "fr"]);
  });

  it("takes the French side for the French-only games", () => {
    const fren = toPlayable(card({ text: "chien", answer: "dog", sourceGender: "m" }), "fren", commonGrammar);
    expect(fren).toMatchObject({ french: "chien", frenchGender: "m", grammar: { partners: ["chienne"], plural: "chiens" } });
    const enfr = toPlayable(card({ text: "dog", answer: "chien", targetGender: "m" }), "enfr", commonGrammar);
    expect(enfr).toMatchObject({ french: "chien", frenchGender: "m", grammar: { partners: ["chienne"], plural: "chiens" } });
  });
});
