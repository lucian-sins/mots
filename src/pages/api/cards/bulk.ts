import type { APIRoute } from "astro";
import { runCardBulk } from "../../../lib/bulk";
import { errorResponse, json, readBody } from "../../../lib/api";
import { getDeckRepo } from "../../../lib/decks";

export const prerender = false;

/**
 * POST /api/cards/bulk  (JSON)
 *   { op: "delete" | "move" | "copy" | "reset-progress", ids: string[], targetDeckId? }
 * At most 200 ids. Every id is checked on its own; answers
 * { done: string[], skipped: { id, reason }[], created? }.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  if (!isJson) return errorResponse("Unknown action.", 400);

  const outcome = await runCardBulk(getDeckRepo(), email, data);
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  return json(outcome.result);
};
