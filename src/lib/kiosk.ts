/**
 * The kiosk: ready-made decks of 20 words for every language that can be learnt (src/data/kiosk.ts), in three levels.
 * Whoever takes one gets a deck of their own, like any other. Its cards come complete, from the app's own lists: nothing
 * is asked of a dictionary, and the recordings are known by name. Server only.
 */

import { createHash } from "node:crypto";
import { FRIENDS, OWN_DECKS, TOPICS, TOPIC_COLUMNS } from "../data/kiosk";
import { KIOSK_SOUNDS } from "../data/kiosk-sounds";
import { VERIFY_VERSION } from "./articles";
import { commonDetails } from "./common-words";
import { type CoverKey, RANDOM_COVER, isCoverKey, scenesOf } from "./deck-covers";
import { type Card, DeckRepo, type NewCard } from "./decks";
import { type Enricher, buildEnrichment } from "./enrich";
import type { KioskLevel } from "./kiosk-shelf";
import { type LearntLang, type Mode, type OwnLang, defaultArticles, flipMode, learntLang, modeOf, otherLang } from "./lang";
import type { Recording } from "./lingualibre";
import { askNobody, findExample } from "./tatoeba";

export interface KioskWord {
  /** In the language that is learnt. */
  word: string;
  /** In the learner's own. */
  meaning: string;
}

export interface KioskDeck {
  key: string;
  level: KioskLevel;
  /** For each language of the interface. The deck they get has the name they saw. */
  titles: Record<OwnLang, string>;
  /** Backgrounds that go with it, the best one first. */
  covers: CoverKey[];
  words: KioskWord[];
}

/** The tables of one text: a head line each, and their rows. */
function* tables(text: string): Generator<Omit<KioskDeck, "words"> & { rows: string[][] }> {
  for (const table of text.split(/^= /m).slice(1)) {
    const [head, ...rows] = table.trim().split("\n").map((line) => line.trim().split("|"));
    const [key, level, es, en, covers] = head as [string, string, string, string, string];
    yield { key, level: level.toLowerCase() as KioskLevel, titles: { es, en }, covers: covers.split(" ").filter(isCoverKey), rows };
  }
}

/** The language the words are explained in: the one of the interface, but English is learnt from Spanish. */
export const speaks = (learnt: LearntLang, locale: OwnLang): OwnLang => otherLang(modeOf(learnt, locale));

const shelves = new Map<string, KioskDeck[]>();

/** All the decks for somebody who speaks `own` and learns `learnt`, level by level. */
export function kioskDecks(learnt: LearntLang, own: OwnLang): KioskDeck[] {
  const pair = `${learnt}-${own}`;
  const known = shelves.get(pair);
  if (known) return known;
  const [from, to] = [TOPIC_COLUMNS.indexOf(own), TOPIC_COLUMNS.indexOf(learnt)];
  const topics = [...tables(TOPICS)].map(({ rows, ...deck }) => ({ ...deck, words: rows.map((row) => ({ word: row[to]!, meaning: row[from]! })) }));
  const special = [...tables(OWN_DECKS[learnt])].map(({ rows, ...deck }) => ({ ...deck, words: rows.map(([word, es, en]) => ({ word: word!, meaning: (own === "es" ? es : en)! })) }));
  const friends = (FRIENDS[learnt][own] ?? "").trim().split("\n").filter(Boolean).map((line) => line.split("|"));
  if (friends.length > 0) {
    special.push({ key: "friends", level: "b", titles: { es: "Falsos amigos", en: "False friends" }, covers: [], words: friends.map(([word, meaning]) => ({ word: word!, meaning: meaning! })) });
  }
  // Beginners start with the first words; later what only this language has comes first.
  const of = (list: KioskDeck[], level: KioskLevel) => list.filter((deck) => deck.level === level);
  const decks = [...of(topics, "a"), ...of(special, "a"), ...of(special, "b"), ...of(topics, "b"), ...of(special, "c"), ...of(topics, "c")];
  shelves.set(pair, decks);
  return decks;
}

export const kioskDeck = (learnt: LearntLang, own: OwnLang, key: string): KioskDeck | null => kioskDecks(learnt, own).find((deck) => deck.key === key) ?? null;

const FILES: Record<LearntLang, string> = { fr: "LL-Q150 (fra)", en: "LL-Q1860 (eng)", pt: "LL-Q5146 (por)" };
const sounds = new Map<LearntLang, Map<string, readonly [string, string]>>();

/** The recording of a word of the kiosk by a native speaker, or null. Wikimedia keeps a file under the md5 of its name. */
export function kioskSound(word: string, lang: LearntLang): Recording | null {
  let known = sounds.get(lang);
  if (!known) {
    known = new Map(KIOSK_SOUNDS[lang].flatMap(([speaker, licence, words]) => words.split("|").map((said) => [said, [speaker, licence]] as const)));
    sounds.set(lang, known);
  }
  const by = known.get(word);
  if (!by) return null;
  const file = `${FILES[lang]}-${by[0]}-${word.replace(/’/g, "'")}.wav`.replace(/ /g, "_");
  const hash = createHash("md5").update(file).digest("hex");
  const name = encodeURIComponent(file).replace(/[!'()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);
  return { url: `https://upload.wikimedia.org/wikipedia/commons/${hash[0]}/${hash.slice(0, 2)}/${name}`, credit: `${by[0]} · ${by[1]}` };
}

/** Our own lists instead of the dictionaries: they have every word of the kiosk, with this meaning. */
const ownLists: Enricher = {
  kaikki: {
    details: async (word, lang, hint, other, meaning) => ({ pos: "", gender: "", plural: "", femForm: "", ipa: "", audioUrl: "", lemma: "", ...(other && commonDetails(word, lang, hint ?? "", other, meaning ?? "")) }),
  },
  example: (word, wanted) => findExample(word, wanted, askNobody),
  ai: async () => null,
};

/** The direction of a deck from the kiosk: the learner's own language → the one they learn, as in a new deck. */
export const kioskMode = (learnt: LearntLang, own: OwnLang): Mode => flipMode(modeOf(learnt, own));

/**
 * The cards of a deck, complete: gender, forms, pronunciation, sentence, recording and the warning about a false friend.
 * Without a recording here the page of the deck looks for one, as it does for any other word.
 */
export async function kioskCards(deck: KioskDeck, mode: Mode): Promise<NewCard[]> {
  const learnt = learntLang(mode);
  const now = new Date().toISOString();
  return Promise.all(
    deck.words.map(async ({ word, meaning }) => {
      const card: NewCard = { text: meaning, answer: word, verifiedVersion: 0 };
      const found = await buildEnrichment({ sourceGender: "", targetGender: "", ipa: "", pos: "", note: "", audioUrl: "", audioUrlEs: "", exampleFr: "", exampleEs: "", better: "", ...card } as Card, { mode }, ownLists);
      const sound = kioskSound(word, learnt);
      return { ...card, ...found, audioUrl: sound?.url ?? "", audioCredit: sound?.credit ?? "", audioCheckedAt: sound ? now : "", enrichedAt: found.verifiedVersion === VERIFY_VERSION ? now : "" };
    }),
  );
}

/** The decks somebody took from the kiosk of this pair of languages: its key → their deck. */
export async function takenFromKiosk(repo: DeckRepo, userId: string, learnt: LearntLang, own: OwnLang): Promise<Map<string, string>> {
  const taken = await repo.kioskDecks(userId);
  return new Map(taken.filter(({ mode }) => learntLang(mode) === learnt && otherLang(mode) === own).map(({ kiosk, id }) => [kiosk, id]));
}

/** Give somebody a deck of the kiosk: the id of theirs, also when they had it already. Null: there is no such deck. */
export async function takeFromKiosk(repo: DeckRepo, userId: string, learnt: LearntLang, locale: OwnLang, key: string): Promise<string | null> {
  const own = speaks(learnt, locale);
  const wanted = kioskDeck(learnt, own, key);
  if (!wanted) return null;
  const had = (await takenFromKiosk(repo, userId, learnt, own)).get(key);
  if (had) return had;
  const mode = kioskMode(learnt, own);
  const cards = await kioskCards(wanted, mode);
  const scenes = scenesOf(learnt);
  const deck = await repo.createDeck(userId, {
    name: wanted.titles[locale],
    mode,
    articleMode: defaultArticles(mode),
    cover: RANDOM_COVER,
    fitting: wanted.covers.filter((cover) => scenes.includes(cover)),
    kiosk: key,
  });
  try {
    await repo.addCards(userId, deck.id, cards, { inOrder: true });
  } catch (error) {
    await repo.deleteDeck(userId, deck.id).catch(() => undefined); // an empty deck is no use to anybody
    throw error;
  }
  return deck.id;
}
