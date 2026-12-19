import { describe, expect, it } from "vitest";
import {
  articleFor,
  articleModeLabel,
  articleParts,
  hasAspiratedH,
  withArticle,
} from "../src/lib/articles";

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

  it("splits article and word for gender colouring", () => {
    expect(articleParts("chat", "fr", "m", "definite")).toEqual({ article: "le", joiner: " ", word: "chat" });
    expect(articleParts("école", "fr", "f", "definite")).toEqual({ article: "l'", joiner: "", word: "école" });
    expect(articleParts("chat", "fr", "", "definite")).toEqual({ article: "", joiner: "", word: "chat" });
  });
});
