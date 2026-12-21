import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import {
  DECK_COLOR_KEYS,
  DECK_COLORS,
  DECK_TINT_RULES,
  deckColorFor,
  deckColorStyle,
  deckColorVars,
  deckInitial,
  isSingleEmoji,
  normalizeDeckIdentity,
} from "../src/lib/deck-colors";
import { DECK_ICON_KEYS, DECK_ICONS, deckIconValue } from "../src/lib/deck-icons";
import { ensureSchema } from "../src/lib/db";
import { DeckRepo } from "../src/lib/decks";
import { GroupRepo } from "../src/lib/groups";
import { StudyService } from "../src/lib/study";

const ANA = "ana@example.com";
const BEN = "ben@example.com";
const NOW = new Date("2026-12-20T10:00:00.000Z");

async function setup() {
  const client = createClient({ url: ":memory:" });
  await ensureSchema(client);
  for (const email of [ANA, BEN]) {
    await client.execute({
      sql: "INSERT INTO users (email, password_hash, role, created_at) VALUES (?, 'x', 'member', ?)",
      args: [email, NOW.toISOString()],
    });
  }
  const decks = new DeckRepo(client);
  return { client, decks, groups: new GroupRepo(client), study: new StudyService(client, decks) };
}

const newDeck = (decks: DeckRepo, name: string, extra: Record<string, string> = {}) =>
  decks.createDeck(ANA, { name, mode: "esfr", articleMode: "definite", ...extra });

describe("deck migrations", () => {
  const OLD_DECKS = `CREATE TABLE decks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    mode TEXT NOT NULL,
    article_mode TEXT NOT NULL DEFAULT 'definite',
    new_per_day INTEGER NOT NULL DEFAULT 20,
    reviews_per_day INTEGER NOT NULL DEFAULT 200,
    typing_mode INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`;

  it("adds the identity, pin and archive columns to an old schema without touching rows", async () => {
    const client = createClient({ url: ":memory:" });
    await client.execute(OLD_DECKS);
    await client.execute({
      sql: `INSERT INTO decks (id, user_id, name, mode, created_at, updated_at)
            VALUES ('old-1', ?, 'Viejo', 'esfr', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z')`,
      args: [ANA],
    });
    await ensureSchema(client);

    const row = (await client.execute("SELECT * FROM decks WHERE id = 'old-1'")).rows[0];
    expect(row).toMatchObject({ name: "Viejo", emoji: "", color: "", description: "" });
    expect(row.pinned_at).toBeNull();
    expect(row.archived_at).toBeNull();

    const [deck] = await new DeckRepo(client).listDecks(ANA);
    expect(deck).toMatchObject({
      id: "old-1",
      emoji: "",
      color: "",
      description: "",
      pinnedAt: null,
      archivedAt: null,
    });
  });

  it("tolerates a database that already has some of the new columns", async () => {
    const client = createClient({ url: ":memory:" });
    await client.execute(OLD_DECKS);
    await client.execute("ALTER TABLE decks ADD COLUMN emoji TEXT NOT NULL DEFAULT ''");
    await client.execute("ALTER TABLE decks ADD COLUMN archived_at TEXT");
    await expect(ensureSchema(client)).resolves.toBeUndefined();
    const columns = (await client.execute("PRAGMA table_info(decks)")).rows.map((r) => String(r.name));
    for (const name of ["emoji", "color", "description", "pinned_at", "archived_at"]) {
      expect(columns.filter((c) => c === name)).toHaveLength(1);
    }
  });
});

describe("deck colours", () => {
  it("has the eight palette colours", () => {
    expect(DECK_COLOR_KEYS).toEqual(["terracotta", "amber", "olive", "sage", "teal", "slate", "mauve", "umber"]);
    expect(DECK_COLORS.terracotta).toBe("#c4553d");
    expect(DECK_COLORS.umber).toBe("#7a5a43");
  });

  it("uses the stored colour, otherwise one derived from the id that never changes", () => {
    expect(deckColorFor({ id: "x", color: "mauve" })).toBe("mauve");
    const derived = deckColorFor({ id: "6f1f6c0e-1d2a-4c43-9d57-0a1e0a1f7a11", color: "" });
    expect(DECK_COLOR_KEYS).toContain(derived);
    for (let i = 0; i < 5; i++) {
      expect(deckColorFor({ id: "6f1f6c0e-1d2a-4c43-9d57-0a1e0a1f7a11", color: "" })).toBe(derived);
    }
    // an unknown stored value falls back to the derived colour
    expect(deckColorFor({ id: "6f1f6c0e-1d2a-4c43-9d57-0a1e0a1f7a11", color: "pink" })).toBe(derived);
    // ids spread over the palette
    const seen = new Set(Array.from({ length: 60 }, (_, i) => deckColorFor({ id: `deck-${i}` })));
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it("derives the tile initial from the name", () => {
    expect(deckInitial("En el restaurante")).toBe("E");
    expect(deckInitial("  « unité 3 »")).toBe("U");
    expect(deckInitial("épicerie")).toBe("É");
    expect(deckInitial("3 verbes")).toBe("3");
    expect(deckInitial("!!!")).toBe("?");
  });

  it("gives CSS-variable-ready tint and ink rules", () => {
    expect(DECK_TINT_RULES.tint).toContain("16%");
    expect(DECK_TINT_RULES.ring).toContain("28%");
    expect(DECK_TINT_RULES.ink).toContain("60%");
    expect(DECK_TINT_RULES.ink).toContain("var(--color-ink)");
    const vars = deckColorVars("amber");
    expect(vars["--deck-c"]).toBe("#c98a2b");
    expect(deckColorStyle("amber")).toContain("--deck-c:#c98a2b;");
  });
});

describe("normalizeDeckIdentity", () => {
  it("accepts a single emoji (including flags, keycaps and ZWJ sequences)", () => {
    for (const emoji of ["🍷", "🇫🇷", "1️⃣", "👨‍👩‍👧", "👍🏽"]) {
      expect(isSingleEmoji(emoji), emoji).toBe(true);
      expect(normalizeDeckIdentity({ emoji })).toEqual({ value: { emoji }, error: null });
    }
    expect(normalizeDeckIdentity({ emoji: " 🍷 " }).value.emoji).toBe("🍷");
    expect(normalizeDeckIdentity({ emoji: "" })).toEqual({ value: { emoji: "" }, error: null });
  });

  it("rejects letters, digits, several emoji and anything that is not an emoji", () => {
    for (const emoji of ["A", "ab", "ñ", "7", "🍷🍷", "🍷a", "a🍷", "🇫🇷🇪🇸", "hola", 5, {}]) {
      const result = normalizeDeckIdentity({ emoji });
      expect(result.error, String(emoji)).toBe("emoji");
      expect(result.value.emoji).toBeUndefined();
    }
  });

  it("accepts known drawn icons and rejects unknown keys or junk", () => {
    for (const key of DECK_ICON_KEYS) {
      const value = deckIconValue(key);
      expect(normalizeDeckIdentity({ emoji: value })).toEqual({ value: { emoji: value }, error: null });
      expect(normalizeDeckIdentity({ emoji: ` ${value} ` }).value.emoji).toBe(value);
    }
    for (const emoji of ["icon:", "icon:nope", "icon:SPEECH", "icon:speech2", "icon: speech", "ICON:speech", "icon:__proto__"]) {
      const result = normalizeDeckIdentity({ emoji });
      expect(result.error, emoji).toBe("emoji");
      expect(result.value.emoji).toBeUndefined();
    }
  });

  it("maps an unknown colour to auto and keeps palette keys", () => {
    expect(normalizeDeckIdentity({ color: "teal" }).value.color).toBe("teal");
    expect(normalizeDeckIdentity({ color: " Teal " }).value.color).toBe("teal");
    expect(normalizeDeckIdentity({ color: "hotpink" }).value.color).toBe("");
    expect(normalizeDeckIdentity({ color: "#c4553d" }).value.color).toBe("");
    expect(normalizeDeckIdentity({ color: 3 }).value.color).toBe("");
    expect(normalizeDeckIdentity({ color: "" }).value.color).toBe("");
  });

  it("trims the description and cuts it at 120 characters", () => {
    expect(normalizeDeckIdentity({ description: "  Unité 3 —   restaurante \n" }).value.description).toBe(
      "Unité 3 — restaurante",
    );
    const exact = "a".repeat(120);
    expect(normalizeDeckIdentity({ description: exact }).value.description).toBe(exact);
    const cut = normalizeDeckIdentity({ description: "b".repeat(121) });
    expect(cut.value.description).toBe("b".repeat(120));
    expect(cut.error).toBeNull();
    // counts characters, not UTF-16 units
    expect(Array.from(normalizeDeckIdentity({ description: "🍷".repeat(130) }).value.description ?? "")).toHaveLength(120);
  });

  it("only returns the fields that were given", () => {
    expect(normalizeDeckIdentity({})).toEqual({ value: {}, error: null });
    expect(normalizeDeckIdentity({ color: "sage" }).value).toEqual({ color: "sage" });
  });
});

describe("deck identity in the repository", () => {
  it("defaults to no emoji, auto colour and an empty description", async () => {
    const { decks } = await setup();
    const deck = await newDeck(decks, "Plain");
    expect(deck).toMatchObject({ emoji: "", color: "", description: "", pinnedAt: null, archivedAt: null });
  });

  it("stores validated identity on create and update", async () => {
    const { decks } = await setup();
    const deck = await newDeck(decks, "Cena", {
      emoji: "🍷",
      color: "mauve",
      description: "  Unité 3 — restaurante  ",
    });
    expect(await decks.getDeck(ANA, deck.id)).toMatchObject({
      emoji: "🍷",
      color: "mauve",
      description: "Unité 3 — restaurante",
    });

    // invalid values never reach the database
    const bad = await newDeck(decks, "Bad", { emoji: "abc", color: "neon", description: "x".repeat(300) });
    expect(bad).toMatchObject({ emoji: "", color: "" });
    expect(bad.description).toHaveLength(120);

    expect(await decks.updateDeck(ANA, deck.id, { emoji: "🥖", color: "olive", description: "" })).toBe(true);
    expect(await decks.getDeck(ANA, deck.id)).toMatchObject({ emoji: "🥖", color: "olive", description: "" });

    // an invalid emoji keeps the current one; omitted fields stay as they are
    await decks.updateDeck(ANA, deck.id, { emoji: "xx", name: "Cena 2" });
    expect(await decks.getDeck(ANA, deck.id)).toMatchObject({ name: "Cena 2", emoji: "🥖", color: "olive" });
    await decks.updateDeck(ANA, deck.id, { color: "nope" });
    expect((await decks.getDeck(ANA, deck.id))?.color).toBe("");
  });

  it("only the owner changes identity; members change their own limits only", async () => {
    const { decks, groups } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await newDeck(decks, "Compartido", { emoji: "🍷", color: "teal" });
    await groups.shareDeck(ANA, deck.id, group.value.id, "edit");

    await decks.updateDeck(BEN, deck.id, { emoji: "🔥", color: "umber", description: "mine", newPerDay: 5 });
    const seen = await decks.getDeck(BEN, deck.id);
    expect(seen).toMatchObject({ emoji: "🍷", color: "teal", description: "", newPerDay: 5, access: "edit" });
  });

  it("duplicating a deck keeps its identity", async () => {
    const { decks } = await setup();
    const deck = await newDeck(decks, "Original", { emoji: "🍷", color: "sage", description: "hola" });
    const copy = await decks.duplicateDeck(ANA, deck.id);
    expect(copy).toMatchObject({ emoji: "🍷", color: "sage", description: "hola" });
  });

  it("shared and group deck lists carry the owner's identity", async () => {
    const { decks, groups } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await newDeck(decks, "Compartido", { emoji: "🍷", color: "teal", description: "Unité 3" });
    await groups.shareDeck(ANA, deck.id, group.value.id, "view");

    const [shared] = await decks.listSharedDecks(BEN);
    expect(shared).toMatchObject({ emoji: "🍷", color: "teal", description: "Unité 3" });
    const [inGroup] = await groups.listGroupDecks(BEN, group.value.id);
    expect(inGroup).toMatchObject({ emoji: "🍷", color: "teal", description: "Unité 3" });
  });
});

describe("pinning and archiving", () => {
  it("lists pinned decks first, then newest first", async () => {
    const { decks } = await setup();
    const a = await newDeck(decks, "A");
    await new Promise((r) => setTimeout(r, 5));
    const b = await newDeck(decks, "B");
    await new Promise((r) => setTimeout(r, 5));
    const c = await newDeck(decks, "C");
    expect((await decks.listDecks(ANA)).map((d) => d.name)).toEqual(["C", "B", "A"]);

    expect(await decks.setPinned(ANA, a.id, true)).toBe(true);
    expect((await decks.listDecks(ANA)).map((d) => d.name)).toEqual(["A", "C", "B"]);
    expect((await decks.getDeck(ANA, a.id))?.pinnedAt).toBeTruthy();

    await new Promise((r) => setTimeout(r, 5));
    await decks.setPinned(ANA, b.id, true);
    expect((await decks.listDecks(ANA)).map((d) => d.name)).toEqual(["B", "A", "C"]);

    // pinning twice keeps the first timestamp
    const first = (await decks.getDeck(ANA, a.id))?.pinnedAt;
    await decks.setPinned(ANA, a.id, true);
    expect((await decks.getDeck(ANA, a.id))?.pinnedAt).toBe(first);

    await decks.setPinned(ANA, a.id, false);
    await decks.setPinned(ANA, b.id, false);
    expect((await decks.listDecks(ANA)).map((d) => d.name)).toEqual(["C", "B", "A"]);
    expect(c.id).toBeTruthy();
  });

  it("only the owner can pin or archive", async () => {
    const { decks, groups } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await newDeck(decks, "Mío");
    await groups.shareDeck(ANA, deck.id, group.value.id, "edit");

    expect(await decks.setPinned(BEN, deck.id, true)).toBe(false);
    expect(await decks.setArchived(BEN, deck.id, true)).toBe(false);
    expect(await decks.setPinned("stranger@example.com", deck.id, true)).toBe(false);
    expect(await decks.setArchived(ANA, "missing", true)).toBe(false);
    expect(await decks.getDeck(ANA, deck.id)).toMatchObject({ pinnedAt: null, archivedAt: null });
  });

  it("hides archived decks unless asked, and restores them", async () => {
    const { decks } = await setup();
    const keep = await newDeck(decks, "Keep");
    const old = await newDeck(decks, "Old");
    expect(await decks.setArchived(ANA, old.id, true)).toBe(true);

    expect((await decks.listDecks(ANA)).map((d) => d.id)).toEqual([keep.id]);
    const all = await decks.listDecks(ANA, { includeArchived: true });
    expect(all.map((d) => d.id).sort()).toEqual([keep.id, old.id].sort());
    expect(all.find((d) => d.id === old.id)?.archivedAt).toBeTruthy();
    // still reachable directly (no data is lost)
    expect(await decks.getDeck(ANA, old.id)).toMatchObject({ name: "Old" });

    expect(await decks.setArchived(ANA, old.id, false)).toBe(true);
    expect(await decks.listDecks(ANA)).toHaveLength(2);
  });

  it("keeps archived decks out of the study queue and counts, but not out of a direct session", async () => {
    const { decks, study } = await setup();
    const live = await newDeck(decks, "Live");
    const archived = await newDeck(decks, "Archived");
    await decks.addCards(ANA, live.id, [{ text: "casa", answer: "maison" }]);
    await decks.addCards(ANA, archived.id, [{ text: "perro", answer: "chien" }, { text: "gato", answer: "chat" }]);

    expect((await study.buildQueue(ANA, null, NOW)).cards).toHaveLength(3);
    await decks.setArchived(ANA, archived.id, true);

    const queue = await study.buildQueue(ANA, null, NOW);
    expect(queue.cards.map((c) => c.deckId)).toEqual([live.id]);
    expect((await decks.listStudyDecks(ANA)).map((d) => d.id)).toEqual([live.id]);
    const counts = await study.deckCounts(ANA, NOW);
    expect([...counts.keys()]).toEqual([live.id]);
    expect((await study.practiceQueue(ANA, { size: 10 }, NOW)).every((c) => c.deckId === live.id)).toBe(true);

    // asking for the archived deck itself still works
    expect((await study.buildQueue(ANA, archived.id, NOW)).cards).toHaveLength(2);

    await decks.setArchived(ANA, archived.id, false);
    expect((await study.buildQueue(ANA, null, NOW)).cards).toHaveLength(3);
  });

  it("archiving does not affect the people a deck is shared with", async () => {
    const { decks, groups, study } = await setup();
    const group = await groups.createGroup(ANA, { name: "Clase" });
    if (!group.ok) throw new Error("group");
    await groups.invite(ANA, group.value.id, BEN);
    const deck = await newDeck(decks, "Compartido");
    await decks.addCards(ANA, deck.id, [{ text: "casa", answer: "maison" }]);
    await groups.shareDeck(ANA, deck.id, group.value.id, "view");
    await decks.setStudying(BEN, deck.id, true);
    await decks.setPinned(ANA, deck.id, true);
    await decks.setArchived(ANA, deck.id, true);

    // Ana no longer studies it from her list…
    expect((await study.buildQueue(ANA, null, NOW)).cards).toHaveLength(0);
    // …but Ben still does, and does not see Ana's pin / archive state.
    expect((await study.buildQueue(BEN, null, NOW)).cards).toHaveLength(1);
    expect(await decks.getDeck(BEN, deck.id)).toMatchObject({ pinnedAt: null, archivedAt: null });
    expect((await decks.listSharedDecks(BEN))[0]).toMatchObject({ pinnedAt: null, archivedAt: null });
  });
});
