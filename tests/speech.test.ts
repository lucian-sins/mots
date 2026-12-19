import { describe, expect, it } from "vitest";
import { spokenText } from "../src/lib/speech";

describe("spokenText", () => {
  it("does not read notes in brackets", () => {
    expect(spokenText("chien (animal)")).toBe("chien");
    expect(spokenText("le chien")).toBe("le chien");
    expect(spokenText("(animal)")).toBe("(animal)");
  });
});

describe("pickVoice", () => {
  it("prefers fr-FR and never picks a Spanish voice for French", async () => {
    const { pickVoice } = await import("../src/lib/speech");
    const voices = [
      { lang: "es-ES", localService: true },
      { lang: "fr-CA", localService: true },
      { lang: "fr_FR", localService: false },
    ];
    expect(pickVoice(voices, "fr")?.lang).toBe("fr_FR");
    expect(pickVoice([{ lang: "es-ES" }], "fr")).toBeUndefined();
  });
});
