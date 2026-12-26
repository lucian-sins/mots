/** What the study sheet and the "Continuar" rows need from the server. */

import { commonGrammar } from "./common-words";
import { getDeckRepo } from "./decks";
import type { LearntLang } from "./lang";
import { getStudy } from "./study";
import { type Eligible, eligibleCounts } from "./study-modes";
import { type StudySession, getStudySessions } from "./study-sessions";

export interface SheetDeck {
  id: string;
  name: string;
  emoji: string;
  color: string;
  cover: string;
  due: number;
  fresh: number;
  eligible: Eligible;
}

export async function loadStudyOptions(email: string, lang: LearntLang): Promise<SheetDeck[]> {
  const repo = getDeckRepo();
  const decks = await repo.listStudyDecks(email, lang);
  // Counts and cards for every deck in two queries (the decks come from a visibility-checked query).
  const [counts, cardsByDeck] = await Promise.all([
    getStudy().deckCounts(email, new Date(), decks.map((d) => d.id)),
    repo.listCardsForDecks(email, decks.map((d) => d.id)),
  ]);
  // A deck without cards has nothing to study: it would only lead to an empty round.
  const withCards = decks.filter((d) => (cardsByDeck.get(d.id) ?? []).length > 0);
  return Promise.all(
    withCards.map(async (d) => ({
      id: d.id,
      name: d.name,
      emoji: d.emoji,
      color: d.color,
      cover: d.cover,
      due: counts.get(d.id)?.due ?? 0,
      fresh: counts.get(d.id)?.fresh ?? 0,
      eligible: eligibleCounts(cardsByDeck.get(d.id) ?? [], d, commonGrammar),
    })),
  );
}

export interface ContinueRow {
  session: StudySession;
  deck: { id: string; name: string; emoji: string; color: string; cover: string } | null;
}

/**
 * The user's unfinished sessions in a language with their deck (a deck deleted meanwhile drops its sessions from the list).
 * With `limit`, decks are only looked up until that many rows are found (the home page shows one).
 */
export async function loadContinueRows(email: string, lang: LearntLang, limit?: number): Promise<ContinueRow[]> {
  const repo = getDeckRepo();
  const sessions = (await getStudySessions().listUnfinished(email)).filter((session) => session.lang === lang);
  if (limit !== undefined) {
    const rows: ContinueRow[] = [];
    for (const session of sessions) {
      if (rows.length >= limit) break;
      const deckId = session.deckIds[0] ?? "";
      const deck = deckId ? await repo.getDeck(email, deckId) : null;
      if (deckId && !deck) continue;
      rows.push({ session, deck: deck && { id: deck.id, name: deck.name, emoji: deck.emoji, color: deck.color, cover: deck.cover } });
    }
    return rows;
  }
  const decks = await Promise.all(
    sessions.map((session) => {
      const deckId = session.deckIds[0] ?? "";
      return deckId ? repo.getDeck(email, deckId) : null;
    }),
  );
  const rows: ContinueRow[] = [];
  sessions.forEach((session, i) => {
    const deck = decks[i];
    if ((session.deckIds[0] ?? "") && !deck) return;
    rows.push({ session, deck: deck && { id: deck.id, name: deck.name, emoji: deck.emoji, color: deck.color, cover: deck.cover } });
  });
  return rows;
}
