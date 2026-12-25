import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { deviceOf, placeOf, reportProblem } from "../../lib/problems";
import { limitRoute } from "../../lib/request-limit";

export const prerender = false;

/** POST /api/problem { message, stack, page, build }: a script broke on this person's device (scripts/problems.ts). */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "problem", 10);
  if (limited) return limited;
  const { data } = await readBody(request, 10_000);
  const message = str(data.message).trim();
  if (message) {
    await reportProblem({
      source: "browser",
      place: placeOf(str(data.page)),
      error: message,
      stack: str(data.stack),
      about: [deviceOf(request.headers.get("user-agent")), str(data.build).slice(0, 20)].filter(Boolean).join(" · "),
      person: locals.userKey,
    });
  }
  return json({ ok: true });
};
