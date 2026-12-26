import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODES, MODE_LANGS, learntLang, learntOf, otherLang } from "../src/lib/lang";

const read = (path: string) => readFileSync(path, "utf8");

// French was the only language to learn when these were written; since then the rule is "only the language being learnt".
describe("the games only ever speak the language being learnt", () => {
  it("classic cards say that side, whichever way the deck goes", () => {
    const code = read("src/components/StudySession.tsx");
    expect(code).toContain("const learntIn = (card: StudyCard): LearntLang => learntOf(card.sourceLang, card.targetLang);");
    expect(code).toMatch(/const learntSide = .*card\.sourceLang === learntIn\(card\) \? "text" : "answer"/);
    expect(code).not.toMatch(/audioUrlEs|lang=\{lang\}/);
    // The answer must not be given away by a button on the front.
    expect(code).toContain(`{learntSide(card) === "text" && listen}`);
    // Every button and every play of a card takes its word and its language from that side.
    const buttons = code.match(/<AudioButton[\s\S]*?\/?>/g) ?? [];
    expect(buttons.length).toBeGreaterThan(1);
    for (const button of buttons) expect(button).toMatch(/lang=(?:\{learntIn\(card\)\}|"en")/);
    expect(code.match(/said\((\w+), (?!learntSide\(\1\))[^)]*\)/g)).toEqual(['said(card, "answer")']);
    for (const call of code.match(/(?<![\w.])(?:play|prepare)\([^\n]*/g) ?? []) expect(call).not.toMatch(/card\.(?:text|answer|targetLang|sourceLang)/);
  });
  it("of the languages of a pair it is the one being learnt, never the learner's own", () => {
    for (const mode of MODES) {
      const { source, target } = MODE_LANGS[mode];
      expect(learntOf(source, target)).toBe(learntLang(mode));
      expect(otherLang(mode)).not.toBe(learntLang(mode));
    }
    expect(MODES.map((mode) => learntLang(mode))).toEqual(["fr", "fr", "fr", "fr", "en", "en", "pt", "pt", "pt", "pt"]);
  });
  it("the live game and the chat say the word in the language of their class", () => {
    expect(read("src/components/teacher/LiveHost.tsx")).toContain("speakText(state.answer, state.learnt)");
    for (const file of ["src/components/LivePlayer.tsx", "src/components/ClassTest.tsx"]) expect(read(file)).not.toContain("speakText");
  });
  it("no game plays a word in another language", () => {
    const code = read("src/components/play/Round.tsx");
    expect(code).not.toContain("speakText");
    expect(code).not.toMatch(/play\([^;]*other(Side)?\b/);
  });
});
