import type { APIRoute } from "astro";
import { errorResponse, json, readBody, seeOther, str } from "../../lib/api";
import { getDeckRepo } from "../../lib/decks";
import { takeFromKiosk } from "../../lib/kiosk";
import { activeLang } from "../../lib/learning";

export const prerender = false;

/** POST /api/kiosk  (JSON or form)  { key }: a ready-made deck of the language on screen becomes one of theirs. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const id = await takeFromKiosk(getDeckRepo(), email, activeLang(locals.user), locals.locale, str(data.key));
  if (!id) return isJson ? errorResponse("That deck is not in the kiosk.", 404) : seeOther("/app/kiosk");
  return isJson ? json({ id }, 201) : seeOther(`/app/decks/${id}`);
};
