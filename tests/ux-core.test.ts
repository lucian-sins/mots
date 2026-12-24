import { describe, expect, it, vi } from "vitest";
import { yourAnswerLabel } from "../src/lib/feedback-copy";
import { done, failed } from "../src/lib/forms";
import { editFailureUrl, readDraft } from "../src/lib/card-edit";
import { groupBack } from "../src/lib/group-tabs";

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
