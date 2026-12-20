import type { APIRoute } from "astro";
import { MAX_BULK_IDS } from "../../../lib/bulk";
import { errorResponse, json } from "../../../lib/api";
import { getDeckRepo } from "../../../lib/decks";

export const prerender = false;

function list(value: string | null): string[] | null {
  if (value === null) return null;
  return [...new Set(value.split(",").map((id) => id.trim()).filter(Boolean))];
}

/**
 * GET /api/decks/impact?deckIds=a,b  or  ?cardIds=a,b   (at most 200 ids)
 * What deleting them would cost: { decks, cards, learners }, where learners
 * are the *other* users who have progress on those cards. Only decks the user
 * owns and cards they can edit count, since those are the ones they can delete.
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);

  const deckIds = list(url.searchParams.get("deckIds"));
  const cardIds = list(url.searchParams.get("cardIds"));
  const ids = deckIds ?? cardIds;
  if (!ids || ids.length === 0 || (deckIds && cardIds)) return errorResponse("Nothing selected.", 400);
  if (ids.length > MAX_BULK_IDS) {
    return errorResponse(`Select at most ${MAX_BULK_IDS} items at once.`, 400);
  }

  const impact = await getDeckRepo().learnersAffected(email, deckIds ? { deckIds } : { cardIds: ids });
  return json(impact);
};
