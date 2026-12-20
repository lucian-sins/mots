/**
 * Pure rules of the Home deck list (proposal §f): which bulk actions a mixed
 * selection of own and shared-with-me decks allows, and how rows are ordered
 * after pin / archive / duplicate without asking the server again.
 */

export type DeckAction = "pin" | "archive" | "duplicate" | "share" | "delete" | "restore";

export interface DeckRowLike {
  id: string;
  createdAt: string;
  pinnedAt: string | null;
}

/** Pinned first (most recently pinned on top), then newest first: the order `listDecks` returns. */
export function sortDecks<T extends DeckRowLike>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    if (!a.pinnedAt !== !b.pinnedAt) return a.pinnedAt ? -1 : 1;
    if (a.pinnedAt && b.pinnedAt && a.pinnedAt !== b.pinnedAt) return a.pinnedAt < b.pinnedAt ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0;
  });
}

/**
 * Why an action is unavailable for this selection, or null when it applies.
 * Shared-with-me decks can only be duplicated: everything else is the owner's call.
 */
export function deckActionBlock(action: DeckAction, sel: { owned: number; shared: number }): "ownerOnly" | null {
  if (action === "duplicate") return null;
  return sel.shared > 0 ? "ownerOnly" : null;
}

/** "Fijar" when any selected deck is not pinned yet, "Quitar" when all are. */
export function pinMode(rows: readonly { pinnedAt: string | null }[]): "pin" | "unpin" {
  return rows.length > 0 && rows.every((row) => row.pinnedAt) ? "unpin" : "pin";
}
