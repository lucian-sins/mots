import type { APIRoute } from "astro";
import { errorResponse, readBody, str } from "../../../../lib/api";
import { getDeckRepo } from "../../../../lib/decks";
import { done, failed, safeReturn } from "../../../../lib/forms";
import { getGroups, isSharePermission } from "../../../../lib/groups";
import { notifyShared } from "../../../../lib/notify";

export const prerender = false;

/**
 * POST /api/decks/[id]/sharing
 *   op=share     { groupId, permission: view | edit }   (deck owner)
 *   op=unshare   { groupId }                            (deck owner)
 *   op=study     { studying: on | off }                 (members of a shared deck)
 *   op=copy      { }                                    → new personal deck
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const deckId = params.id ?? "";
  const { isJson, data } = await readBody(request);
  const back = safeReturn(data.redirect, `/app/decks/${deckId}`);
  const decks = getDeckRepo();
  const deck = await decks.getDeck(email, deckId);
  if (!deck) return failed(isJson, "/app", "Deck not found.", 404);

  switch (str(data.op)) {
    case "share": {
      const permission = str(data.permission) || "view";
      if (!isSharePermission(permission)) return failed(isJson, back, "Unknown action.", 400);
      const result = await getGroups().shareDeck(email, deckId, str(data.groupId), permission);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      if (result.value.given) await notifyShared(email, str(data.groupId), [deckId]);
      return done(isJson, back, "deck-shared");
    }
    case "unshare": {
      const result = await getGroups().unshareDeck(email, deckId, str(data.groupId));
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "deck-unshared");
    }
    case "study": {
      const studying = str(data.studying) !== "off";
      if (!(await decks.setStudying(email, deckId, studying))) {
        return failed(isJson, back, "Unknown action.", 400);
      }
      return done(isJson, back, studying ? "deck-studying" : "deck-not-studying");
    }
    case "copy": {
      const copy = await decks.duplicateDeck(email, deckId);
      if (!copy) return failed(isJson, back, "Deck not found.", 404);
      return done(isJson, `/app/decks/${copy.id}`, "deck-copied", { id: copy.id });
    }
    default:
      return failed(isJson, back, "Unknown action.", 400);
  }
};
