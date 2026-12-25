import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { told } from "../../../lib/people";
import { limitRoute } from "../../../lib/request-limit";
import { candidates } from "../../../lib/shared-streaks";

export const prerender = false;

/** GET /api/people → { people }: whom the signed-in person can invite to a shared streak, by opaque key. */
export const GET: APIRoute = async ({ locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "people", 60);
  if (limited) return limited;
  return json({ people: await candidates(email) });
};

/** POST /api/people { op: "told" }: they have read what others can see of them. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request, 1_000);
  if (str(data.op) !== "told") return errorResponse("Unknown operation.", 400);
  await told(email);
  return json({ ok: true });
};
