import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../lib/api";
import { getChallenges } from "../../../lib/challenges";
import { commonGrammar } from "../../../lib/common-words";
import { getDeckRepo } from "../../../lib/decks";
import { type CardGame, type GameMode, canPlay, interleave, isGameMode } from "../../../lib/games";
import { activeLang } from "../../../lib/learning";
import { toPlayable as playable } from "../../../lib/study-modes";
import { type StudyCard, getStudy } from "../../../lib/study";
import { VERIFY_VERSION, articleFacts } from "../../../lib/articles";
import { verifyCards } from "../../../lib/enrich";
import { limitRoute } from "../../../lib/request-limit";
import { userKey } from "../../../lib/user-key";

export const prerender = false;

/** Games that only make sense for some cards → practice pool filtered for them. */
const FILTERED: Partial<Record<GameMode, CardGame>> = {
  gender: "gender",
  article: "article",
  morph: "morph",
  plural: "plural",
  conjugation: "conjugation",
  cloze: "cloze",
};

/**
 * GET /api/study/queue
 *   ?deck=<id>        one deck (default: every deck the user studies in the language on screen)
 *   &mode=<game>      mix (default), write, choice, pairs, gender, …
 *   &size=<n>         cards per round (5–30, default 10; flip: whole queue)
 *   &cards=<id,id>    exactly these cards ("repeat my mistakes")
 *   &challenge=<id>   a class challenge
 *   &practice=1       practise even when nothing is due
 */
export const GET: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "queue", 60);
  if (limited) return limited;
  const url = new URL(request.url);
  const deckId = url.searchParams.get("deck") ?? "";
  const modeParam = url.searchParams.get("mode") ?? "mix";
  const mode: GameMode = isGameMode(modeParam) ? modeParam : "mix";
  const size = Math.max(5, Math.min(30, Number(url.searchParams.get("size")) || 10));
  const cardIds = (url.searchParams.get("cards") ?? "").split(",").map((s) => s.trim()).filter(Boolean).slice(0, 50);
  const challengeId = url.searchParams.get("challenge") ?? "";
  const practice = url.searchParams.get("practice") === "1";

  const repo = getDeckRepo();
  const study = getStudy();
  const lang = activeLang(locals.user);
  const deck = deckId ? await repo.getDeck(email, deckId) : null;
  if (deckId && !deck) return errorResponse("Deck not found.", 404);

  let cards: StudyCard[];
  let challenge: { id: string; title: string } | null = null;
  if (challengeId) {
    const found = await getChallenges().get(email, challengeId);
    if (!found) return errorResponse("Challenge not found.", 404);
    challenge = { id: found.id, title: found.title };
    cards = await study.practiceQueue(email, { cardIds: found.cardIds, size: 30 });
  } else if (cardIds.length > 0) {
    cards = await study.practiceQueue(email, { cardIds, size: 50 });
  } else if (FILTERED[mode]) {
    const game = FILTERED[mode]!;
    const decksById = new Map((await repo.listStudyDecks(email, lang)).map((d) => [d.id, d]));
    if (deck) decksById.set(deck.id, deck);
    cards = await study.practiceQueue(email, {
      deckId: deckId || null,
      lang,
      size,
      filter: (card) => {
        const d = decksById.get(card.deckId);
        return d ? canPlay(game, playable(card, d.mode, commonGrammar)) : false;
      },
    });
  } else {
    const queue = await study.buildQueue(email, deckId || null, new Date(), locals.timeZone, lang);
    cards = mode === "flip" ? queue.cards : queue.cards.slice(0, mode === "pairs" ? Math.max(size, 10) : size);
    if (cards.length === 0 && practice) {
      cards = await study.practiceQueue(email, { deckId: deckId || null, lang, size });
    }
  }

  // Cards not yet verified with the newest rules are checked now (a few, within a time budget), so the
  // first session after an update already shows the right articles; the rest happens in the background.
  const stale = cards.filter((c) => c.verifiedVersion < VERIFY_VERSION).slice(0, 8);
  if (stale.length > 0) {
    const fresh = new Map((await verifyCards(repo, email, stale.map((c) => c.id))).map((c) => [c.id, c]));
    cards = cards.map((c) => {
      const row = fresh.get(c.id);
      if (!row) return c;
      return {
        ...c,
        text: row.text,
        answer: row.answer,
        sourceGender: row.sourceGender,
        targetGender: row.targetGender,
        pos: row.pos,
        af: articleFacts(row, c.mode),
        plural: row.plural,
        femForm: row.femForm,
        grammar: commonGrammar(row, c.mode),
        exampleFr: row.exampleFr,
        exampleEs: row.exampleEs,
        ipa: row.ipa || c.ipa,
      };
    });
  }

  // The deck owner is sent as an opaque key, never an email (shared decks belong to somebody else).
  const publicDeck = deck ? { ...deck, userId: userKey(deck.userId) } : deck;
  return json({ cards: mode === "flip" || cardIds.length ? cards : interleave(cards), deck: publicDeck, mode, challenge });
};
