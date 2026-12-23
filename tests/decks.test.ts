import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import { DeckRepo } from "../src/lib/decks";

function makeRepo() {
  const client = createClient({ url: ":memory:" });
  return { client, repo: new DeckRepo(client) };
}

const ALICE = "alice@example.com";
const BOB = "bob@example.com";

describe("DeckRepo (libSQL)", () => {
  it("creates, lists, updates and deletes decks per user", async () => {
    const { repo } = makeRepo();
    const deck = await repo.createDeck(ALICE, { name: "Unité 1", mode: "esfr", articleMode: "definite" });
    expect(deck.id).toBeTruthy();
    expect((await repo.getDeck(ALICE, deck.id))?.name).toBe("Unité 1");
    expect(await repo.getDeck(BOB, deck.id)).toBeNull();

    const list = await repo.listDecks(ALICE);
    expect(list).toHaveLength(1);
    expect(list[0].cardCount).toBe(0);
    expect(await repo.listDecks(BOB)).toEqual([]);

    expect(await repo.updateDeck(ALICE, deck.id, { name: "Salutations", articleMode: "none" })).toBe(true);
    const updated = await repo.getDeck(ALICE, deck.id);
    expect(updated?.name).toBe("Salutations");
    expect(updated?.articleMode).toBe("none");

    expect(await repo.deleteDeck(BOB, deck.id)).toBe(false);
    expect(await repo.deleteDeck(ALICE, deck.id)).toBe(true);
    expect(await repo.getDeck(ALICE, deck.id)).toBeNull();
  });

  it("adds cards, skips exact duplicates, and isolates decks/users", async () => {
    const { repo, client } = makeRepo();
    const deck = await repo.createDeck(ALICE, { name: "D", mode: "fres", articleMode: "definite" });
    const otherDeck = await repo.createDeck(ALICE, { name: "Other", mode: "fres", articleMode: "definite" });

    const items = [
      { text: "bonjour", answer: "hola", sourceGender: "m" as const, targetGender: "", ipa: "" },
      { text: "chat", answer: "gato", sourceGender: "m" as const, targetGender: "m" as const, ipa: "[ɡato]" },
    ];
    expect(await repo.addCards(ALICE, deck.id, items)).toMatchObject({ added: 2, skipped: 0 });
    expect(await repo.addCards(ALICE, deck.id, items)).toMatchObject({ added: 0, skipped: 2 });
    expect(await repo.addCards(ALICE, otherDeck.id, items)).toMatchObject({ added: 2, skipped: 0 });

    const cards = await repo.listCards(ALICE, deck.id);
    expect(cards).toHaveLength(2);
    expect(cards.map((c) => c.text).sort()).toEqual(["bonjour", "chat"]);
    expect(cards.find((c) => c.text === "chat")?.ipa).toBe("[ɡato]");
    expect(await repo.listCards(BOB, deck.id)).toEqual([]);

    const counts = await repo.listDecks(ALICE);
    expect(counts.find((d) => d.id === deck.id)?.cardCount).toBe(2);

    // Deleting a deck removes its cards.
    await repo.deleteDeck(ALICE, deck.id);
    const { rows } = await client.execute({
      sql: "SELECT COUNT(*) AS n FROM cards WHERE deck_id = ?",
      args: [deck.id],
    });
    expect(Number(rows[0].n)).toBe(0);
  });

  it("updates and deletes individual cards with ownership checks", async () => {
    const { repo } = makeRepo();
    const deck = await repo.createDeck(ALICE, { name: "D", mode: "esfr", articleMode: "definite" });
    await repo.addCards(ALICE, deck.id, [{ text: "gato", answer: "chat", targetGender: "m" }]);
    const card = (await repo.listCards(ALICE, deck.id))[0];

    const updated = await repo.updateCard(ALICE, card.id, {
      answer: "matou",
      sourceGender: "m",
      targetGender: "m",
      ipa: "[ʃa]",
    });
    expect(updated?.answer).toBe("matou");
    expect(updated?.ipa).toBe("[ʃa]");
    expect((await repo.getCard(ALICE, card.id))?.sourceGender).toBe("m");

    expect(await repo.updateCard(BOB, card.id, { answer: "hacked" })).toBeNull();
    expect((await repo.getCard(ALICE, card.id))?.answer).toBe("matou");

    expect(await repo.deleteCard(BOB, card.id)).toBeNull();
    expect((await repo.deleteCard(ALICE, card.id))?.id).toBe(card.id);
    expect(await repo.getCard(ALICE, card.id)).toBeNull();
  });

  it("clears French-side word data and re-enriches when the French spelling changes", async () => {
    const { repo } = makeRepo();
    const deck = await repo.createDeck(ALICE, { name: "E", mode: "esfr", articleMode: "definite" });
    const wordData = {
      targetGender: "m" as const,
      ipa: "[ʃa]",
      plural: "chats",
      femForm: "chatte",
      audioUrl: "https://upload.wikimedia.org/chat.mp3",
      exampleFr: "Le chat dort.",
      exampleEs: "El gato duerme.",
    };
    await repo.addCards(ALICE, deck.id, [{ text: "gato", answer: "chat", ...wordData }]);
    const card = (await repo.listCards(ALICE, deck.id))[0];
    await repo.applyEnrichment(card.id, {});
    expect((await repo.cardsToEnrich(deck.id, 10)).cards).toHaveLength(0);

    const updated = await repo.updateCard(ALICE, card.id, { answer: "chien" });
    expect(updated).toMatchObject({
      answer: "chien",
      ipa: "",
      plural: "",
      femForm: "",
      audioUrl: "",
      exampleFr: "",
      exampleEs: "",
    });
    expect((await repo.cardsToEnrich(deck.id, 10)).cards.map((c) => c.id)).toEqual([card.id]);

    // Changing the Spanish side does not clear French data; the pair is checked again.
    await repo.applyEnrichment(card.id, { ipa: "[ʃjɛ̃]", plural: "chiens" });
    const spanishEdit = await repo.updateCard(ALICE, card.id, { text: "perro" });
    expect(spanishEdit).toMatchObject({ text: "perro", ipa: "[ʃjɛ̃]", plural: "chiens" });
    expect((await repo.cardsToEnrich(deck.id, 10)).cards.map((c) => c.id)).toEqual([card.id]);

    // In fr→es decks the text is the French side, so editing it clears the data.
    const reverse = await repo.createDeck(ALICE, { name: "F", mode: "fres", articleMode: "definite" });
    await repo.addCards(ALICE, reverse.id, [{ text: "chat", answer: "gato", sourceGender: "m", ...wordData }]);
    const textCard = (await repo.listCards(ALICE, reverse.id))[0];
    const updatedText = await repo.updateCard(ALICE, textCard.id, { text: "chien" });
    expect(updatedText).toMatchObject({
      text: "chien",
      ipa: "",
      plural: "",
      femForm: "",
      audioUrl: "",
      exampleFr: "",
      exampleEs: "",
    });
  });

  it("shares the schema with the auth store on the same database", async () => {
    const { repo, client } = makeRepo();
    const { SqlAuthStore } = await import("../src/lib/store");
    const store = new SqlAuthStore(client);
    expect(await store.isAllowed("x@y.co")).toBe(false);
    const deck = await repo.createDeck(ALICE, { name: "D", mode: "esfr", articleMode: "definite" });
    expect(deck.id).toBeTruthy();
  });
});
