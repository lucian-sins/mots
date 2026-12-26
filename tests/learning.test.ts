import { readFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getDict, translateMessage } from "../src/i18n";
import { exportAccount } from "../src/lib/account";
import { ClassAccessRepo } from "../src/lib/class-access";
import { ClassTestRepo } from "../src/lib/class-tests";
import { ClassRepo, type ClassInput } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo, OTHER_LANGUAGE, sameLanguage } from "../src/lib/groups";
import { LEARNT_LANGS, type LearntLang, type Mode, learnable } from "../src/lib/lang";
import { activeLang, getLearning, learnWithGroup, parseLearning, showLanguage, startWith, undecided } from "../src/lib/learning";
import { LiveGameRepo } from "../src/lib/live-game";
import { findPerson } from "../src/lib/people";
import { ProfileRepo } from "../src/lib/profiles";
import { ProgressService } from "../src/lib/progress";
import { ReadingRepo } from "../src/lib/readings";
import { StudyService } from "../src/lib/study";
import { StudySessionStore } from "../src/lib/study-sessions";
import { SqlAuthStore } from "../src/lib/store";
import { userKey } from "../src/lib/user-key";
import { decksWithClass } from "../src/components/teacher/fields";

const [TEA, ANA, BEN, NEW] = ["tea@x.com", "ana@x.com", "ben@x.com", "new@x.com"];
const NOW = new Date("2026-12-20T10:00:00.000Z");
const IP = "203.0.113.7";
const WORDS: Record<LearntLang, [string, string][]> = {
  fr: [["chien", "perro"], ["chat", "gato"], ["maison", "casa"], ["table", "mesa"], ["arbre", "árbol"]],
  en: [["dog", "perro"], ["cat", "gato"], ["house", "casa"], ["tree", "árbol"], ["water", "agua"]],
};
const MODE: Record<LearntLang, Mode> = { fr: "fres", en: "enes" };

/** A teacher, two students who have used the app for a while, and an account that has not started. */
async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [TEA, ANA, BEN, NEW]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, created_at, teacher, display_name, profile_done_at) VALUES (?, 'x', '2026-01-01T00:00:00.000Z', ?, ?, ?)",
      args: [email, email === TEA ? 1 : 0, email.split("@")[0]!, email === NEW ? "" : "2026-01-01T00:00:00.000Z"],
    });
  }
  const groups = new GroupRepo(client);
  const classes = new ClassRepo(client, groups);
  const access = new ClassAccessRepo(client, groups);
  const decks = new DeckRepo(client);
  const study = new StudyService(client);
  const progress = new ProgressService(client);
  const input: ClassInput = { name: "A1", level: "A1", schedule: "", term: "", description: "", weeklyGoal: 3 };
  const classOf = async (lang?: LearntLang) => {
    const made = await classes.createClass(TEA, { ...input, ...(lang && { lang }) });
    if (!made.ok) throw new Error(made.error);
    return made.value.id;
  };
  const deckOf = async (owner: string, lang: LearntLang) => {
    const { id } = await decks.createDeck(owner, { name: `Mazo ${lang}`, mode: MODE[lang], articleMode: "none" });
    await decks.addCards(owner, id, WORDS[lang].map(([text, answer]) => ({ text, answer })));
    return id;
  };
  const langs = async (email: string) => (await getLearning(email, client)).join(",");
  return { client, groups, classes, access, decks, study, progress, classOf, deckOf, langs, input };
}

describe("the languages of a person", () => {
  it("are kept with the one on screen first, and are French until somebody says otherwise", () => {
    expect(parseLearning("en,fr")).toEqual(["en", "fr"]);
    for (const nothing of ["", null, undefined, "de", ",,"]) expect(parseLearning(nothing)).toEqual(["fr"]);
    expect(parseLearning("en,en,xx")).toEqual(["en"]);
    expect([activeLang({ learning: ["en", "fr"] }), activeLang({}), activeLang(null)]).toEqual(["en", "fr", "fr"]);
  });

  it("choosing one brings it to the front, and the other one stays", async () => {
    const { client, langs } = await setup();
    expect(await langs(ANA)).toBe("fr");
    expect(await showLanguage(ANA, "en", client)).toEqual(["en", "fr"]);
    expect(await showLanguage(ANA, "fr", client)).toEqual(["fr", "en"]);
    expect(await langs(ANA)).toBe("fr,en");
    expect(await langs(BEN)).toBe("fr");
  });

  it("a new account learns only what it answers, once", async () => {
    const { client, langs } = await setup();
    expect(await undecided(NEW, client)).toBe(true);
    await startWith(NEW, "en", client);
    expect([await undecided(NEW, client), await langs(NEW)]).toEqual([false, "en"]);
    await startWith(NEW, "fr", client);
    expect(await langs(NEW)).toBe("en");
  });

  it("goes with whoever is signed in, from the session", async () => {
    const { client } = await setup();
    await showLanguage(ANA, "en", client);
    const store = new SqlAuthStore(client);
    await store.createSession({ tokenHash: "s1", userId: ANA, createdAt: NOW.toISOString(), expiresAt: "2099-01-01T00:00:00.000Z" });
    expect((await store.getSession("s1"))?.learning).toEqual(["en", "fr"]);
  });
});

describe("a class has its language", () => {
  it("French unless it says English, and the teacher goes on in it", async () => {
    const { groups, classes, classOf, langs } = await setup();
    expect((await groups.getGroup(TEA, await classOf()))?.lang).toBe("fr");
    expect(await langs(TEA)).toBe("fr");
    const english = await classOf("en");
    expect((await groups.getGroup(TEA, english))?.lang).toBe("en");
    expect(await langs(TEA)).toBe("en,fr");
    const wrong = await classes.createClass(TEA, { name: "B", level: "", schedule: "", term: "", description: "", weeklyGoal: 0, lang: "de" as LearntLang });
    expect(wrong).toMatchObject({ ok: false, status: 400, error: "Choose a language." });
  });

  it("whoever joins with the link sees it next; whoever is added finds it in the menu", async () => {
    const { classes, access, classOf, langs } = await setup();
    const english = await classOf("en");
    const link = await access.createLink(TEA, english, {}, NOW);
    if (!link.ok) throw new Error(link.error);
    expect(await access.joinWithCode(ANA, link.value.link.code, IP, NOW)).toMatchObject({ ok: true });
    expect(await langs(ANA)).toBe("en,fr");
    await classes.addStudents(TEA, english, [BEN]);
    expect(await langs(BEN)).toBe("fr,en");
    // The page of the link says it before anybody joins.
    expect(await access.lookupJoin(link.value.link.code, null, IP, NOW)).toMatchObject({ ok: true, value: { lookup: { preview: { lang: "en" } } } });
  });

  it("an account that has not started learns only the language of its class", async () => {
    const { client, classes, access, classOf, langs } = await setup();
    const english = await classOf("en");
    const link = await access.createLink(TEA, english, {}, NOW);
    if (!link.ok) throw new Error(link.error);
    await access.joinWithCode(NEW, link.value.link.code, IP, NOW);
    expect(await langs(NEW)).toBe("en");
    // Its answer at sign-up would come too late.
    await startWith(NEW, "fr", client);
    expect(await langs(NEW)).toBe("en");
    const other = await setup();
    await other.classes.addStudents(TEA, await other.classOf("en"), [NEW]);
    expect(await other.langs(NEW)).toBe("en");
    void classes;
  });

  it("a French class changes nothing for somebody who learns French", async () => {
    const { client, classes, classOf } = await setup();
    await classes.addStudents(TEA, await classOf("fr"), [ANA]);
    expect((await client.execute({ sql: "SELECT learning FROM users WHERE email = ?", args: [ANA] })).rows[0]!.learning).toBe("");
    await learnWithGroup("nothing", [ANA], true, client);
    await learnWithGroup("nothing", [], true, client);
    expect((await client.execute({ sql: "SELECT learning FROM users WHERE email = ?", args: [ANA] })).rows[0]!.learning).toBe("");
  });

  it("can change it only while it is empty, and its students learn the new one", async () => {
    const { classes, access, groups, classOf, deckOf, langs, input } = await setup();
    const id = await classOf("fr");
    await classes.addStudents(TEA, id, [ANA]);
    const mine = async () => {
      const list = await classes.listMyClasses(TEA);
      return list.ok ? list.value.find((cls) => cls.id === id)! : null;
    };
    expect(await mine()).toMatchObject({ lang: "fr", empty: true });
    expect(await classes.updateClass(TEA, id, { lang: "en" })).toEqual({ ok: true });
    expect([await mine(), await langs(ANA)]).toMatchObject([{ lang: "en" }, "fr,en"]);
    expect(await access.assignDeck(TEA, await deckOf(TEA, "en"), [id])).toMatchObject({ ok: true });
    expect(await mine()).toMatchObject({ empty: false });
    const refused = await classes.updateClass(TEA, id, { ...input, lang: "fr" });
    expect(refused).toMatchObject({ ok: false, status: 400 });
    // Everything else can still be changed, with its own language sent along.
    expect(await classes.updateClass(TEA, id, { ...input, name: "A1 bis", lang: "en" })).toEqual({ ok: true });
    expect(await groups.getGroup(TEA, id)).toMatchObject({ name: "A1 bis", lang: "en" });
  });
});

describe("only work of that language goes to a class or a group", () => {
  it("decks, tests and live games", async () => {
    const { client, groups, access, classOf, deckOf } = await setup();
    const [french, english] = [await classOf("fr"), await classOf("en")];
    const [chien, dog] = [await deckOf(TEA, "fr"), await deckOf(TEA, "en")];
    const refusal = { ok: false, status: 400, error: OTHER_LANGUAGE };
    const [tests, live] = [new ClassTestRepo(client), new LiveGameRepo(client)];
    for (const [deckId, classId, right] of [[chien, french, true], [dog, english, true], [chien, english, false], [dog, french, false]] as const) {
      const wanted = right ? { ok: true } : refusal;
      expect(await groups.shareDeck(TEA, deckId, classId, "view")).toMatchObject(wanted);
      expect(await access.assignDeck(TEA, deckId, [classId])).toMatchObject(wanted);
      expect(await tests.create(TEA, { classIds: [classId], deckId, count: 5, kind: "choice" }, "UTC", NOW)).toMatchObject(wanted);
      expect(await live.create(TEA, { classId, deckId, count: 5, seconds: 20 }, NOW.getTime())).toMatchObject(wanted);
    }
    // Nothing is given to the first one when the second one is refused.
    const third = await classOf("fr");
    expect(await access.assignDeck(TEA, chien, [third, english])).toMatchObject(refusal);
    expect((await client.execute({ sql: "SELECT COUNT(*) AS n FROM deck_shares WHERE group_id = ?", args: [third] })).rows[0]!.n).toBe(0);
    expect((await client.execute({ sql: "SELECT COUNT(*) AS n FROM class_tests WHERE group_id IN (?, ?)", args: [french, english] })).rows[0]!.n).toBe(2);
  });

  it("an ordinary group is of the language of who makes it", async () => {
    const { groups, deckOf, langs } = await setup();
    const made = await groups.createGroup(ANA, { name: "Amigos", lang: "en" });
    if (!made.ok) throw new Error(made.error);
    expect(made.value.lang).toBe("en");
    expect(sameLanguage("esen", made.value)).toBe(true);
    expect([sameLanguage("fren", made.value), sameLanguage("nonsense", made.value)]).toEqual([false, false]);
    expect(await groups.shareDeck(ANA, await deckOf(ANA, "fr"), made.value.id, "view")).toMatchObject({ ok: false, error: OTHER_LANGUAGE });
    await groups.invite(ANA, made.value.id, BEN);
    expect(await langs(BEN)).toBe("fr,en");
    const old = await groups.createGroup(ANA, { name: "De antes" });
    expect(old.ok && old.value.lang).toBe("fr");
  });

  it("the forms of the teacher only offer decks there is a class for", () => {
    const decks = [{ id: "1", lang: "fr" as const }, { id: "2", lang: "en" as const }];
    expect(decksWithClass(decks, [{ lang: "en" }]).map(({ id }) => id)).toEqual(["2"]);
    expect(decksWithClass(decks, [{ lang: "fr" }, { lang: "en" }])).toHaveLength(2);
    expect(decksWithClass(decks, [])).toEqual([]);
  });
});

describe("each language has its own words, points and level", () => {
  const cardsOf = async (decks: DeckRepo, user: string, deckId: string) => decks.listCards(user, deckId);

  it("the queue, the due cards and the points do not mix; the streak and the goal of the day are one", async () => {
    const { decks, study, progress, deckOf } = await setup();
    const [french, english] = [await deckOf(ANA, "fr"), await deckOf(ANA, "en")];
    const queue = async (lang?: LearntLang) => (await study.buildQueue(ANA, null, NOW, "UTC", lang)).cards.map(({ sourceLang }) => sourceLang);
    expect([await queue("fr"), await queue("en")]).toEqual([Array(5).fill("fr"), Array(5).fill("en")]);
    expect(await queue()).toHaveLength(10);
    expect((await study.practiceQueue(ANA, { lang: "en", size: 20 }, NOW)).every(({ sourceLang }) => sourceLang === "en")).toBe(true);

    const [chien] = await cardsOf(decks, ANA, french);
    const [dog, cat] = await cardsOf(decks, ANA, english);
    await study.submitAnswer(ANA, { cardId: chien!.id, game: "choice", verdict: "correct", rating: 3, durationMs: 3000, roundId: "r-fr" } as never, NOW);
    for (const card of [dog, cat]) await study.submitAnswer(ANA, { cardId: card!.id, game: "choice", verdict: "correct", rating: 3, durationMs: 3000, roundId: "r-en" } as never, NOW);
    const [fr, en, all] = [await progress.totalXp(ANA, "fr"), await progress.totalXp(ANA, "en"), await progress.totalXp(ANA)];
    expect(fr).toBeGreaterThan(0);
    expect([en, all]).toEqual([2 * fr, 3 * fr]);
    const later = new Date(NOW.getTime() + 30 * 86_400_000);
    expect(await progress.dueByLang(ANA, later)).toEqual({ fr: 1, en: 2, pt: 0 });
    expect(await progress.dueByLang(ANA, new Date(NOW.getTime() - 1000))).toEqual({ fr: 0, en: 0, pt: 0 });

    const [french2, english2] = [await progress.getProgress(ANA, NOW, "UTC", undefined, "fr"), await progress.getProgress(ANA, NOW, "UTC", undefined, "en")];
    expect([french2.totalXp, english2.totalXp]).toEqual([fr, en]);
    expect([french2.mastery.fresh, english2.mastery.fresh]).toEqual([4, 3]);
    expect([french2.doneToday, english2.doneToday, french2.streak, english2.streak]).toEqual([3, 3, 1, 1]);
    expect(english2.level.name).not.toBe(french2.level.name);

    const stats = async (lang?: LearntLang) => {
      const { reviewsToday, totalReviews } = await study.getStats(ANA, NOW, "UTC", undefined, lang);
      return [reviewsToday, totalReviews];
    };
    // The total stands next to the calendar, which is of all languages.
    expect([await stats("fr"), await stats("en"), await stats()]).toEqual([[1, 3], [2, 3], [3, 3]]);
  });

  it("a round adds to the language it was played in", async () => {
    const { decks, study, progress, deckOf } = await setup();
    const [dog] = await cardsOf(decks, ANA, await deckOf(ANA, "en"));
    await study.submitAnswer(ANA, { cardId: dog!.id, game: "write", typed: "dog", verdict: "correct", rating: 4, durationMs: 3000, roundId: "r1" } as never, NOW);
    const round = await progress.saveRound(ANA, { id: "r1", deckId: "", gameMode: "write", challengeId: "", startedAt: NOW.toISOString(), cards: 1, correct: 1, bestCombo: 1, newLearned: 1, genderErrors: 0 }, NOW);
    expect(round.totalXp).toBe(await progress.totalXp(ANA, "en"));
    expect(round.level.name).toBe((await progress.getProgress(ANA, NOW, "UTC", undefined, "en")).level.name);
  });

  it("the ranking of a class counts its own language, and a profile shows a level for each", async () => {
    const { client, classes, decks, study, progress, classOf, deckOf } = await setup();
    const english = await classOf("en");
    await classes.addStudents(TEA, english, [ANA, BEN]);
    const answer = async (user: string, lang: LearntLang, words: number) => {
      const cards = await cardsOf(decks, user, await deckOf(user, lang));
      for (const card of cards.slice(0, words)) await study.submitAnswer(user, { cardId: card.id, game: "choice", verdict: "correct", rating: 3, durationMs: 3000 } as never, NOW);
    };
    await answer(ANA, "fr", 5);
    await answer(ANA, "en", 1);
    await answer(BEN, "en", 3);
    const ranking = await progress.groupRanking(english, NOW);
    expect(ranking.slice(0, 2).map(({ userId }) => userId)).toEqual([BEN, ANA]);
    expect(ranking.find(({ userId }) => userId === ANA)!.xp).toBe(await progress.totalXp(ANA, "en"));

    const profiles = new ProfileRepo(client);
    expect(await profiles.update(ANA, { level: "B1" }, "fr")).toBeNull();
    expect(await profiles.update(ANA, { level: "A2" }, "en")).toBeNull();
    expect([(await profiles.get(ANA)).level, (await profiles.get(ANA, "en")).level]).toEqual(["B1", "A2"]);
    expect((await findPerson(BEN, userKey(ANA), client))?.langs).toEqual([{ lang: "fr", level: "B1" }, { lang: "en", level: "A2" }]);
    const scores = await progress.scores(ANA, NOW);
    expect(scores.totalXp).toBe(await progress.totalXp(ANA));
    expect(Object.keys(scores.levels).sort()).toEqual([...LEARNT_LANGS].sort());
  });

  it("a session that was left knows its language", async () => {
    const { client, decks, deckOf } = await setup();
    const store = new StudySessionStore(client);
    for (const [index, lang] of (["fr", "en"] as const).entries()) {
      const cards = await cardsOf(decks, ANA, await deckOf(ANA, lang));
      const stats = { correct: 1, answered: 1, combo: 1, bestCombo: 1, newLearned: 1, genderErrors: 0, xp: 10 };
      await store.save(ANA, { id: `00000000-0000-4000-8000-00000000000${index}`, deckIds: [], mode: "write", size: 5, cardIds: cards.map(({ id }) => id), position: 1, stats, startedAt: NOW.toISOString() }, NOW);
    }
    expect((await store.listUnfinished(ANA, NOW)).map(({ lang }) => lang).sort()).toEqual(["en", "fr"]);
  });

  it("the mini lectures are listed with their language", async () => {
    const { client } = await setup();
    const repo = new ReadingRepo(client);
    for (const lang of ["fr", "en"]) {
      await client.execute({ sql: "INSERT INTO readings (id, user_id, lang, title, body, created_at) VALUES (?, ?, ?, ?, '[]', ?)", args: [lang, ANA, lang, lang, NOW.toISOString()] });
    }
    // Those from before have no language written down: they are French.
    await client.execute({ sql: "INSERT INTO readings (id, user_id, title, body, created_at) VALUES ('old', ?, 'old', '[]', '2026-01-01T00:00:00.000Z')", args: [ANA] });
    expect((await repo.list(ANA)).recent.map(({ id }) => id)).toEqual(["fr", "old"]);
    expect((await repo.list(ANA, 10, "en")).recent.map(({ id, lang }) => [id, lang])).toEqual([["en", "en"]]);
  });

  it("the download of the account has the languages", async () => {
    const { client, decks, study, deckOf } = await setup();
    await showLanguage(ANA, "en", client);
    await new ProfileRepo(client).update(ANA, { level: "A2" }, "en");
    const [dog] = await cardsOf(decks, ANA, await deckOf(ANA, "en"));
    await study.submitReview(ANA, dog!.id, 3, 2000, NOW);
    let text = "";
    for await (const piece of exportAccount(client, ANA, NOW)) text += piece;
    const file = JSON.parse(text) as { profile: Record<string, unknown>; [section: string]: unknown };
    expect(file.profile).toMatchObject({ languages_learnt: "en,fr", levels: { en: "A2" } });
    expect(JSON.stringify(file)).toContain('"language":"en"');
  });
});

describe("a mini lecture in English", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is asked for in English, about English grammar", async () => {
    vi.resetModules();
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (_url: string, init: { body: string }) => {
      asked.push(init.body);
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] }), { status: 200 });
    });
    const { generateReading, wordPrompt } = await import("../src/lib/ai");
    const request = { known: ["dog", "cat", "house", "tree", "water"], fresh: [], other: "es" as const, focus: "mix" as const, level: "A2" as const };
    await generateReading({ ...request, learnt: "en" });
    await generateReading({ ...request, learnt: "fr" });
    const [english, french] = [asked.find((body) => !/French/.test(body)), asked.find((body) => /French/.test(body))];
    expect(english).toMatch(/English/);
    expect(french).toBeDefined();
    expect(wordPrompt("dog", "perro", "es", "en")).toMatch(/English/);
    expect(wordPrompt("dog", "perro", "es", "en")).not.toMatch(/French/);
    vi.unstubAllEnvs();
  });
});

describe("signing up and switching", () => {
  const page = readFileSync("src/pages/app/welcome.astro", "utf8");

  it("everybody is asked which language, but nobody who comes with a class", () => {
    expect(page).toContain("const open = (await undecided(email)) && !classLang;");
    expect(page).toContain("{open && (");
    expect(page).toContain("langs={learnable(locale)}");
    expect(page).toContain("open && !(learn && learnable(locale).includes(learn))");
    // Nobody is offered their own language, and English only to people who speak Spanish.
    expect([learnable("es"), learnable("en")]).toEqual([["fr", "en", "pt"], ["fr", "pt"]]);
    expect(page).toContain('error = "Choose the language you want to learn.";');
    expect([getDict("es").welcome.speak, getDict("es").welcome.learn]).toEqual(["¿Qué idioma hablas?", "¿Qué quieres aprender?"]);
  });

  it("the switch only takes languages of ours, and only for whoever is signed in", () => {
    const code = readFileSync("src/pages/api/learning.ts", "utf8");
    expect(code).toContain('if (!email) return errorResponse("Not signed in.", 401);');
    expect(code).toContain("if (isLearntLang(lang)) await showLanguage(email, lang);");
    expect(code).toContain('safeLocalPath(str(data.redirect), "/app")');
  });

  it("every refusal about languages is said in Spanish too", () => {
    for (const message of [OTHER_LANGUAGE, "Choose a language.", "Choose the language you want to learn.", "This class already has work in its language. Create another class for the other language."]) {
      expect(translateMessage(message, "es"), message).not.toBe(message);
      expect(translateMessage(message, "en")).toBe(message);
    }
  });
});
