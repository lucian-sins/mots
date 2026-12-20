import type { APIRoute } from "astro";
import { runMemberBulk } from "../../../../lib/bulk";
import { errorResponse, json, readBody } from "../../../../lib/api";
import { getGroups } from "../../../../lib/groups";

export const prerender = false;

/**
 * POST /api/groups/[id]/members-bulk  (JSON)
 *   { op: "remove" | "cancel-invite", ids: string[] }   (at most 200)
 * Owner or moderators only; each id is checked on its own (never yourself or
 * the owner; only the owner removes moderators). Answers { done, skipped }.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  if (!isJson) return errorResponse("Unknown action.", 400);
  const outcome = await runMemberBulk(getGroups(), email, params.id ?? "", data);
  if (!outcome.ok) return errorResponse(outcome.error, outcome.status);
  return json(outcome.result);
};
