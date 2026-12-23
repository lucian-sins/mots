/**
 * A card-edit form that failed validation goes back to the deck page with the error and what the user typed,
 * so the card sheet reopens with the same values (never a bare JSON page).
 */

export const DRAFT_FIELDS = ["text", "answer", "ipa", "sourceGender", "targetGender", "exampleFr", "exampleEs", "plural", "femForm", "note"] as const;
export type DraftField = (typeof DRAFT_FIELDS)[number];
export type CardDraft = Partial<Record<DraftField, string>> & { falseFriend?: boolean };

const MAX = 300;

/** Redirect target: deck page, error banner, draft values, and the card sheet opened via #card-<id>. */
export function editFailureUrl(deckId: string, cardId: string, error: string, data: Record<string, unknown>): string {
  const draft: CardDraft = {};
  for (const key of DRAFT_FIELDS) {
    if (typeof data[key] === "string") draft[key] = (data[key] as string).slice(0, MAX);
  }
  draft.falseFriend = data.falseFriend === "on" || data.falseFriend === true;
  const params = new URLSearchParams({ error, editCard: cardId, draft: JSON.stringify(draft) });
  return `/app/decks/${encodeURIComponent(deckId)}?${params}#card-${encodeURIComponent(cardId)}`;
}

/** Parse the `draft` query value back (anything unexpected is ignored). */
export function readDraft(raw: string | null | undefined): CardDraft | null {
  if (!raw || raw.length > 4000) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const out: CardDraft = {};
    for (const key of DRAFT_FIELDS) {
      const v = (value as Record<string, unknown>)[key];
      if (typeof v === "string") out[key] = v.slice(0, MAX);
    }
    out.falseFriend = (value as Record<string, unknown>).falseFriend === true;
    return out;
  } catch {
    return null;
  }
}
