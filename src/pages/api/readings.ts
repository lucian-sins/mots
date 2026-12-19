import type { APIRoute } from "astro";
import { aiAvailable, underDailyLimit } from "../../lib/ai";
import { errorResponse, readBody } from "../../lib/api";
import { done, failed } from "../../lib/forms";
import { getReadings } from "../../lib/readings";

export const prerender = false;

/** POST /api/readings → generates a new mini reading (AI, per-user daily limit). */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson } = await readBody(request);
  if (!aiAvailable()) return failed(isJson, "/app/read", "AI is not configured.", 503);
  if (!(await underDailyLimit(email))) return failed(isJson, "/app/read", "Daily AI limit reached. Try again tomorrow.", 429);
  const result = await getReadings().create(email);
  if (result === "no-words") return failed(isJson, "/app/read", "Study a few words first.", 400);
  if (!result) return failed(isJson, "/app/read", "The AI did not answer. Try again later.", 502);
  return done(isJson, "/app/read", "reading-created", { id: result.id });
};
