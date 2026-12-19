import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../lib/api";
import { getKaikki, KaikkiError } from "../../lib/kaikki";
import { isMode } from "../../lib/lang";

export const prerender = false;

/** POST /api/lookup  { word, mode }  -> { word, source: { gender, ipa }, meanings[] } */
export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return errorResponse("Not signed in.", 401);

  const { data } = await readBody(request);
  const word = str(data.word).normalize("NFC").split(/\s+/).filter(Boolean).join(" ").slice(0, 120);
  const mode = data.mode;
  if (!word) return errorResponse("Enter a word to look up.", 400);
  if (!isMode(mode)) return errorResponse("Unknown direction.", 400);

  try {
    const result = await getKaikki().lookup(word, mode);
    return json(result);
  } catch (error) {
    if (error instanceof KaikkiError) {
      return errorResponse("Wiktionary lookup failed: " + error.message, 502);
    }
    console.error("lookup failed", error);
    return errorResponse("Lookup failed unexpectedly.", 500);
  }
};
