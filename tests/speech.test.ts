import { describe, expect, it } from "vitest";
import { spokenText } from "../src/lib/speech";

describe("spokenText", () => {
  it("does not read notes in brackets", () => {
    expect(spokenText("chien (animal)")).toBe("chien");
    expect(spokenText("le chien")).toBe("le chien");
    expect(spokenText("(animal)")).toBe("(animal)");
  });
});
