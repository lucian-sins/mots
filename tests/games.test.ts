import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { DeckRepo } from "../src/lib/decks";
import { canPlay, findWord, gameFor, interleave, pickGame } from "../src/lib/games";
import { ProgressService } from "../src/lib/progress";
import { StudyService } from "../src/lib/study";
import { addDaysToKey } from "../src/lib/time";
import { gradeFor, levelFor, streakWithFreezes, xpFor } from "../src/lib/xp";

const grammar = { word: "chat", noun: true, gender: "m" as const, partners: ["chatte"], plural: "chats", otherPartners: [], otherPlurals: [] };
const base = { id: "c1", isNew: false, stability: 0, frenchGender: "m" as const, french: "chat", pos: "noun", grammar, exampleFr: "Le chat dort." };

describe("mastery ladder", () => {
  it("picks games by how well the card is known", () => {
    expect(pickGame({ ...base, isNew: true })).toBe("discover");
    expect(["choice", "gender"]).toContain(pickGame({ ...base, stability: 1 }));
    expect(["write", "article", "dictation"]).toContain(pickGame({ ...base, stability: 5 }));
    expect(["cloze", "write-rev"]).toContain(pickGame({ ...base, stability: 15 }));
    expect(["morph", "plural", "cloze", "write-rev", "conjugation"]).toContain(pickGame({ ...base, stability: 40 }));
  });

  it("mixes the games on grammar in, for the words that have them", () => {
    const picked = (card: Parameters<typeof pickGame>[0]) => new Set(Array.from({ length: 200 }, (_, i) => pickGame(card, String(i))));
    expect(picked({ ...base, stability: 5 })).toEqual(new Set(["write", "article", "dictation"]));
    expect(picked({ ...base, stability: 40 })).toEqual(new Set(["morph", "plural", "write-rev"]));
    expect(picked({ ...base, stability: 40, grammar: null })).toEqual(new Set(["cloze", "write-rev"]));
    expect(picked({ ...base, stability: 5, french: "dans", pos: "prep", frenchGender: "", grammar: null })).toEqual(new Set(["write", "dictation"]));
  });

  it("only offers games the card supports", () => {
    expect(canPlay("gender", { ...base, frenchGender: "" })).toBe(false);
    expect(canPlay("cloze", { ...base, exampleFr: "Il pleut." })).toBe(false);
    expect(canPlay("morph", { ...base, grammar: { ...grammar, partners: [] } })).toBe(false);
    expect(canPlay("morph", { ...base, grammar: null })).toBe(false);
    expect(canPlay("plural", { ...base, grammar: { ...grammar, plural: "" } })).toBe(false);
    expect(canPlay("article", { ...base, af: 0 })).toBe(false);
    expect(canPlay("conjugation", { ...base, french: "parler", pos: "verb" })).toBe(true);
    expect(canPlay("conjugation", { ...base, french: "livre", pos: "" })).toBe(false);
    expect(canPlay("conjugation", { ...base, french: "parler", pos: "noun" })).toBe(false);
    expect(gameFor("gender", { ...base, frenchGender: "" })).toBe("write");
    expect(gameFor("pairs", base)).toBe("choice");
  });

  it("leaves a gap for the word itself, never inside another one", () => {
    const gap = (sentence: string, word: string) => {
      const at = findWord(sentence, word);
      return at === -1 ? "" : `${sentence.slice(0, at)}_${sentence.slice(at + word.length)}`;
    };
    expect(gap("Je vais souvent en ville.", "en")).toBe("Je vais souvent _ ville.");
    expect(gap("Aujourd'hui est mon jour de chance.", "jour")).toBe("Aujourd'hui est mon _ de chance.");
    expect(gap("L’école est fermée.", "école")).toBe("L’_ est fermée.");
    expect(gap("Pomme et poire.", "pomme")).toBe("_ et poire.");
    // The plural will do, but only for the word: les is not le.
    expect(gap("Aimes-tu les huîtres ?", "huître")).toBe("Aimes-tu les _s ?");
    expect(gap("Les gâteaux et le gâteau.", "gâteau")).toBe("Les gâteaux et le _.");
    expect(gap("Les enfants jouent.", "le")).toBe("");
    expect(gap("Elle danse.", "dans")).toBe("");
    expect(gap("Il pleut.", "")).toBe("");
    expect(canPlay("cloze", { ...base, french: "en", exampleFr: "Il vient souvent." })).toBe(false);
  });

  it("interleaves decks", () => {
    const out = interleave([
      { id: 1, deckId: "a" }, { id: 2, deckId: "a" }, { id: 3, deckId: "b" }, { id: 4, deckId: "b" },
    ]);
    expect(out.map((c) => c.deckId)).toEqual(["a", "b", "a", "b"]);
  });
});

describe("xp and grades", () => {
  it("rewards production and combos, caps recognition at Good", () => {
    expect(xpFor("write", "correct", 0, true)).toBe(15);
    expect(xpFor("choice", "correct", 5, false)).toBe(13);
    expect(xpFor("write", "wrong", 9, true)).toBe(0);
    expect(gradeFor("correct", 2000, false)).toBe(4);
    expect(gradeFor("correct", 2000, true)).toBe(3);
    expect(gradeFor("almost", 2000, false)).toBe(2);
    expect(gradeFor("wrong", 0, false)).toBe(1);
    expect(levelFor(0).name).toBe("Débutant");
    expect(levelFor(1200)).toMatchObject({ name: "Voyageur", next: 2500 });
  });

  it("bridges a single missed day with an earned freeze", () => {
    const prev = (d: string) => addDaysToKey(d, -1);
    const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDaysToKey(from, i));
    // 7 days in a row (earns 1 freeze), one day missed, then 3 more days
    const set = new Set([...days("2026-12-01", 7), ...days("2026-12-09", 3)]);
    expect(streakWithFreezes(set, "2026-12-11", prev)).toMatchObject({ streak: 10, freezesUsed: 1 });
    // Without enough days for a freeze the gap breaks the streak
    const short = new Set([...days("2026-12-05", 3), ...days("2026-12-09", 3)]);
    expect(streakWithFreezes(short, "2026-12-11", prev).streak).toBe(3);
    // Two missed days always break it
    const two = new Set([...days("2026-12-01", 7), ...days("2026-12-10", 2)]);
    expect(streakWithFreezes(two, "2026-12-11", prev).streak).toBe(2);
    expect(streakWithFreezes(new Set(), "2026-12-11", prev).streak).toBe(0);
  });

  it("does not drop to 0 the day after a missed one while a freeze can pay for it", () => {
    const prev = (d: string) => addDaysToKey(d, -1);
    const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => addDaysToKey(from, i));
    const on25 = (...list: string[]) => streakWithFreezes(new Set(list), "2026-12-25", prev);
    const ten = days("2026-12-14", 10); // to the 23rd: the 24th is missed, and the 25th has only begun
    expect(on25(...ten)).toEqual({ streak: 10, freezesUsed: 1, freezesLeft: 0 });
    expect(on25(...ten, "2026-12-25")).toEqual({ streak: 11, freezesUsed: 1, freezesLeft: 0 });
    expect(on25(...days("2026-12-10", 14))).toEqual({ streak: 14, freezesUsed: 1, freezesLeft: 1 });
    // Two missed days, too few days to have earned one, and the only one already spent on the 20th.
    expect(streakWithFreezes(new Set(ten), "2026-12-26", prev).streak).toBe(0);
    expect(on25(...days("2026-12-18", 6))).toEqual({ streak: 0, freezesUsed: 0, freezesLeft: 0 });
    expect(on25(...days("2026-12-13", 7), ...days("2026-12-21", 3)).streak).toBe(0);
  });

  it("goes up by exactly one when they practise, whatever happened before", () => {
    const prev = (d: string) => addDaysToKey(d, -1);
    let seed = 7;
    const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 400; i++) {
      const often = 0.6 + 0.4 * chance();
      const before = new Set(Array.from({ length: 45 }, (_, back) => addDaysToKey("2026-12-24", -back)).filter(() => chance() < often));
      const seen = streakWithFreezes(before, "2026-12-25", prev);
      const after = streakWithFreezes(new Set([...before, "2026-12-25"]), "2026-12-25", prev);
      expect(after.streak, [...before].join(" ")).toBe(seen.streak + 1);
      if (seen.streak > 0) expect(after.freezesUsed, [...before].join(" ")).toBe(seen.freezesUsed);
    }
  });
});

describe("rounds", () => {
  it("logs game answers, keeps practice off the schedule and saves rounds", async () => {
    const client = createClient({ url: ":memory:" });
    const repo = new DeckRepo(client);
    const study = new StudyService(client, repo);
    const progress = new ProgressService(client);
    const user = "u@x.com";
    await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)", args: [user, new Date().toISOString()] }).catch(async () => {
      await repo.listDecks(user); // ensure schema
      await client.execute({ sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)", args: [user, new Date().toISOString()] });
    });
    const deck = await repo.createDeck(user, { name: "D", mode: "fres", articleMode: "definite" });
    await repo.addCards(user, deck.id, [
      { text: "chat", answer: "gato", sourceGender: "m" },
      { text: "maison", answer: "casa", sourceGender: "f" },
      { text: "chien", answer: "perro", sourceGender: "m" },
      { text: "table", answer: "mesa", sourceGender: "f" },
    ]);
    const now = new Date("2026-12-20T10:00:00Z");
    const queue = await study.buildQueue(user, deck.id, now);
    expect(queue.cards[0].distractors.length).toBe(3);
    const roundId = "11111111-2222-3333-4444-555555555555";
    const first = await study.submitReview(user, queue.cards[0].id, 3, 3000, now, { gameMode: "choice", roundId, correct: true, xp: 10 });
    expect(first.ok && first.counted).toBe(true);
    // The same card again a minute later is no longer due → practice only
    const again = await study.submitReview(user, queue.cards[0].id, 3, 3000, new Date(now.getTime() + 60_000), { gameMode: "write", roundId, correct: true, xp: 15 });
    expect(again.ok && again.counted).toBe(false);

    const practice = await study.practiceQueue(user, { deckId: deck.id, size: 10, filter: (c) => c.sourceGender === "f" }, now);
    expect(practice.map((c) => c.text).sort()).toEqual(["maison", "table"]);

    const saved = await progress.saveRound(user, {
      id: roundId, deckId: deck.id, gameMode: "mix", challengeId: "", startedAt: now.toISOString(),
      cards: 2, correct: 2, bestCombo: 2, newLearned: 1, genderErrors: 0,
    }, new Date(now.getTime() + 120_000), "Europe/Madrid");
    expect(saved).toMatchObject({ xp: 25, totalXp: 25, streak: 1, goal: 20, doneToday: 2 });
    const p = await progress.getProgress(user, new Date(now.getTime() + 120_000), "Europe/Madrid");
    expect(p.rounds).toBe(1);
    expect(p.mastery.fresh).toBe(3);
    expect(p.accuracyByGame.map((g) => g.game).sort()).toEqual(["choice", "write"]);
    expect(p.achievements.find((a) => a.id === "first_round")?.done).toBe(true);
    expect(p.heatmap).toHaveLength(365);
  });
});
