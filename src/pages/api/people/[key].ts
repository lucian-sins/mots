import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../lib/api";
import { limitRoute } from "../../../lib/request-limit";
import { doStreak, isStreakOp } from "../../../lib/shared-streaks";

export const prerender = false;

/**
 * POST /api/people/[key] { op: "ask" | "accept" | "decline" | "nudge" | "end" } → { ok, reached }
 * About the shared streak with one person of the same class or group.
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "people", 60);
  if (limited) return limited;
  const { data } = await readBody(request, 1_000);
  if (!isStreakOp(data.op)) return errorResponse("Unknown operation.", 400);
  const result = await doStreak(email, params.key ?? "", data.op, { timeZone: locals.timeZone });
  return result.ok ? json({ ok: true, ...result.value }) : errorResponse(result.error, result.status);
};
