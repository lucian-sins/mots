import { createClient } from "@libsql/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDict, translateMessage } from "../src/i18n";
import { SHOWN_VERSION, VERIFY_VERSION } from "../src/lib/articles";
import { DeckRepo, type NewCard, VERIFY_RETRY_MS } from "../src/lib/decks";
import { type Enricher, buildEnrichment, enrichDeck, verifyCards, verifyEdited } from "../src/lib/enrich";
import { GroupRepo } from "../src/lib/groups";
import type { LookupResult } from "../src/lib/kaikki";
import type { Mode } from "../src/lib/lang";
import { POST } from "../src/pages/api/decks/[id]/better";

const OWNER = "a@x.com";
const FRIEND = "b@x.com";
const state = vi.hoisted(() => ({ repo: null as unknown }));
vi.mock("../src/lib/decks", async (original) => ({ ...(await original<typeof import("../src/lib/decks")>()), getDeckRepo: () => state.repo }));
vi.mock("../src/lib/request-limit", () => ({ limitRoute: async () => null }));

/** What the dictionary gives first today. */
const FIRST: Record<string, Partial<LookupResult> & { first: string }> = {
  argent: { first: "dinero" },
  rester: { first: "quedarse" },
  livre: { first: "libro" },
  café: { first: "café" },
  ca: { first: "eso", word: "ça" },
  maison: { first: "casa", unsure: true },
  plupart: { first: "la mayoría" },
  laver: { first: "wash" },
  Chat: { first: "gato", word: "chat" },
  Pierre: { first: "piedra", word: "pierre" },
  Suisse: { first: "Suiza" },
  Gato: { first: "chat", word: "gato" },
  Minino: { first: "minet", word: "minino" },
  Pedro: { first: "Pierre" },
  Maison: { first: "casa", word: "maison", unsure: true },
};
const details = { gender: "m" as const, ipa: "", pos: "noun", plural: "", femForm: "", audioUrl: "", lemma: "" };
const enricher = (patch: Partial<Enricher> = {}): Enricher => ({
  kaikki: {
    details: async () => details,
    verifies: async () => true,
    lookup: async (word) => {
      const { first, ...found } = FIRST[word] ?? { first: "" };
      return { word, source: { gender: "", ipa: "" }, meanings: first ? [{ term: first, source: "", context: "", verified: true }] : [], ...found };
    },
  },
  example: async () => null,
  ai: async () => null,
  lingua: async () => null,
  ...patch,
});

/** A deck whose cards were checked with the rules before these. */
async function oldDeck(cards: NewCard[], mode: Mode = "fres") {
  const client = createClient({ url: ":memory:" });
  const repo = new DeckRepo(client);
  const deck = await repo.createDeck(OWNER, { name: "Top 100", mode, articleMode: "definite" });
  const { ids } = await repo.addCards(OWNER, deck.id, cards.map((card) => ({ verifiedVersion: SHOWN_VERSION, ...card })));
  await client.execute("UPDATE cards SET enriched_at = '2026-12-01T00:00:00.000Z'");
  state.repo = repo;
  const card = async (index: number) => (await repo.getCard(OWNER, ids[index]!))!;
  return { client, repo, deck, ids, card };
}
const PAIRS: NewCard[] = [{ text: "argent", answer: "plata" }, { text: "rester", answer: "quedar" }, { text: "livre", answer: "libro" }];

describe("the recordings of a card from before", () => {
  const said = (word: string, iso = "fra") => `https://upload.wikimedia.org/wikipedia/commons/a/ab/LL-Q150_%28${iso}%29-Ana-${encodeURIComponent(word)}.wav`;
  const checked = async (card: NewCard, found: Record<string, string> = {}, verifiedVersion = VERIFY_VERSION - 1) => {
    const asked: string[] = [];
    const { card: stored, deck } = await oldDeck([{ verifiedVersion, ...card }]);
    const lingua: Enricher["lingua"] = async (word) => {
      asked.push(word);
      return found[word] ? { url: found[word]!, credit: "Ana · CC0" } : null;
    };
    const patch = await buildEnrichment(await stored(0), deck, enricher({ lingua }));
    return { asked, fr: patch.audioUrl, credit: patch.audioCredit, es: patch.audioUrlEs };
  };

  it("are looked up again when they say another word", async () => {
    const sont: NewCard = { text: "sont", answer: "son", audioUrl: said("être"), audioCredit: "Bea · CC0", audioUrlEs: said("ser", "spa") };
    expect(await checked(sont, { sont: said("sont"), son: said("son", "spa") })).toEqual({
      asked: ["sont", "son"], fr: said("sont"), credit: "Ana · CC0", es: said("son", "spa"),
    });
    // Rather none than a wrong one.
    expect(await checked(sont)).toEqual({ asked: ["sont", "son"], fr: "", credit: "", es: "" });
    expect((await checked({ text: "marché", answer: "mercado", audioUrl: said("marche"), audioUrlEs: said("mercado", "spa") })).fr).toBe("");
  });

  it("stay when they say the word, or sound the same", async () => {
    const same = { asked: [], fr: undefined, credit: undefined, es: undefined };
    expect(await checked({ text: "gants", answer: "guantes", audioUrl: said("gant"), audioUrlEs: said("guantes", "spa") })).toEqual(same);
    expect(await checked({ text: "Suisse", answer: "Suiza", audioUrl: "https://upload.wikimedia.org/wikipedia/commons/a/ab/Fr-Suisse.ogg", audioUrlEs: said("suiza", "spa") })).toEqual(same);
  });
});

describe("a better translation", () => {
  const offer = async (text: string, answer: string, patch: Partial<Enricher> = {}, verifiedVersion = SHOWN_VERSION, mode: Mode = "fres") => {
    const { card, deck } = await oldDeck([{ text, answer, verifiedVersion }], mode);
    const { better, verifiedVersion: version } = await buildEnrichment(await card(0), deck, enricher(patch));
    return [better, version];
  };

  it("is offered for a card from before, and changes nothing by itself", async () => {
    expect(await offer("argent", "plata")).toEqual(["dinero", VERIFY_VERSION]);
    const { repo, deck, card } = await oldDeck(PAIRS);
    expect(await enrichDeck(deck, 10, repo, enricher())).toEqual({ processed: 3, remaining: 0 });
    expect([(await card(0)).answer, (await card(0)).better, (await card(1)).better, (await card(2)).better]).toEqual(["plata", "dinero", "quedarse", ""]);
  });

  it("is none when the card already says it, or says it without its accent", async () => {
    expect(await offer("argent", "plata, dinero")).toEqual(["", VERIFY_VERSION]);
    expect(await offer("café", "Cafe")).toEqual(["", VERIFY_VERSION]);
    expect(await offer("livre", "el libro")).toEqual(["", VERIFY_VERSION]);
    expect(await offer("plupart", "mayoría")).toEqual(["", VERIFY_VERSION]);
    expect(await offer("laver", "to wash", {}, undefined, "fren")).toEqual(["", VERIFY_VERSION]);
  });

  it("is not offered again to those who kept theirs, unless it is no meaning of the word", async () => {
    const both = { lookup: async () => ({ word: "argent", source: { gender: "" as const, ipa: "" }, meanings: ["dinero", "plata"].map((term) => ({ term, source: "", context: "", verified: true })) }) };
    const kaikki = { ...enricher().kaikki, ...both };
    expect(await offer("argent", "plata", { kaikki })).toEqual(["dinero", VERIFY_VERSION]);
    expect(await offer("argent", "plata", { kaikki }, 3)).toEqual(["", VERIFY_VERSION]);
    expect(await offer("argent", "caber", { kaikki }, 3)).toEqual(["dinero", VERIFY_VERSION]);
  });

  it("is never one of another word, nor offered for a new card", async () => {
    expect(await offer("ca", "California")).toEqual(["", VERIFY_VERSION]);
    expect(await offer("argent", "plata", {}, 0)).toEqual([undefined, VERIFY_VERSION]);
  });

  it("waits for another time when the dictionary is unsure or somebody waits for the card", async () => {
    expect(await offer("maison", "hogar")).toEqual([undefined, SHOWN_VERSION]);
    expect(await offer("argent", "plata", { hurry: true })).toEqual([undefined, SHOWN_VERSION]);
  });
});

describe("a pasted pair that starts with capitals", () => {
  const stored = async (text: string, answer: string, mode: Mode = "fres", patch: Partial<Enricher> = {}) => {
    const { repo, deck, card } = await oldDeck([{ text, answer, verifiedVersion: 0 }], mode);
    await enrichDeck(deck, 10, repo, enricher(patch));
    const { text: front, answer: back, verifiedVersion } = await card(0);
    return [front, back, verifiedVersion];
  };

  it("is written as in the dictionary when that has the pair", async () => {
    expect(await stored("Chat", "Gato")).toEqual(["chat", "gato", VERIFY_VERSION]);
    expect(await stored("Chat", "Gato, Minino")).toEqual(["chat", "gato, minino", VERIFY_VERSION]);
    expect(await stored("Gato", "Chat", "esfr")).toEqual(["gato", "chat", VERIFY_VERSION]);
  });

  it("is written so too with a translation of one's own that is no name", async () => {
    expect(await stored("Chat", "Minino")).toEqual(["chat", "minino", VERIFY_VERSION]);
    expect(await stored("Chat", "bola de pelo")).toEqual(["chat", "bola de pelo", VERIFY_VERSION]);
  });

  it("keeps them in names and in pairs of one's own", async () => {
    expect(await stored("Pierre", "Pedro")).toEqual(["Pierre", "Pedro", VERIFY_VERSION]);
    expect(await stored("Suisse", "Suiza")).toEqual(["Suisse", "Suiza", VERIFY_VERSION]);
    expect(await stored("Chat", "Félix")).toEqual(["Chat", "Félix", VERIFY_VERSION]);
  });

  it("waits when the dictionary is unsure or somebody waits for the card", async () => {
    expect(await stored("Maison", "Casa")).toEqual(["Maison", "Casa", SHOWN_VERSION]);
    expect(await stored("Chat", "Gato", "fres", { hurry: true })).toEqual(["Chat", "Gato", SHOWN_VERSION]);
  });
});

describe("a card without its sentence", () => {
  const version = async (patch: Partial<Enricher>) => {
    const { card, deck } = await oldDeck([{ text: "livre", answer: "libro" }]);
    return (await buildEnrichment(await card(0), deck, enricher(patch))).verifiedVersion;
  };
  const unanswered: Enricher["example"] = async () => ({ fr: "", es: "", source: "tatoeba", unanswered: true });

  it("is finished later when nobody could be asked for one, but not when there is none", async () => {
    expect(await version({ example: unanswered })).toBe(SHOWN_VERSION);
    expect(await version({})).toBe(VERIFY_VERSION);
    const ai: Enricher["ai"] = async () => ({ gender: "", femForm: "", plural: "", pos: "", exampleFr: "Je lis un livre.", exampleEs: "Leo un libro.", falseFriend: false, note: "" });
    expect(await version({ example: unanswered, ai })).toBe(VERIFY_VERSION);
  });

  it("is looked at once an hour, not on every page", async () => {
    const { repo, deck, ids } = await oldDeck([{ text: "livre", answer: "libro" }]);
    await enrichDeck(deck, 10, repo, enricher({ example: unanswered }));
    expect((await repo.cardsToEnrich(deck.id, 0)).remaining).toBe(0);
    expect((await repo.cardsToEnrich(deck.id, 0, { now: new Date(Date.now() + VERIFY_RETRY_MS + 1000) })).remaining).toBe(1);
    expect(await verifyCards(repo, OWNER, ids, enricher())).toEqual([]);
  });
});

describe("taking the offers over", () => {
  async function offered() {
    const made = await oldDeck([...PAIRS, { text: "argent", answer: "dinero", verifiedVersion: VERIFY_VERSION }].slice(0, 3));
    await enrichDeck(made.deck, 10, made.repo, enricher());
    return made;
  }

  it("changes the chosen cards, which the page then completes, and keeps the progress", async () => {
    const { repo, deck, ids, card, client } = await offered();
    await client.execute({ sql: "INSERT INTO card_progress (user_id, card_id, fsrs, due, updated_at) VALUES (?, ?, '{\"reps\":4}', '2027-01-01', '2026-12-01')", args: [OWNER, ids[0]!] });
    expect(await repo.takeBetter(OWNER, deck.id, new Set([ids[0]!, "no-card"]))).toBe(1);
    expect(await card(0)).toMatchObject({ text: "argent", answer: "dinero", better: "", enrichedAt: "" });
    expect((await client.execute("SELECT fsrs FROM card_progress")).rows.map((row) => row.fsrs)).toEqual(['{"reps":4}']);
    // The other one keeps its translation and is not offered again.
    expect(await card(1)).toMatchObject({ answer: "quedar", better: "" });
    expect((await repo.cardsToEnrich(deck.id, 0)).remaining).toBe(1);
  });

  it("leaves a card alone when the deck already has that one", async () => {
    const { repo, deck, card, ids } = await oldDeck([PAIRS[0]!, { text: "argent", answer: "dinero" }]);
    await enrichDeck(deck, 10, repo, enricher());
    expect(await repo.takeBetter(OWNER, deck.id, new Set(ids))).toBe(0);
    expect(await card(0)).toMatchObject({ answer: "plata", better: "" });
  });

  it("is for those who may edit the deck", async () => {
    const { client, repo, deck, ids, card } = await offered();
    expect(await repo.takeBetter(FRIEND, deck.id, new Set(ids))).toBe(0);
    const groups = new GroupRepo(client);
    const made = await groups.createGroup(OWNER, { name: "Club" });
    if (!made.ok) throw new Error(made.error);
    const club = made.value.id;
    await client.execute({ sql: "INSERT INTO group_members (group_id, user_id, role, joined_at) VALUES (?, ?, 'member', '2026-12-01')", args: [club, FRIEND] });
    await groups.shareDeck(OWNER, deck.id, club, "view");
    expect((await repo.getDeck(FRIEND, deck.id))?.access).toBe("view");
    expect(await repo.takeBetter(FRIEND, deck.id, new Set(ids))).toBe(0);
    expect((await card(0)).better).toBe("dinero");
    await groups.shareDeck(OWNER, deck.id, club, "edit");
    expect(await repo.takeBetter(FRIEND, deck.id, new Set(ids))).toBe(2);
    expect((await card(0)).answer).toBe("dinero");
  });

  it("is over once the deck is turned round or the card is edited", async () => {
    const { repo, deck, ids, card } = await offered();
    await repo.updateCard(OWNER, ids[0]!, { answer: "pasta" });
    expect((await card(0)).better).toBe("");
    await repo.updateDeck(OWNER, deck.id, { mode: "esfr" });
    expect(await card(1)).toMatchObject({ text: "quedar", answer: "rester", better: "" });
  });

  it("works from the page of the deck", async () => {
    const { deck, ids, card } = await offered();
    const post = (body: string, query = "", email: string | null = OWNER, id = deck.id) =>
      POST({ params: { id }, locals: { user: email ? { email } : null, locale: "es" }, request: new Request(`http://x/api/decks/${id}/better${query}`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body }) } as unknown as Parameters<typeof POST>[0]) as Promise<Response>;
    expect((await post(`card=${ids[0]}`, "", null)).status).toBe(401);
    expect(translateMessage(new URL((await post("", "", FRIEND)).headers.get("location")!, "http://x").searchParams.get("error")!, "es")).not.toMatch(/not found/i);
    expect((await card(0)).better).toBe("dinero");
    expect((await post(`card=${ids[0]}`)).headers.get("location")).toBe(`/app/decks/${deck.id}?notice=translations-changed`);
    expect([(await card(0)).answer, (await card(1)).answer]).toEqual(["dinero", "quedar"]);

    const second = await offered();
    const kept = await post(`card=${second.ids[0]}`, "?keep=1", OWNER, second.deck.id);
    expect(kept.headers.get("location")).toBe(`/app/decks/${second.deck.id}?notice=translations-kept`);
    expect(await second.card(0)).toMatchObject({ answer: "plata", better: "" });
  });

  it("is told in both languages", () => {
    for (const locale of ["es", "en"] as const) for (const text of Object.values(getDict(locale).deck.better)) expect(text).toBeTruthy();
  });
});

describe("the sentence of a card whose translation changes", () => {
  const LIBRA: NewCard = { text: "livre", answer: "libra", exampleFr: "Une livre de beurre.", exampleEs: "Una libra de mantequilla." };

  it("goes when it says the old meaning, and stays when it says the new one too or is written anew", async () => {
    const edit = async (patch: Record<string, string>, first: Partial<NewCard> = {}) => {
      const { repo, ids } = await oldDeck([{ ...LIBRA, ...first }]);
      return (await repo.updateCard(OWNER, ids[0]!, patch))!.exampleEs;
    };
    expect(await edit({ answer: "libro" })).toBe("");
    expect(await edit({ answer: "libro" }, { exampleEs: "El libro pesa una libra." })).toBe("El libro pesa una libra.");
    expect(await edit({ answer: "libro", exampleFr: "Le livre est là.", exampleEs: "El libro está ahí." })).toBe("El libro está ahí.");
    // One that never said the word on the card is not about its meaning: it stays.
    expect(await edit({ answer: "libro" }, { exampleEs: "Medio kilo de mantequilla." })).toBe("Medio kilo de mantequilla.");
  });

  it("is searched again by the page when the check of the edit could not", async () => {
    const { repo, deck, ids } = await oldDeck([{ ...LIBRA, verifiedVersion: VERIFY_VERSION }]);
    const edited = (await repo.updateCard(OWNER, ids[0]!, { answer: "libro" }))!;
    await verifyEdited(repo, OWNER, edited, enricher({ example: async () => ({ fr: "", es: "", source: "tatoeba", unanswered: true }) }));
    expect(await repo.getCard(OWNER, ids[0]!)).toMatchObject({ answer: "libro", verifiedVersion: SHOWN_VERSION, enrichedAt: "" });
    expect((await repo.cardsToEnrich(deck.id, 0)).remaining).toBe(1);
  });
});

it("a copy of a deck keeps what is known about both words", async () => {
  const { repo, deck } = await oldDeck([{ text: "lunettes", answer: "gafas", pos: "noun", targetGender: "f", pluralOnly: true, otherPlural: true, otherEpicene: true }]);
  const copy = (await repo.duplicateDeck(OWNER, deck.id))!;
  expect((await repo.listCards(OWNER, copy.id))[0]).toMatchObject({ text: "lunettes", pluralOnly: true, otherPlural: true, otherEpicene: true });
});

beforeEach(() => {
  state.repo = null;
});
