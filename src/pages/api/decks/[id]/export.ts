import type { APIRoute } from "astro";
import { errorResponse } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { cardsToTsv } from "../../../../lib/tsv";

export const prerender = false;

/** GET /api/decks/[id]/export — the deck as a TSV download. */
export const GET: APIRoute = async ({ locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, params.id ?? "");
  if (!deck) return errorResponse("Deck not found.", 404);
  const cards = await repo.listCards(email, deck.id);
  const filename =
    (deck.name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "deck") + ".tsv";
  return new Response(cardsToTsv(cards), {
    headers: {
      "Content-Type": "text/tab-separated-values; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
};
