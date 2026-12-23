import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("the games only ever speak French", () => {
  it("classic cards say the French side, whichever way the deck goes", () => {
    const code = read("src/components/StudySession.tsx");
    expect(code).toMatch(/frenchSide = .*card\.sourceLang === "fr" \? "text" : "answer"/);
    expect(code).not.toMatch(/audioUrlEs|lang=\{lang\}/);
    // A French answer must not be given away by a button on the front.
    expect(code).toContain(`{frenchSide(card) === "text" && listen}`);
  });
  it("no game plays a word in another language", () => {
    const code = read("src/components/play/Round.tsx");
    expect(code).not.toContain("speakText");
    expect(code).not.toMatch(/play\([^;]*other(Side)?\b/);
  });
});
