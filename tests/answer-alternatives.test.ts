import { describe, expect, it } from "vitest";
import { type Card, type Deck } from "../src/lib/decks";
import { acceptedFor, gradeTyped, sideShowsArticle, typedForms } from "../src/lib/answer-check";
import { answerAlternatives } from "../src/lib/feedback-copy";
import { acceptedAnswers, gradeAnswer } from "../src/lib/grading";

describe("acceptedAnswers", () => {
  it("splits lists and a final connector", () => {
    expect(acceptedAnswers("con, en colaboración con, en compañía de o junto con", "es")).toEqual([
      "con",
      "en colaboración con",
      "en compañía de",
      "junto con",
    ]);
    expect(acceptedAnswers("en compañía de o junto con", "es")).toEqual(["en compañía de", "junto con"]);
    expect(acceptedAnswers("with or without; by / via | per", "en")).toEqual(["with", "without", "by", "via", "per"]);
    expect(acceptedAnswers("avec ou sans", "fr")).toEqual(["avec", "sans"]);
  });

  it("keeps single expressions whole", () => {
    expect(acceptedAnswers("o sea", "es")).toEqual(["o sea"]);
    expect(acceptedAnswers("u otro", "es")).toEqual(["u otro"]);
    expect(acceptedAnswers("or else", "en")).toEqual(["or else"]);
    expect(acceptedAnswers("ou bien", "fr")).toEqual(["ou bien"]);
    expect(acceptedAnswers("pomme de terre", "fr")).toEqual(["pomme de terre"]);
    expect(acceptedAnswers("es decir, o sea", "es")).toEqual(["es decir", "o sea"]);
  });

  it("drops notes and trailing punctuation, trims and dedupes", () => {
    expect(acceptedAnswers("usted (formal), tú (fam.). ; Usted", "es")).toEqual(["usted", "tú"]);
  });
});

const deck = { mode: "esfr", articleMode: "definite" } as unknown as Deck;
const fresDeck = { mode: "fres", articleMode: "definite" } as unknown as Deck;
const card = (over: Partial<Card>): Card =>
  ({ text: "avec", answer: "con, en colaboración con, en compañía de o junto con", pos: "prep", sourceGender: "", targetGender: "", femForm: "", ...over }) as Card;

describe("alternative answers", () => {
  const avec = card({ text: "con, en colaboración con, en compañía de o junto con", answer: "avec" });
  const avecRev = card({});
  it("accepts any alternative on the server and the client", () => {
    for (const typed of ["con", "Junto con.", "en compañía de"]) {
      expect(gradeTyped(avecRev, fresDeck, "write", typed)).toBe("correct");
    }
    expect(gradeTyped(avecRev, fresDeck, "write", "colaboración")).toBe("wrong");
    expect(gradeAnswer("con", typedForms(avecRev.answer, "es", false, "", "definite"), false, "es")).toBe("correct");
    expect(gradeAnswer("colaboración", typedForms(avecRev.answer, "es", false, "", "definite"), false, "es")).toBe("wrong");
    expect(avec.answer).toBe("avec");
  });
});

describe("strictness", () => {
  const nounDeck = { mode: "esfr", articleMode: "definite" } as unknown as Deck;
  const homme = card({ text: "hombre", answer: "homme", pos: "noun", targetGender: "m" });
  const chat = card({ text: "gato", answer: "chat", pos: "noun", targetGender: "m" });
  const grade = (c: Card, typed: string) => gradeTyped(c, nounDeck, "write", typed);
  it("French accents and articles", () => {
    expect(grade(chat, "chat")).toBe("correct");
    expect(grade(chat, "le chat")).toBe("correct");
    expect(grade(chat, "LE CHAT!")).toBe("correct");
    expect(grade(chat, "la chat")).toBe("gender");
    expect(grade(homme, "l’homme")).toBe("correct");
    expect(grade(homme, "l'homme")).toBe("correct");
    expect(grade(homme, "le homme")).not.toBe("correct");
    expect(grade(card({ text: "árbol", answer: "arbre", pos: "noun", targetGender: "m" }), "la arbre")).not.toBe("correct");
    expect(grade(card({ text: "escuela", answer: "école", pos: "noun", targetGender: "f" }), "ecole")).toBe("almost");
  });
  it("learner language: missing accents are only almost (shows the right spelling)", () => {
    const rev = card({ text: "canción", answer: "chanson", pos: "noun", sourceGender: "f", targetGender: "f" });
    expect(gradeTyped(rev, nounDeck, "write-rev", "cancion")).toBe("almost");
    expect(gradeTyped(rev, nounDeck, "write-rev", "canción")).toBe("correct");
  });
});

describe("what only looks like an article", () => {
  it("is the beginning of a word: laver, leur, largo", () => {
    for (const [word, lang] of [["laver", "fr"], ["leur", "fr"], ["lent", "fr"], ["descendre", "fr"], ["unique", "fr"], ["leer", "es"], ["largo", "es"], ["lana", "es"], ["elegir", "es"], ["another", "en"], ["there", "en"]] as const) {
      expect([word, gradeAnswer(word, [word], false, lang, true)]).toEqual([word, "correct"]);
    }
    expect(gradeAnswer("ver", ["laver"], false, "fr", true)).toBe("wrong");
    expect(gradeAnswer("rgo", ["largo"], false, "es", true)).toBe("wrong");
  });

  it("belongs to an expression: les deux is not deux", () => {
    expect(gradeAnswer("les deux", ["les deux"], false, "fr", true)).toBe("correct");
    expect(gradeAnswer("deux", ["les deux"], false, "fr", true)).toBe("almost");
    expect(gradeAnswer("un poco", ["un poco"], false, "es", true)).toBe("correct");
    expect(gradeAnswer("poco", ["un poco"], false, "es", true)).toBe("almost");
    expect(gradeAnswer("a little", ["a little"], false, "en", true)).toBe("correct");
  });
});

describe("an English verb", () => {
  it("is the same with its to and without", () => {
    const frenDeck = { mode: "fren", articleMode: "definite" } as unknown as Deck;
    for (const answer of ["wash", "to wash"]) {
      const laver = card({ text: "laver", answer, pos: "verb" });
      for (const typed of ["wash", "to wash", "To wash."]) expect([typed, gradeTyped(laver, frenDeck, "write", typed)]).toEqual([typed, "correct"]);
      expect(gradeTyped(laver, frenDeck, "write", "to watch")).not.toBe("correct");
    }
  });

  it("is no direction, and French and Spanish have no such to", () => {
    expect(gradeAnswer("left", ["to the left"], false, "en")).not.toBe("correct");
    expect(gradeAnswer("to", ["to"], false, "en")).toBe("correct");
    expect(gradeAnswer("to laver", ["laver"], false, "fr")).not.toBe("correct");
  });
});

describe("server and client agree", () => {
  const cases: [string, string, string, string][] = [
    // [answer, gender, pos, typed]
    ["con, en colaboración con, en compañía de o junto con", "", "prep", "con"],
    ["con, en colaboración con, en compañía de o junto con", "", "prep", "junto con"],
    ["con, en colaboración con, en compañía de o junto con", "", "prep", "colaboración"],
    ["con, en colaboración con, en compañía de o junto con", "", "prep", "en colaboracion con"],
    ["con, en colaboración con, en compañía de o junto con", "", "prep", ""],
    ["casa, hogar", "f", "noun", "la casa"],
    ["casa, hogar", "f", "noun", "hogar"],
    ["casa, hogar", "f", "noun", "el hogar"],
    ["casa, hogar", "f", "noun", "casas"],
    ["casa; hogar", "f", "noun", "Hogar."],
    ["o sea", "", "", "o sea"],
    ["o sea", "", "", "sea"],
    ["pomme de terre", "f", "noun", "la pomme de terre"],
    ["pomme de terre", "f", "noun", "pomme"],
    ["pomme de terre", "f", "noun", "le pomme de terre"],
    ["chat", "m", "noun", "le chat"],
    ["chat", "m", "noun", "un chat"],
    ["chat", "m", "noun", "une chat"],
    ["chat", "m", "noun", "chats"],
    ["homme", "m", "noun", "l’homme"],
    ["homme", "m", "noun", "le homme"],
    ["école", "f", "noun", "ecole"],
    ["école", "f", "noun", "l'école"],
    ["école", "f", "noun", "l'ecole"],
    ["aller", "", "verb", "aller"],
    ["aller", "", "verb", "alle"],
    ["manger / dévorer", "", "verb", "devorer"],
    ["manger / dévorer", "", "verb", "dévorer"],
    ["bonjour (formel)", "", "", "bonjour"],
    ["bonjour (formel)", "", "", "bonjour formel"],
  ];
  it("gives the same verdict for 30 inputs", () => {
    expect(cases).toHaveLength(30);
    for (const [answer, gender, pos, typed] of cases) {
      const c = card({ text: "x", answer, pos, targetGender: gender as Card["targetGender"] });
      const server = gradeTyped(c, deck, "write", typed);
      const noun = sideShowsArticle(c, answer, "fr", gender as Card["targetGender"], deck.mode);
      const client = gradeAnswer(typed, typedForms(answer, "fr", noun, gender as Card["targetGender"], "definite"), false, "fr");
      expect(server, `${answer} / ${typed}`).toBe(client);
      expect(acceptedFor(c, deck, "write")!.accepted).toEqual(typedForms(answer, "fr", noun, gender as Card["targetGender"], "definite"));
    }
  });
});

describe("a Spanish answer without the word that has to follow it", () => {
  const es = (typed: string, ...accepted: string[]) => gradeAnswer(typed, accepted, false, "es");

  it("is right, and so is the longer one", () => {
    expect([es("asistir", "asistir a"), es("asistir a", "asistir")]).toEqual(["correct", "correct"]);
    expect([es("casarse", "casarse con"), es("entrar a", "entrar en"), es("debajo", "debajo de")]).toEqual(["correct", "correct", "correct"]);
    expect([es("depender", "contar con, depender de"), es("la mayoría", "la mayoría de")]).toEqual(["correct", "correct"]);
    expect(answerAlternatives("depender de, contar con", "es", "depender").matched).toBe("depender de");
  });

  it("may have a slip like any other", () => {
    expect([es("casase", "casarse con"), es("casarse cn", "casarse con"), es("despues", "después de")]).toEqual(["almost", "almost", "almost"]);
    expect(es("morir", "casarse con")).toBe("wrong");
  });

  it("is wrong where it is another word", () => {
    for (const [typed, word] of [["dejar", "dejar de"], ["gracias", "gracias a"], ["salir", "salir con"], ["quedarse", "quedarse con"], ["algo", "algo de"], ["en casa", "en casa de"], ["volver", "volver a"], ["junto con", "junto a"]] as const) {
      expect(es(typed, word), word).not.toBe("correct");
      expect(es(word, typed), word).not.toBe("correct");
    }
    expect(es("ir a", "ir")).toBe("wrong");
  });

  it("only goes for Spanish", () => {
    expect(gradeAnswer("avoir besoin", ["avoir besoin de"], false, "fr")).toBe("wrong");
    expect(gradeAnswer("depend", ["depend on"], false, "en")).toBe("wrong");
  });
});

describe("feedback alternatives", () => {
  it("names the matched alternative and up to 3 others", () => {
    const r = answerAlternatives("con, en colaboración con, en compañía de o junto con", "es", "con");
    expect(r.matched).toBe("con");
    expect(r.others).toEqual(["en colaboración con", "en compañía de", "junto con"]);
    expect(answerAlternatives("con, en colaboración con, en compañía de o junto con", "es", "zzz").matched).toBeNull();
    expect(answerAlternatives("pomme de terre", "fr", "pomme de terre").alts).toEqual([]);
  });
});
