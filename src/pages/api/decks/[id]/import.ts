import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { parseDeckTsv } from "../../../../lib/tsv";

export const prerender = false;

const MAX_ROWS = 2000;
const MAX_CHARS = 500_000;

/** POST /api/decks/[id]/import  { tsv: string }  -> { added, skipped, errors[] } */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const deckId = params.id ?? "";

  const repo = getDeckRepo();
  const deck = await repo.getDeck(email, deckId);
  if (!deck) return errorResponse("Deck not found.", 404);

  const { data } = await readBody(request);
  const tsv = typeof data.tsv === "string" ? data.tsv : "";
  if (!tsv.trim()) return errorResponse("Paste some TSV or choose a file first.", 400);
  if (tsv.length > MAX_CHARS) return errorResponse("File too large (max ~500 KB).", 400);

  const parsed = parseDeckTsv(tsv, deck.mode);
  if (parsed.rows.length > MAX_ROWS) {
    return errorResponse(`Too many rows at once (max ${MAX_ROWS}).`, 400);
  }

  const result = await repo.addCards(email, deckId, parsed.rows);
  return json({
    added: result.added,
    skipped: result.skipped,
    errors: parsed.errors,
  });
};
