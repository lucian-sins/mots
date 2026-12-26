import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { getKaikki, KaikkiError } from "../../lib/kaikki";
import { isMode } from "../../lib/lang";
import { limitRoute } from "../../lib/request-limit";

export const prerender = false;

/** POST /api/lookup  { word, mode }  -> { word, source: { gender, ipa }, meanings[] } */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  // 120 a minute: adding 50 words in a row stays far below it; a script hammering Wiktionary does not.
  const limited = await limitRoute(email, "lookup", 120);
  if (limited) return limited;

  const { data } = await readBody(request);
  const word = str(data.word).normalize("NFC").split(/\s+/).filter(Boolean).join(" ").slice(0, 120);
  const mode = data.mode;
  if (!word) return errorResponse("Enter a word to look up.", 400);
  if (!isMode(mode)) return errorResponse("Unknown direction.", 400);

  try {
    const result = await getKaikki().lookup(word, mode);
    return json(result);
  } catch (error) {
    locals.failure = error;
    if (error instanceof KaikkiError) {
      // The upstream detail (status codes, hosts) stays in the server log, not in the response.
      console.error("lookup upstream failure", error.message);
      return errorResponse("The word could not be looked up. Try again in a moment.", 502);
    }
    console.error("lookup failed", error);
    return errorResponse("Lookup failed unexpectedly.", 500);
  }
};
