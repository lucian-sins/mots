import type { APIRoute } from "astro";
import { runDeckBulk } from "../../../lib/bulk";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getDeckRepo } from "../../../lib/decks";
import { getGroups } from "../../../lib/groups";
import { notifyShared } from "../../../lib/notify";

export const prerender = false;

/**
 * POST /api/decks/bulk  (JSON)
 *   { op: "archive" | "unarchive" | "pin" | "unpin" | "duplicate" | "share" | "stop-studying" | "delete",
 *     ids: string[], groupId?, permission? }
 * At most 200 ids. Every id is checked on its own; answers
 * { done: string[], skipped: { id, reason }[], created? }.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  if (!isJson) return errorResponse("Unknown action.", 400);

  const outcome = await runDeckBulk(getDeckRepo(), getGroups(), email, data);
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  if (outcome.given?.length) await notifyShared(email, str(data.groupId), outcome.given);
  return json(outcome.result);
};
