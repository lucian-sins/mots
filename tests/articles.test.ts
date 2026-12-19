import { describe, expect, it } from "vitest";
import { articleFor, articleModeLabel, withArticle } from "../src/lib/articles";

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
});
