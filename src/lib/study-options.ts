/** What the study sheet and the "Continuar" rows need from the server. */

import { getDeckRepo } from "./decks";
import { getStudy } from "./study";
import { type Eligible, eligibleCounts } from "./study-modes";
import { type StudySession, getStudySessions } from "./study-sessions";

export interface SheetDeck {
  id: string;
  name: string;
  emoji: string;
  color: string;
  due: number;
  fresh: number;
  eligible: Eligible;
}

export async function loadStudyOptions(email: string): Promise<SheetDeck[]> {
  const repo = getDeckRepo();
  const decks = await repo.listStudyDecks(email);
  const counts = await getStudy().deckCounts(email, new Date(), decks.map((d) => d.id));
  return Promise.all(
    decks.map(async (d) => ({
      id: d.id,
      name: d.name,
      emoji: d.emoji,
      color: d.color,
      due: counts.get(d.id)?.due ?? 0,
      fresh: counts.get(d.id)?.fresh ?? 0,
      eligible: eligibleCounts(await repo.listCards(email, d.id), d),
    })),
  );
}

export interface ContinueRow {
  session: StudySession;
  deck: { id: string; name: string; emoji: string; color: string } | null;
}

/** The user's unfinished sessions with their deck (a deck deleted meanwhile drops its sessions from the list). */
export async function loadContinueRows(email: string): Promise<ContinueRow[]> {
  const repo = getDeckRepo();
  const rows: ContinueRow[] = [];
  for (const session of await getStudySessions().listUnfinished(email)) {
    const deckId = session.deckIds[0] ?? "";
    const deck = deckId ? await repo.getDeck(email, deckId) : null;
    if (deckId && !deck) continue;
    rows.push({ session, deck: deck && { id: deck.id, name: deck.name, emoji: deck.emoji, color: deck.color } });
  }
  return rows;
}
