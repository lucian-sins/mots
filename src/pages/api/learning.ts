import type { APIRoute } from "astro";
import { errorResponse, readBody, seeOther, str } from "../../lib/api";
import { isLearntLang } from "../../lib/lang";
import { showLanguage } from "../../lib/learning";
import { safeLocalPath } from "../../lib/safe-path";

export const prerender = false;

/** POST /api/learning { lang, redirect? }: the language on screen from now on, also one they had not started. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const lang = str(data.lang);
  if (isLearntLang(lang)) await showLanguage(email, lang);
  return seeOther(safeLocalPath(str(data.redirect), "/app"));
};
