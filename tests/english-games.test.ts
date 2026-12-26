import { h } from "preact";
import { render } from "preact-render-to-string";
import { describe, expect, it } from "vitest";
import { FalseFriend } from "../src/components/FalseFriend";
import { WordForms } from "../src/components/WordForms";
import { chatDeckMode } from "../src/components/GroupChat";
import list from "../src/data/common-words-en";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { getDict } from "../src/i18n";
import { gradeTyped, isGradeable } from "../src/lib/answer-check";
import { AF_LEARNS_ENGLISH, VERIFY_VERSION, articleFacts, learntIn, sideArticle, spokenSide } from "../src/lib/articles";
import { commonDetails, commonGrammar } from "../src/lib/common-words";
import type { Card, Deck } from "../src/lib/decks";
import { chatLanguage, contentWords, englishWord, guessLanguage } from "../src/lib/french";
import { GAME_MODES, type GameMode, canPlay, gameFor, isPlayedIn, pickGame } from "../src/lib/games";
import { gradeAnswer } from "../src/lib/grading";
import { type GrammarGame, type GrammarTask, gradeGrammar, grammarTasks } from "../src/lib/grammar";
import { type Mode, defaultArticles, flipMode, learntIsSource, learntLang, modeOf, otherLang } from "../src/lib/lang";
import { buildQuestions, pointsFor } from "../src/lib/quiz";
import { toPlayable } from "../src/lib/study-modes";
import { LEVELS, levelFor } from "../src/lib/xp";

/** A checked card of an English deck, with the facts the list gives it. */
function card(english: string, spanish: string, over: Partial<Card> = {}, mode: Mode = "enes"): Card {
  const facts = commonDetails(english, "en", over.pos ?? "", "es", spanish);
  const own = commonDetails(spanish, "es", facts?.pos ?? "", "en", english);
  const [text, answer] = learntIsSource(mode) ? [english, spanish] : [spanish, english];
  return {
    id: "c", deckId: "d", text, answer, pos: facts?.pos ?? "noun", sourceGender: learntIsSource(mode) ? "" : (own?.gender ?? ""), targetGender: learntIsSource(mode) ? (own?.gender ?? "") : "",
    epicene: false, pluralOnly: facts?.pluralOnly ?? false, hAspire: false, verifiedVersion: VERIFY_VERSION, plural: facts?.plural ?? "", exampleFr: "", ...over,
  } as Card;
}
const deck = (mode: Mode = "enes") => ({ id: "d", mode, articleMode: "none" }) as Deck;
const playable = (english: string, spanish: string, over: Partial<Card> = {}, mode: Mode = "enes") => toPlayable(card(english, spanish, over, mode), mode, commonGrammar);
const tasks = (game: GrammarGame, english: string, spanish: string, over: Partial<Card> = {}) => grammarTasks(game, playable(english, spanish, over));
const asked = (all: GrammarTask[]) => all.map(({ ask, prompt, solution }) => `${ask}: ${prompt} → ${solution}`);
const worth = (task: GrammarTask | undefined, answers: string[]) => answers.map((answer) => gradeGrammar(answer, task!).verdict);

describe("the languages of a deck", () => {
  it("English is learnt from Spanish, in both directions", () => {
    expect([modeOf("en", "es"), flipMode(modeOf("en", "es")), modeOf("fr", "es"), modeOf("fr", "en")]).toEqual(["enes", "esen", "fres", "fren"]);
    expect([learntLang("enes"), learntLang("esen"), learntLang("enfr"), learntLang("fren")]).toEqual(["en", "en", "fr", "fr"]);
    expect([otherLang("enes"), otherLang("esen")]).toEqual(["es", "es"]);
    // English nouns have no gender to learn: their decks show them bare.
    expect([defaultArticles("enes"), defaultArticles("enfr")]).toEqual(["none", "definite"]);
  });
});

describe("the games for English", () => {
  it("are ten of the thirteen: nothing about le, la or the feminine", () => {
    const left = GAME_MODES.filter((mode) => !isPlayedIn(mode, "en"));
    expect(left.sort()).toEqual(["article", "gender", "morph"]);
    expect(GAME_MODES.filter((mode) => mode !== "mix" && isPlayedIn(mode, "en"))).toHaveLength(10);
    expect(GAME_MODES.every((mode) => isPlayedIn(mode, "fr"))).toBe(true);
  });

  it("the smart mix never picks one of those three for an English word", () => {
    const cards = [playable("dog", "perro", { exampleFr: "My dog is black." }), playable("go", "ir"), playable("small", "pequeño"), playable("child", "niño")];
    for (const one of cards) {
      expect(learntIn(one.af)).toBe("en");
      for (const game of ["gender", "article", "morph"] as const) expect(canPlay(game, one)).toBe(false);
      for (const stability of [0, 1, 5, 15, 40, 90]) {
        for (let seed = 0; seed < 25; seed++) {
          const known = { ...one, isNew: false, stability };
          expect(["gender", "article", "morph"]).not.toContain(pickGame(known, String(seed)));
          for (const mode of ["gender", "article", "morph"] as GameMode[]) expect(["gender", "article", "morph"]).not.toContain(gameFor(mode, known, String(seed)));
        }
      }
    }
  });
});

describe("the plural of an English noun", () => {
  it("is asked without any article", () => {
    expect(asked(tasks("plural", "child", "niño"))).toEqual(["plural: child → children"]);
    expect(asked(tasks("plural", "box", "caja"))).toEqual(["plural: box → boxes"]);
    expect(tasks("plural", "advice", "consejo")).toEqual([]);
    expect(tasks("plural", "trousers", "pantalones")).toEqual([]);
    expect(tasks("plural", "go", "ir")).toEqual([]);
  });

  it("takes what is right as well, and no form made by the rule where there is another one", () => {
    const [children] = tasks("plural", "child", "niño");
    expect(worth(children, ["children", "The children", "childs", "childrens", "childen", "child", ""])).toEqual(["correct", "correct", "wrong", "wrong", "almost", "wrong", "wrong"]);
    const [knives] = tasks("plural", "knife", "cuchillo");
    expect(worth(knives, ["knives", "knifes", "kniives"])).toEqual(["correct", "wrong", "almost"]);
    const [cacti] = tasks("plural", "cactus", "cactus");
    expect(worth(cacti, ["cacti", "cactuses"])).toEqual(["correct", "correct"]);
    const [colours] = tasks("plural", "colour", "color");
    expect(worth(colours, ["colours", "colors"])).toEqual(["correct", "correct"]);
  });
});

describe("the past and the participle of an English verb", () => {
  it("are two questions, with a light to before the verb", () => {
    expect(asked(tasks("conjugation", "buy", "comprar"))).toEqual(["past: to buy → bought", "participle: to buy → bought"]);
    expect(asked(tasks("conjugation", "go", "ir"))).toEqual(["past: to go → went", "participle: to go → gone"]);
    expect(asked(tasks("conjugation", "be", "ser"))).toEqual(["past: to be → was · were", "participle: to be → been"]);
    expect(tasks("conjugation", "must", "deber")).toEqual([]);
    expect(tasks("conjugation", "house", "casa")).toEqual([]);
  });

  it("one of was and were is enough, a pronoun may stand before it, and the other form is no slip", () => {
    const [past, participle] = tasks("conjugation", "be", "ser");
    expect(worth(past, ["was", "were", "was, were", "was/were", "I was", "been"])).toEqual(["correct", "correct", "correct", "correct", "correct", "wrong"]);
    expect(worth(participle, ["been", "have been", "to have been", "was"])).toEqual(["correct", "correct", "correct", "wrong"]);
    const [went, gone] = tasks("conjugation", "go", "ir");
    expect(worth(went, ["went", "Went", "gone", "goed", "wentt"])).toEqual(["correct", "correct", "wrong", "wrong", "wrong"]);
    expect(worth(gone, ["gone", "went"])).toEqual(["correct", "wrong"]);
    const [bought] = tasks("conjugation", "buy", "comprar");
    expect(worth(bought, ["bought", "buyed", "bougth", "brought"])).toEqual(["correct", "wrong", "wrong", "almost"]);
  });

  it("British and American forms are both right", () => {
    const [travelled] = tasks("conjugation", "travel", "viajar");
    expect(worth(travelled, ["travelled", "traveled", "trvelled"])).toEqual(["correct", "correct", "almost"]);
    const [burnt] = tasks("conjugation", "burn", "quemar");
    expect(worth(burnt, ["burnt", "burned"])).toEqual(["correct", "correct"]);
    const [, got] = tasks("conjugation", "get", "conseguir");
    expect(worth(got, ["got", "gotten"])).toEqual(["correct", "correct"]);
  });

  it("every form of our list is a right answer to its own question, and the infinitive is none", () => {
    const wrong: string[] = [];
    for (const line of list.trim().split("\n")) {
      const [starred = "", kind = "", forms = "", , meanings = ""] = line.split("|");
      if (kind !== "v" || !forms) continue;
      const word = starred.replace(/\*$/, "");
      const all = tasks("conjugation", word, meanings.split(",")[0]!);
      if (all.length !== 2 && word !== "can") wrong.push(`${word}: ${all.length}`); // could, and no participle
      for (const task of all) {
        for (const right of task.rights) if (gradeGrammar(right.word, task).verdict !== "correct") wrong.push(`${word} → ${right.word}`);
        // To put, to cut: the same word.
        if (!task.rights.some((right) => right.word === word) && gradeGrammar(word, task).verdict !== "wrong") wrong.push(`${word} itself`);
      }
    }
    expect(wrong).toEqual([]);
  }, 20_000);
});

describe("typed answers on an English card", () => {
  it("to go and go, a dog and dog, colour and color", () => {
    const go = card("go", "ir", {}, "esen");
    const typed = (one: Card, text: string, mode: Mode = "esen", game = "write") => gradeTyped(one, deck(mode), game, text, commonGrammar(one, mode));
    expect(["go", "to go", "Go", "goo"].map((text) => typed(go, text))).toEqual(["correct", "correct", "correct", "wrong"]);
    const dog = card("dog", "perro", {}, "esen");
    expect(["dog", "the dog", "a dog"].map((text) => typed(dog, text))).toEqual(["correct", "correct", "correct"]);
    const colour = card("colour", "color", {}, "esen");
    expect(["colour", "color", "coulour"].map((text) => typed(colour, text))).toEqual(["correct", "correct", "almost"]);
    // The other way round the answer is the Spanish word.
    expect(typed(card("dog", "perro"), "el perro", "enes")).toBe("correct");
    expect(typed(card("dog", "perro"), "the dog", "enes")).toBe("wrong");
  });

  it("are checked again on the server in the games on grammar", () => {
    const buy = card("buy", "comprar");
    const grammar = commonGrammar(buy, "enes");
    expect(isGradeable(buy, deck(), "conjugation", grammar)).toBe(true);
    expect(gradeTyped(buy, deck(), "conjugation", "bought", grammar)).toBe("correct");
    expect(gradeTyped(buy, deck(), "conjugation", "buyed", grammar)).toBe("wrong");
    expect(isGradeable(buy, deck(), "article", grammar)).toBe(false);
    expect(isGradeable(buy, deck(), "morph", grammar)).toBe(false);
  });

  it("American words that are another word in Britain", () => {
    expect(gradeAnswer("tire", ["tyre"], false, "en")).toBe("correct");
    expect(gradeAnswer("tyre", ["tire"], false, "en")).not.toBe("correct");
    expect(gradeAnswer("story", ["storey"], false, "en")).toBe("correct");
  });
});

describe("how an English card looks and sounds", () => {
  const side = (one: Card, mode: Mode = "enes") => ({ word: learntIsSource(mode) ? one.text : one.answer, lang: "en" as const, gender: "" as const, pos: one.pos, af: articleFacts(one, mode) });

  it("a verb has its to in front, a noun nothing in a deck without articles", () => {
    expect(articleFacts(card("go", "ir"), "enes") & AF_LEARNS_ENGLISH).toBe(AF_LEARNS_ENGLISH);
    expect(sideArticle(side(card("go", "ir")), "none")).toMatchObject({ article: "to", word: "go", full: "to go" });
    expect(sideArticle(side(card("dog", "perro")), "none")).toMatchObject({ article: "", full: "dog" });
    expect(sideArticle(side(card("must", "deber")), "none").article).toBe("");
    expect(sideArticle(side(card("small", "pequeño")), "none").article).toBe("");
    // For who learns French, "to eat" is typed in the card itself.
    expect(articleFacts(card("aller", "to go"), "fren") & AF_LEARNS_ENGLISH).toBe(0);
    // The word alone is said: the recording is of "go".
    expect(spokenSide(side(card("dog", "perro")), "none")).toBe("dog");
  });

  it("shows the plural, or the past and the participle", () => {
    const go = render(h(WordForms, { verb: commonGrammar(card("go", "ir"), "enes")!.verb, labels: es.forms }));
    expect(go.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).toBe(`${es.forms.past} went ${es.forms.participle} gone`);
    const child = render(h(WordForms, { plural: "children", labels: es.forms }));
    expect(child).toContain("children");
    expect(child).toContain(es.forms.plural);
    expect(render(h(WordForms, { plural: "", labels: es.forms }))).toBe("");
  });

  it("warns of a false friend with its title and its reason", () => {
    const html = render(h(FalseFriend, { note: "No es «embarazada». Eso se dice «pregnant».", label: es.card.falseFriend }));
    expect(html).toContain('class="false-friend"');
    expect(html).toContain("<strong>Falso amigo</strong>");
    expect(html).toContain("<svg");
  });
});

describe("tests and live games in English", () => {
  const words = [["dog", "perro"], ["go", "ir"], ["child", "niño"], ["house", "casa"], ["colour", "color"], ["small", "pequeño"]] as const;

  it("ask in Spanish and are answered in English", () => {
    const cards = words.map(([english, spanish], i) => ({ ...card(english, spanish, {}, "esen"), id: `c${i}` }));
    const questions = buildQuestions(cards, deck("esen"), 6, "choice")!;
    expect(questions).toHaveLength(6);
    for (const q of questions) {
      expect([q.lang, q.learnt]).toEqual(["es", "en"]);
      expect(q.options).toContain(q.answer);
      expect(pointsFor(q, q.answer)).toBe(1);
    }
    expect(questions.find((q) => q.prompt === "ir")!.answer).toBe("to go");
    const typed = buildQuestions(cards, deck("esen"), 6, "write")!;
    const of = (prompt: string) => typed.find((q) => q.prompt === prompt)!;
    expect([pointsFor(of("ir"), "go"), pointsFor(of("ir"), "to go"), pointsFor(of("color"), "color"), pointsFor(of("casa"), "maison")]).toEqual([1, 1, 1, 0]);
  });
});

describe("the levels of each language", () => {
  it("have the same steps and their own names", () => {
    expect(levelFor(1200).name).toBe("Voyageur");
    expect(levelFor(1200, "en").name).toBe("Traveller");
    for (const { fr, en: english } of LEVELS) expect(fr.length * english.length).toBeGreaterThan(0);
    expect(new Set(LEVELS.map((level) => level.en)).size).toBe(LEVELS.length);
  });
});

describe("the chat of an English class", () => {
  it("takes a message for English or Spanish, never for French", () => {
    expect(guessLanguage("Come on", "en")).not.toBe("fr");
    expect(chatLanguage("Come on!", "en")).toBe("en");
    expect(chatLanguage("ok", "en")).toBe("en");
    expect(chatLanguage("ok")).toBe("fr");
    expect(chatLanguage("¿Qué tal estáis todos?", "en")).toBe("es");
    expect(chatLanguage("The train is late again", "en")).toBe("en");
  });

  it("knows which word of the dictionary one is", () => {
    expect([englishWord("teacher's"), englishWord("don't"), englishWord("i'm"), englishWord("o'clock"), englishWord("dogs")]).toEqual(["teacher", "", "", "o'clock", "dogs"]);
    expect(contentWords("The teacher's dogs don't bark", "en")).toEqual(["the", "teacher", "dogs", "bark"]);
  });

  it("a new deck from the chat is for English", () => {
    expect(chatDeckMode("es", null, "en")).toBe("enes");
    expect(chatDeckMode("es", null)).toBe("fres");
    expect(chatDeckMode("en", null)).toBe("fren");
    expect(learntLang(chatDeckMode("es", "esfr", "en"))).toBe("en");
  });
});

describe("the texts for English", () => {
  it("never name French, its genders or its articles", () => {
    const walk = (value: unknown, path = ""): [string, string][] =>
      typeof value === "string" ? [[path, value]] : value && typeof value === "object" ? Object.entries(value).flatMap(([key, one]) => walk(one, path ? `${path}.${key}` : key)) : [];
    for (const locale of ["es", "en"] as const) {
      const french = new Map(walk(getDict(locale, "fr")));
      const english = walk(getDict(locale, "en"));
      expect(english.map(([path]) => path)).toEqual([...french.keys()]);
      const changed = english.filter(([path, text]) => french.get(path) !== text);
      expect(changed.length).toBeGreaterThan(10);
      // Whatever was changed for English no longer says French.
      expect(changed.filter(([, text]) => /franc[eé]s|french|français/i.test(text))).toEqual([]);
      // The same placeholders in both.
      const holes = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort().join();
      expect(changed.filter(([path, text]) => holes(text) !== holes(french.get(path)!))).toEqual([]);
    }
    expect(getDict("es")).toBe(es);
    expect(getDict("en")).toBe(en);
  });
});
