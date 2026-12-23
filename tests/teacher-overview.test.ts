import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { ClassAccessRepo } from "../src/lib/class-access";
import { ClassRepo } from "../src/lib/classes";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { SqlAuthStore } from "../src/lib/store";
import { teacherOverview } from "../src/lib/teacher-overview";

const TEA = "tea@x.com";
const OTHER = "other@x.com"; // a teacher too, with their own class
const [ANA, BEN, CLEO, DAN] = ["ana@x.com", "ben@x.com", "cleo@x.com", "dan@x.com"];
const NOW = new Date("2026-12-20T10:00:00.000Z");
const TODAY = "2026-12-20";
const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [TEA, OTHER, ANA, BEN, CLEO, DAN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, created_at, teacher) VALUES (?, 'x', ?, ?)",
      args: [email, ago(60), email === TEA || email === OTHER ? 1 : 0],
    });
  }
  const classes = new ClassRepo(client);
  const access = new ClassAccessRepo(client);
  const decks = new DeckRepo(client);
  const make = async (teacher: string, name: string, students: string[], weeklyGoal = 0) => {
    const made = await classes.createClass(teacher, { name, level: "A1", schedule: "", term: "", description: "", weeklyGoal });
    if (!made.ok) throw new Error(made.error);
    if (students.length > 0) await classes.addStudents(teacher, made.value.id, students);
    return made.value.id;
  };
  const deck = async (owner: string, name: string) => {
    const { id } = await decks.createDeck(owner, { name, mode: "esfr", articleMode: "none" });
    await decks.addCards(owner, id, [{ text: "perro", answer: "chien" }, { text: "gato", answer: "chat" }]);
    return { id, cards: await decks.listCards(owner, id) };
  };
  let n = 0;
  const review = (user: string, deckId: string, cardId: string, correct: boolean, days: number) =>
    client.execute({
      sql: "INSERT INTO review_logs (id, card_id, user_id, deck_id, rating, reviewed_at, correct) VALUES (?, ?, ?, ?, 3, ?, ?)",
      args: [`r${n++}`, cardId, user, deckId, ago(days), correct ? 1 : 0],
    });
  const met = (user: string, cardId: string) =>
    client.execute({ sql: "INSERT INTO card_progress VALUES (?, ?, 'fwd', '{}', ?, ?)", args: [user, cardId, ago(0), ago(0)] });
  const overview = async (teacher = TEA) => {
    const result = await teacherOverview(teacher, TODAY, NOW, client);
    if (!result.ok) throw new Error(result.error);
    return result.value;
  };
  return { client, classes, access, make, deck, review, met, overview };
}

describe("teacher overview", () => {
  it("is for teachers only, and empty before the first class", async () => {
    const { client, overview } = await setup();
    expect(await teacherOverview(ANA, TODAY, NOW, client)).toMatchObject({ ok: false, status: 403 });
    expect(await overview()).toMatchObject({ classes: [], students: 0, attention: [], deadlines: [], hardWords: [] });
  });

  it("lists who stopped, who never started and who is under the goal, and leaves out who is fine", async () => {
    const { access, make, deck, review, overview } = await setup();
    const id = await make(TEA, "A1", [ANA, BEN, CLEO, DAN], 2);
    const { id: d, cards } = await deck(TEA, "Animales");
    await access.assignDeck(TEA, d, [id]);
    for (let i = 0; i < 3; i++) await review(ANA, d, cards[0]!.id, true, 1);
    await review(BEN, d, cards[0]!.id, true, 12);
    await review(CLEO, d, cards[0]!.id, true, 2);
    const o = await overview();
    expect(o.attention.map((s) => [s.email, s.reason])).toEqual([[BEN, "inactive"], [DAN, "never"], [CLEO, "goal"]]);
    expect(o).toMatchObject({ students: 4, activeStudents: 2, attentionTotal: 3 });
  });

  it("shows deadlines with how many finished, last week's at the end, and no other teacher's", async () => {
    const { access, make, deck, met, overview } = await setup();
    const id = await make(TEA, "A1", [ANA, BEN, CLEO]);
    const theirs = await make(OTHER, "B2", [ANA]);
    const [soon, late, old, foreign] = [await deck(TEA, "Pronto"), await deck(TEA, "Pasado"), await deck(TEA, "Viejo"), await deck(OTHER, "Ajeno")];
    await access.assignDeck(TEA, soon.id, [id], TODAY);
    await access.assignDeck(TEA, late.id, [id], "2026-12-15");
    await access.assignDeck(TEA, old.id, [id], "2026-11-01");
    await access.assignDeck(OTHER, foreign.id, [theirs], "2026-12-22");
    for (const card of soon.cards) await met(ANA, card.id);
    await met(BEN, soon.cards[0]!.id);
    await met(TEA, soon.cards[0]!.id); // the teacher does not count
    const { deadlines } = await overview();
    expect(deadlines.map((d) => [d.deckName, d.past])).toEqual([["Pronto", false], ["Pasado", true]]);
    expect(deadlines[0]).toMatchObject({ className: "A1", students: 3, finished: 1, started: 2 });
  });

  it("ranks the words students miss, French first, and ignores private study", async () => {
    const { access, make, deck, review, overview } = await setup();
    const id = await make(TEA, "A1", [ANA, BEN]);
    const shared = await deck(TEA, "Animales");
    const own = await deck(ANA, "Privado");
    await access.assignDeck(TEA, shared.id, [id]);
    const dog = shared.cards.find((c) => c.text === "perro")!.id;
    const cat = shared.cards.find((c) => c.text === "gato")!.id;
    for (const ok of [false, false, true]) await review(ANA, shared.id, dog, ok, 1);
    for (const ok of [false, true, true]) await review(BEN, shared.id, cat, ok, 1);
    for (let i = 0; i < 5; i++) await review(ANA, own.id, own.cards[0]!.id, false, 1);
    for (let i = 0; i < 5; i++) await review(TEA, shared.id, cat, false, 1);
    const { hardWords } = await overview();
    expect(hardWords.map((w) => [w.fr, w.other, w.misses, w.answers])).toEqual([["chien", "perro", 2, 3], ["chat", "gato", 1, 3]]);
  });
});

describe("one announcement in several classes", () => {
  it("reaches every class, or none when one is not theirs", async () => {
    const { client, access, make } = await setup();
    const [a, b, c] = [await make(TEA, "A", []), await make(TEA, "B", []), await make(OTHER, "C", [])];
    const count = async () => Number((await client.execute("SELECT COUNT(*) AS n FROM group_announcements")).rows[0]!.n);
    expect((await access.announceTo(TEA, [a, c], "Hola", false)).ok).toBe(false);
    expect(await access.announceTo(TEA, [], "Hola", false)).toMatchObject({ ok: false, status: 400 });
    expect(await access.announceTo(TEA, [a, b], "  ", false)).toMatchObject({ ok: false, status: 400 });
    expect(await count()).toBe(0);
    expect(await access.announceTo(TEA, [a, b, a], "Examen el lunes", true)).toEqual({ ok: true, value: { classIds: [a, b] } });
    expect(await count()).toBe(2);
  });
});

describe("the teacher flag on the session", () => {
  it("follows the account at every request", async () => {
    const { client } = await setup();
    const store = new SqlAuthStore(client);
    await store.createSession({ tokenHash: "t", userId: ANA, createdAt: ago(0), expiresAt: "2999-01-01T00:00:00.000Z" });
    expect((await store.getSession("t"))?.teacher).toBe(false);
    await client.execute({ sql: "UPDATE users SET teacher = 1 WHERE email = ?", args: [ANA] });
    expect((await store.getSession("t"))?.teacher).toBe(true);
  });
});
