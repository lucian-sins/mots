import type { APIRoute } from "astro";
import { errorResponse, json } from "../../../lib/api";
import { isLearntLang } from "../../../lib/lang";
import { activeLang } from "../../../lib/learning";
import { loadStudyOptions } from "../../../lib/study-options";
import { limitRoute } from "../../../lib/request-limit";

export const prerender = false;

/** GET /api/study/options?lang= — the decks the study sheet offers in a language, with counts and per-mode eligible cards. */
export const GET: APIRoute = async ({ locals, url }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "study-options", 60);
  if (limited) return limited;
  const lang = url.searchParams.get("lang");
  return json({ decks: await loadStudyOptions(email, isLearntLang(lang) ? lang : activeLang(locals.user)) });
};
