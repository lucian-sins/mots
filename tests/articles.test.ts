import { describe, expect, it } from "vitest";
import {
  articleFor,
  articleModeLabel,
  articleParts,
  hasAspiratedH,
  withArticle,
} from "../src/lib/articles";
import { gradeAnswer } from "../src/lib/grading";

describe("articles", () => {
  it("Spanish definite and indefinite", () => {
    expect(withArticle("gato", "es", "m", "definite")).toBe("el gato");
    expect(withArticle("casa", "es", "f", "definite")).toBe("la casa");
    expect(withArticle("gato", "es", "m", "indefinite")).toBe("un gato");
    expect(withArticle("casa", "es", "f", "indefinite")).toBe("una casa");
  });

  it("French definite and indefinite with elision", () => {
    expect(withArticle("chat", "fr", "m", "definite")).toBe("le chat");
    expect(withArticle("maison", "fr", "f", "definite")).toBe("la maison");
    expect(withArticle("école", "fr", "f", "definite")).toBe("l'école");
    expect(withArticle("homme", "fr", "m", "definite")).toBe("l'homme");
    expect(withArticle("chat", "fr", "m", "indefinite")).toBe("un chat");
    expect(withArticle("maison", "fr", "f", "indefinite")).toBe("une maison");
  });

  it("no article when mode is none or gender is unknown", () => {
    expect(withArticle("gato", "es", "m", "none")).toBe("gato");
    expect(withArticle("chat", "fr", "m", "none")).toBe("chat");
    expect(withArticle("gato", "es", "", "definite")).toBe("gato");
    expect(articleFor("chat", "fr", "", "definite")).toBe("");
  });

  it("labels article modes", () => {
    expect(articleModeLabel("none")).toBe("No articles");
    expect(articleModeLabel("definite")).toContain("Definite");
    expect(articleModeLabel("indefinite")).toContain("Indefinite");
  });

  it("does not elide before an aspirated h", () => {
    expect(withArticle("héros", "fr", "m", "definite")).toBe("le héros");
    expect(withArticle("honte", "fr", "f", "definite")).toBe("la honte");
    expect(withArticle("hibou", "fr", "m", "definite")).toBe("le hibou");
    expect(withArticle("haricot", "fr", "m", "definite")).toBe("le haricot");
    expect(withArticle("hauteur", "fr", "f", "definite")).toBe("la hauteur");
    // mute h still elides
    expect(withArticle("hôtel", "fr", "m", "definite")).toBe("l'hôtel");
    expect(withArticle("heure", "fr", "f", "definite")).toBe("l'heure");
    expect(withArticle("hiver", "fr", "m", "definite")).toBe("l'hiver");
    expect(hasAspiratedH("hiboux")).toBe(true);
    expect(hasAspiratedH("histoire")).toBe(false);
  });

  it("does not elide before a y that sounds like a consonant, oui and onze", () => {
    for (const word of ["yaourt", "yoga", "yacht", "yéti", "ouistiti", "oui", "onze", "onzième"]) expect(withArticle(word, "fr", "m", "definite")).toBe(`le ${word}`);
    expect(withArticle("Yonne", "fr", "f", "definite")).toBe("la Yonne");
    for (const word of ["ouïe", "ouest", "ouvrier", "oncle", "ypérite", "Yvette"]) expect(withArticle(word, "fr", "m", "definite")).toBe(`l'${word}`);
  });

  it("uses el/un before feminine singular nouns with stressed initial a/ha", () => {
    for (const word of ["agua", "águila", "hacha", "alma", "arma", "área", "hambre", "aula", "ala", "hada"]) {
      expect(withArticle(word, "es", "f", "definite")).toBe(`el ${word}`);
      expect(withArticle(word, "es", "f", "indefinite")).toBe(`un ${word}`);
    }
    // Unstressed initial a keeps la/una.
    expect(withArticle("amiga", "es", "f", "definite")).toBe("la amiga");
    expect(withArticle("harina", "es", "f", "definite")).toBe("la harina");
    expect(withArticle("acción", "es", "f", "definite")).toBe("la acción");
    // Letters and proper names are exceptions.
    expect(withArticle("a", "es", "f", "definite")).toBe("la a");
    expect(withArticle("hache", "es", "f", "definite")).toBe("la hache");
    expect(withArticle("Ana", "es", "f", "definite")).toBe("la Ana");
    expect(withArticle("Ángela", "es", "f", "indefinite")).toBe("una Ángela");
    // An expression goes by its first word, unless that is an adjective.
    for (const words of ["agua mineral", "arma de fuego", "aula magna"]) expect(withArticle(words, "es", "f", "definite")).toBe(`el ${words}`);
    expect(withArticle("aguas termales", "es", "f", "definite")).toBe("las aguas termales");
    expect(withArticle("alta costura", "es", "f", "definite")).toBe("la alta costura");
    expect(withArticle("amiga íntima", "es", "f", "definite")).toBe("la amiga íntima");
  });

  it("typing games accept the correct article form", () => {
    const correct = withArticle("agua", "es", "f", "definite");
    expect(gradeAnswer("el agua", [correct])).toBe("correct");
    expect(gradeAnswer("agua", [correct])).toBe("correct");
    expect(gradeAnswer("la agua", [correct])).toBe("gender");
    expect(gradeAnswer("un agua", [withArticle("agua", "es", "f", "indefinite")])).toBe("correct");
  });

  it("splits article and word for gender colouring", () => {
    expect(articleParts("chat", "fr", "m", "definite")).toEqual({ article: "le", joiner: " ", word: "chat" });
    expect(articleParts("école", "fr", "f", "definite")).toEqual({ article: "l'", joiner: "", word: "école" });
    expect(articleParts("chat", "fr", "", "definite")).toEqual({ article: "", joiner: "", word: "chat" });
  });
});
