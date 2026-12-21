import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../lib/api";
import { loadStudyOptions } from "../../../lib/study-options";
import { limitRoute } from "../../../lib/request-limit";

export const prerender = false;

/** GET /api/study/options — the decks the study sheet offers, with counts and per-mode eligible cards. */
export const GET: APIRoute = async ({ locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "study-options", 60);
  if (limited) return limited;
  return json({ decks: await loadStudyOptions(email) });
};
