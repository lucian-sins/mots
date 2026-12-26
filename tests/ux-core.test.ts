import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { getDict } from "../src/i18n";
import { wordQuestion, yourAnswerLabel } from "../src/lib/feedback-copy";
import { done, failed } from "../src/lib/forms";
import { editFailureUrl, readDraft } from "../src/lib/card-edit";
import { groupBack } from "../src/lib/group-tabs";
import { MODES, learntLang, otherLang } from "../src/lib/lang";

describe("failed card edits stay in the app (#4)", () => {
  it("redirects with the error, the typed values and the sheet anchor", () => {
    const url = editFailureUrl("d1", "c1", "Answer cannot be empty.", { answer: "   ", ipa: "/x/", falseFriend: "on" });
    expect(url.startsWith("/app/decks/d1?")).toBe(true);
    expect(url.endsWith("#card-c1")).toBe(true);
    const q = new URL(url, "http://x").searchParams;
    expect(q.get("error")).toBe("Answer cannot be empty.");
    expect(q.get("editCard")).toBe("c1");
    expect(readDraft(q.get("draft"))).toMatchObject({ answer: "   ", ipa: "/x/", falseFriend: true });
  });
  it("ignores a malformed draft", () => {
    expect(readDraft("nope")).toBeNull();
    expect(readDraft("[1]")).toBeNull();
    expect(readDraft(null)).toBeNull();
  });
});

describe("feedback wording per game (#6)", () => {
  const labels = { youTyped: "typed", youChose: "chose" };
  it("picks the verb that matches how the answer was given", () => {
    expect(yourAnswerLabel("choice", labels)).toBe("chose");
    expect(yourAnswerLabel("gender", labels)).toBe("chose");
    for (const g of ["write", "write-rev", "article", "dictation", "cloze", "morph", "plural", "conjugation"] as const) expect(yourAnswerLabel(g, labels)).toBe("typed");
  });
});

/** "adiós" over English choices was asked with "¿Qué significa?". */
describe("the question fits the word on the card", () => {
  const SAY = {
    es: { fr: "¿Cómo se dice en francés?", en: "¿Cómo se dice en inglés?", pt: "¿Cómo se dice en portugués?" },
    en: { fr: "How do you say it in French?", en: "", pt: "How do you say it in Portuguese?" },
  };
  it.each(MODES)("%s: a word being learnt is asked for its meaning, the learner's own for how it is said", (mode) => {
    const [learnt, own] = [learntLang(mode), otherLang(mode)];
    const texts = getDict(own, learnt).games;
    expect(wordQuestion(learnt, learnt, texts)).toBe(own === "es" ? "¿Qué significa?" : "What does it mean?");
    expect(wordQuestion(own, learnt, texts)).toBe(SAY[own][learnt]);
  });
  it("every game of a round asks that way, for the side it shows", () => {
    const round = readFileSync("src/components/play/Round.tsx", "utf8");
    expect(round).not.toMatch(/\bt\.which/);
    const typed = [...round.matchAll(/promptLang: (c\.\w+),\s+question: wordQuestion\((c\.\w+), fr\.lang, t\)/g)].map(([, shown, asked]) => [shown, asked]);
    expect(typed).toEqual([["c.sourceLang", "c.sourceLang"], ["c.targetLang", "c.targetLang"]]);
    expect(round).toMatch(/\{wordQuestion\(c\.sourceLang, frenchSide\(c\)\.lang, t\)\}<\/p>\s+<p class="game-prompt" lang=\{c\.sourceLang\}>/);
    // A new word: what is guessed, and what the button shows, is the other side.
    expect(round).toContain("const meaning = c.sourceLang === fr.lang;");
    expect(round).toContain("{meaning ? t.guessMeaning : t.guessPrompt}");
    expect(round).toContain("{meaning ? t.revealMeaning : t.reveal}");
  });
});

describe("study picker leaves out empty decks (#8)", () => {
  it("lists only decks that have cards", async () => {
    vi.resetModules();
    const decks = [
      { id: "a", name: "A", emoji: "", color: "", mode: "fres", articleMode: "definite" },
      { id: "empty", name: "Nuevo", emoji: "", color: "", mode: "fres", articleMode: "definite" },
    ];
    const card = { id: "1", deckId: "a", text: "t", answer: "a", pos: "noun", sourceGender: "m", targetGender: "m", exampleFr: "", femForm: "", fsrs: "", due: "" };
    vi.doMock("../src/lib/decks", () => ({
      getDeckRepo: () => ({ listStudyDecks: async () => decks, listCardsForDecks: async () => new Map([["a", [card]]]) }),
    }));
    vi.doMock("../src/lib/study", () => ({ getStudy: () => ({ deckCounts: async () => new Map() }) }));
    vi.doMock("../src/lib/study-sessions", () => ({ getStudySessions: () => ({}) }));
    const { loadStudyOptions } = await import("../src/lib/study-options");
    expect((await loadStudyOptions("a@example.com")).map((o) => o.id)).toEqual(["a"]);
    vi.doUnmock("../src/lib/decks");
    vi.doUnmock("../src/lib/study");
    vi.doUnmock("../src/lib/study-sessions");
  });
});

describe("group actions return to their tab (#3)", () => {
  it("maps each form action to its tab", () => {
    expect(groupBack("g1", "share-deck")).toBe("/app/groups/g1#decks");
    expect(groupBack("g1", "feature-deck")).toBe("/app/groups/g1#decks");
    expect(groupBack("g1", "challenge")).toBe("/app/groups/g1#challenges");
    expect(groupBack("g1", "invite")).toBe("/app/groups/g1#people");
    expect(groupBack("g1", "announce")).toBe("/app/groups/g1");
  });
  it("redirects keep the #tab after the query", () => {
    const ok = done(false, groupBack("g1", "share-deck"), "deck-shared");
    expect(ok.headers.get("Location")).toBe("/app/groups/g1?notice=deck-shared#decks");
    const bad = failed(false, groupBack("g1", "invite"), "Nope", 400);
    expect(bad.headers.get("Location")).toBe("/app/groups/g1?error=Nope#people");
  });
});
