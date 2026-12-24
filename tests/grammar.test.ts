import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import list from "../src/data/common-words";
import { gradeTyped, isGradeable } from "../src/lib/answer-check";
import { VERIFY_VERSION } from "../src/lib/articles";
import { commonDetails, commonGrammar } from "../src/lib/common-words";
import { type Card, type Deck, DeckRepo } from "../src/lib/decks";
import { gradeAnswer } from "../src/lib/grading";
import { type GrammarGame, type GrammarTask, gradeGrammar, grammarTasks } from "../src/lib/grammar";
import { StudyService } from "../src/lib/study";
import { toPlayable } from "../src/lib/study-modes";

/** A checked card of a French → Spanish deck, with the facts the list gives it. */
function card(french: string, spanish: string, over: Partial<Card> = {}): Card {
  const facts = commonDetails(french, "fr", over.pos ?? "", "es", spanish);
  return {
    id: "c", deckId: "d", text: french, answer: spanish, pos: facts?.pos ?? "noun", sourceGender: facts?.gender ?? "", targetGender: "",
    epicene: facts?.epicene ?? false, pluralOnly: facts?.pluralOnly ?? false, hAspire: facts?.hAspire ?? false, verifiedVersion: VERIFY_VERSION, exampleFr: "", ...over,
  } as Card;
}

const tasks = (game: GrammarGame, french: string, spanish: string, over: Partial<Card> = {}) => grammarTasks(game, toPlayable(card(french, spanish, over), "fres", commonGrammar));
const asked = (list: GrammarTask[]) => list.map(({ prompt, solution }) => `${prompt} → ${solution}`);

/** What the answers are worth, in words. */
function worth(task: GrammarTask, answers: string[], strict = false): string[] {
  return answers.map((answer) => {
    const { verdict, articleMissing, noArticle, article, errorKind } = gradeGrammar(answer, task, strict);
    return [verdict, ...(articleMissing ? ["article missing"] : []), ...(noArticle ? ["no article"] : []), ...(article ? [article] : []), ...(errorKind ? [errorKind] : [])].join(" · ");
  });
}

describe("the word of the other gender", () => {
  it("is asked both ways, with an article that shows the gender", () => {
    expect(asked(tasks("morph", "père", "padre"))).toEqual(["le père → la mère"]);
    expect(asked(tasks("morph", "mère", "madre"))).toEqual(["la mère → le père"]);
    expect(asked(tasks("morph", "acteur", "actor"))).toEqual(["un acteur → une actrice"]);
    expect(asked(tasks("morph", "actrice", "actriz"))).toEqual(["une actrice → un acteur"]);
    expect(asked(tasks("morph", "homme", "hombre"))).toEqual(["un homme → une femme"]);
    expect(asked(tasks("morph", "héros", "héroe"))).toEqual(["un héros → une héroïne"]);
    expect(asked(tasks("morph", "fille", "hija"))).toEqual(["la fille → le garçon · le fils"]);
    expect(asked(tasks("morph", "cheval", "caballo"))).toEqual(["le cheval → la jument"]);
  });

  it("asks what changes when the word does not: un élève, une élève", () => {
    const [feminine, masculine] = tasks("morph", "élève", "alumno");
    expect(asked([feminine!, masculine!])).toEqual(["un élève → une élève", "une élève → un élève"]);
    expect(worth(feminine!, ["une élève", "élève", "un élève", "l'élève", "la élève"])).toEqual(["correct", "almost · article missing", "gender", "almost · une", "almost · une"]);
  });

  it("has no article for adjectives, nor for madame", () => {
    const [feminine, masculine] = tasks("morph", "beau", "guapo");
    expect(asked([feminine!, masculine!])).toEqual(["beau → belle", "belle → beau"]);
    expect(worth(feminine!, ["belle", "Belle ", "la belle", "beau", "bele"], true)).toEqual(["correct", "correct", "almost · no article", "wrong", "almost"]);
    expect(asked(tasks("morph", "monsieur", "señor"))).toEqual(["monsieur → madame"]);
    expect(asked(tasks("morph", "rouge", "rojo"))).toEqual([]);
  });

  it("knows what is right as well", () => {
    const [task] = tasks("morph", "professeur", "profesor");
    expect(task!.solution).toBe("la professeure");
    expect(worth(task!, ["la professeure", "la professeur", "une professeure", "professeure", "professeur", "le professeur"])).toEqual(["correct", "correct", "correct", "correct", "almost · article missing", "gender"]);
    const [husband] = tasks("morph", "mari", "marido");
    expect(worth(husband!, ["la femme", "l'épouse", "une épouse", "le femme"])).toEqual(["correct", "correct", "correct", "gender"]);
  });

  it("is only asked when there is a checked answer", () => {
    expect(tasks("morph", "table", "mesa")).toEqual([]);
    expect(tasks("morph", "manger", "comer")).toEqual([]);
    // Not in the list, or another meaning of the word than those in it.
    expect(tasks("morph", "gribouilleur", "garabateador", { pos: "noun", sourceGender: "m" })).toEqual([]);
    expect(commonGrammar(card("livre", "libro"), "fres")).toMatchObject({ gender: "m" });
    expect(commonGrammar(card("livre", "libra"), "fres")).toMatchObject({ gender: "f" });
    expect(commonGrammar(card("livre", "tomo", { pos: "noun", sourceGender: "m" }), "fres")).toMatchObject({ gender: "m" });
    expect(commonGrammar(card("livre", "tomo", { pos: "verb" }), "fres")).toBeNull();
  });
});

describe("the plural", () => {
  it("is asked with its article", () => {
    expect(asked(tasks("plural", "cheval", "caballo"))).toEqual(["le cheval → les chevaux"]);
    expect(asked(tasks("plural", "œil", "ojo"))).toEqual(["l'œil → les yeux"]);
    expect(asked(tasks("plural", "élève", "alumno"))).toEqual(["l'élève → les élèves"]);
    expect(asked(tasks("plural", "journaliste", "periodista"))).toEqual(["le/la journaliste → les journalistes"]);
    expect(asked(tasks("plural", "madame", "señora"))).toEqual(["madame → mesdames"]);
    for (const [french, spanish] of [["faim", "hambre"], ["vacances", "vacaciones"], ["beau", "guapo"], ["manger", "comer"]] as const) expect(tasks("plural", french, spanish)).toEqual([]);
  });

  it("wants the right ending; an accent or a slip elsewhere is almost right", () => {
    const [horses] = tasks("plural", "cheval", "caballo");
    expect(worth(horses!, ["les chevaux", "des chevaux", "chevaux", "les chevals", "le chevaux", "les cheveaux", "le cheval", ""])).toEqual(["correct", "correct", "correct", "wrong", "almost · les", "almost", "wrong", "wrong"]);
    expect(worth(horses!, ["chevaux", "les chevaux"], true)).toEqual(["almost · article missing", "correct"]);
    const [jewels] = tasks("plural", "bijou", "joya");
    expect(worth(jewels!, ["les bijoux", "les bijous", "les bijou"])).toEqual(["correct", "wrong", "wrong"]);
    const [schools] = tasks("plural", "école", "escuela");
    expect(worth(schools!, ["les écoles", "les ecoles", "les école"])).toEqual(["correct", "almost", "wrong"]);
  });

  it("asks for the article where nothing else tells the plural", () => {
    const [arms] = tasks("plural", "bras", "brazo");
    expect(worth(arms!, ["les bras", "bras", "le bras"])).toEqual(["correct", "almost · article missing", "almost · les"]);
  });

  it("takes both spellings, and oe for œ", () => {
    const [most] = tasks("plural", "maximum", "máximo");
    expect(most!.solution).toBe("les maximums");
    expect(worth(most!, ["les maximums", "les maxima"])).toEqual(["correct", "correct"]);
    const [sisters] = tasks("plural", "sœur", "hermana");
    expect(worth(sisters!, ["les sœurs", "les soeurs", "les seurs", "les sœur"])).toEqual(["correct", "correct", "almost", "wrong"]);
    expect(gradeAnswer("la soeur", ["sœur", "la sœur"], true, "fr")).toBe("correct");
  });
});

describe("the article", () => {
  it("is asked for every noun that shows one", () => {
    expect(asked(tasks("article", "école", "escuela"))).toEqual(["____ école → l'école", "____ école → une école"]);
    expect(asked(tasks("article", "héros", "héroe"))).toEqual(["____ héros → le héros", "____ héros → un héros"]);
    expect(asked(tasks("article", "vacances", "vacaciones"))).toEqual(["____ vacances → les vacances"]);
    expect(asked(tasks("article", "élève", "alumno"))).toEqual(["____ élève → l'élève"]);
    for (const [french, spanish] of [["journaliste", "periodista"], ["janvier", "enero"], ["beau", "guapo"], ["manger", "comer"]] as const) expect(tasks("article", french, spanish)).toEqual([]);
    // Not checked yet, or a word the list does not have: the facts of the card decide.
    expect(tasks("article", "école", "escuela", { verifiedVersion: 0 })).toEqual([]);
    expect(asked(tasks("article", "gribouillis", "garabato", { pos: "noun", sourceGender: "m" }))).toEqual(["____ gribouillis → le gribouillis", "____ gribouillis → un gribouillis"]);
  });

  it("tells a wrong gender from another article of the right one", () => {
    const [school, aSchool] = tasks("article", "école", "escuela");
    expect(worth(school!, ["l'", "L’", "l", "l'école", "la", "une", "la école", "le", "un", "les", "école", "x"])).toEqual([
      "correct", "correct", "correct", "correct", "almost · l'", "almost · l'", "almost · l'", "wrong · gender", "wrong · gender", "wrong", "wrong", "wrong",
    ]);
    expect(worth(aSchool!, ["une", "une école", "l'", "un"])).toEqual(["correct", "correct", "almost · une", "wrong · gender"]);
    const [holidays] = tasks("article", "vacances", "vacaciones");
    expect(worth(holidays!, ["les", "des", "la", "les vacances"])).toEqual(["correct", "almost · les", "wrong", "correct"]);
  });
});

describe("the server checks the games on grammar itself", () => {
  const deck = { id: "d", mode: "fres", articleMode: "definite" } as Deck;
  const verdict = (one: Card, game: string, typed: string) => gradeTyped(one, deck, game, typed, commonGrammar(one, deck.mode));

  it("with the same rules, whichever way round it was asked", () => {
    const eleve = card("élève", "alumno");
    expect([verdict(eleve, "morph", "un élève"), verdict(eleve, "morph", "une élève"), verdict(eleve, "morph", "élève"), verdict(eleve, "morph", "école")]).toEqual(["correct", "correct", "almost", "wrong"]);
    const cheval = card("cheval", "caballo");
    expect([verdict(cheval, "plural", "les chevaux"), verdict(cheval, "plural", "les chevals")]).toEqual(["correct", "wrong"]);
    expect([verdict(cheval, "article", "un"), verdict(cheval, "article", "le cheval"), verdict(cheval, "article", "la")]).toEqual(["correct", "correct", "wrong"]);
  });

  it("only where there is something to check", () => {
    const table = card("table", "mesa");
    expect(isGradeable(table, deck, "morph", commonGrammar(table, "fres"))).toBe(false);
    expect(isGradeable(table, deck, "plural", commonGrammar(table, "fres"))).toBe(true);
    expect(verdict(table, "morph", "la table")).toBeNull();
  });

  it("never stores more than the answer is worth", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const study = new StudyService(client, repo);
    const own = await repo.createDeck("a@example.com", { name: "A", mode: "fres", articleMode: "definite", newPerDay: 20 });
    const { ids } = await repo.addCards("a@example.com", own.id, [{ text: "cheval", answer: "caballo", sourceGender: "m", pos: "noun", verifiedVersion: VERIFY_VERSION }]);
    const send = async (typed: string, verdict: "correct" | "almost") =>
      (await study.submitAnswer("a@example.com", { cardId: ids[0]!, game: "plural", verdict, typed, durationMs: 4000 } as Parameters<StudyService["submitAnswer"]>[1])).verdict;
    expect(await send("les chevals", "correct")).toBe("wrong");
    expect(await send("les chevaux", "correct")).toBe("correct");
    // The learner is asked for the article, which the server does not know.
    expect(await send("chevaux", "almost")).toBe("almost");
  });
});

describe("every word of the list", () => {
  it("gives questions with an answer that is right", () => {
    const wrong: string[] = [];
    let count = 0;
    for (const line of list.trim().split("\n")) {
      const [word = "", , , , , es = ""] = line.split("|");
      const spanish = es.split(",")[0]!.replace(/ (?:mf|mp|fp|m|f)$/, "");
      const playable = toPlayable(card(word, spanish), "fres", commonGrammar);
      for (const game of ["article", "morph", "plural"] as const) {
        for (const task of grammarTasks(game, playable)) {
          count++;
          const shown = task.solution.split(" · ");
          const good =
            shown.every((answer) => gradeGrammar(answer, task, true).verdict === "correct") &&
            // What is asked is never its own answer, and nothing is left open in it.
            !shown.includes(task.prompt) && !/undefined|\/|\(|\s\s/.test(task.solution) && !/undefined|\(|\s\s/.test(task.prompt) &&
            (game === "article" || gradeGrammar(task.word, task, true).verdict !== "correct");
          if (!good) wrong.push(`${game}: ${task.prompt} → ${task.solution}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    expect(count).toBeGreaterThan(7000);
  });
});
