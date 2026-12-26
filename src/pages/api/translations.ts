import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { getKaikki, KaikkiError } from "../../lib/kaikki";
import { isMode } from "../../lib/lang";
import { limitRoute } from "../../lib/request-limit";
import { translationOptions } from "../../lib/translations";

export const prerender = false;

/** POST /api/translations  { word, mode }  -> { options[] }: the translations to choose from in the card editor. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const limited = await limitRoute(email, "translations", 60);
  if (limited) return limited;

  const { data } = await readBody(request);
  const word = str(data.word).normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 200);
  const mode = data.mode;
  if (!word) return errorResponse("Enter a word to look up.", 400);
  if (!isMode(mode)) return errorResponse("Unknown direction.", 400);

  try {
    return json({ options: await translationOptions(getKaikki(), word, mode) });
  } catch (error) {
    locals.failure = error;
    // The upstream detail (status codes, hosts) stays in the server log, not in the response.
    console.error("translations failed", error instanceof KaikkiError ? error.message : error);
    return errorResponse("The word could not be looked up. Try again in a moment.", 502);
  }
};
