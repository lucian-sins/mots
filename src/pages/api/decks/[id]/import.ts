import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { parseDeckTsv } from "../../../../lib/tsv";
import { getKaikki } from "../../../../lib/kaikki";
import { learntLang, otherLang } from "../../../../lib/lang";
import { frenchSide, normalizeEntry, PHRASE_REFUSED, screenHeadwords } from "../../../../lib/headword";
import { translateMessage } from "../../../../i18n";
import { getGroups } from "../../../../lib/groups";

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
  if (deck.access === "view") return errorResponse("You can only view this deck.", 403);

  const { data } = await readBody(request);
  const tsv = typeof data.tsv === "string" ? data.tsv : "";
  if (!tsv.trim()) return errorResponse("Paste some TSV or choose a file first.", 400);
  if (tsv.length > MAX_CHARS) return errorResponse("File too large (max ~500 KB).", 400);

  const parsed = parseDeckTsv(tsv, deck.mode);
  if (parsed.rows.length > MAX_ROWS) {
    return errorResponse(`Too many rows at once (max ${MAX_ROWS}).`, 400);
  }

  // Phrases are refused (a headword of the dictionary such as "pomme de terre" is fine); articles are dropped.
  const screened = await screenHeadwords(
    parsed.rows.map((row) => normalizeEntry(row, deck.mode, { concise: true })),
    deck.mode,
    (french, other) => getKaikki().isFrenchSide(french, other, otherLang(deck.mode), learntLang(deck.mode)),
  );
  // The row number counts the rows that parsed (blank and bad lines are not rows).
  const phraseErrors = screened.refused.map((row, i) => ({
    line: screened.refusedAt[i]! + 1,
    reason: `${PHRASE_REFUSED.replace(/\.$/, "")}: ${frenchSide(row, deck.mode)}`,
  }));
  const result = await repo.addCards(email, deckId, screened.accepted);
  if (result.added > 0) {
    await getGroups().addDeckActivity(deckId, email, "cards_added", `${result.added}|${deck.name}`);
  }
  return json({
    added: result.added,
    skipped: result.skipped,
    errors: [...parsed.errors, ...phraseErrors].map((issue) => ({
      ...issue,
      reason: issue.reason
        .split("; ")
        .map((part) => translateMessage(part, locals.locale))
        .join("; "),
    })),
  });
};
