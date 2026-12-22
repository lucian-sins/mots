import type { APIRoute } from "astro";
import { errorResponse, json, readBody } from "../../../lib/api";
import { limitRoute } from "../../../lib/request-limit";
import { checkFrench } from "../../../lib/spell-fr";
import { parseSpellTexts } from "../../../lib/spell-select";

export const prerender = false;

/** POST /api/chat/spell { texts } → { results: Issue[][] } — built-in French spelling check, no external calls. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  // A busy chat checks a batch on load and one per new message; 60 a minute is far above normal use.
  const limited = await limitRoute(email, "chat-spell", 60);
  if (limited) return limited;
  const { data } = await readBody(request, 300_000);
  const parsed = parseSpellTexts(data);
  if (!parsed.ok) return errorResponse(parsed.error, 400);
  return json({ results: parsed.texts.map((text) => checkFrench(text)) });
};
