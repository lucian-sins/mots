import type { APIRoute } from "astro";
import { errorResponse, readBody, seeOther } from "../../lib/api";
import { done, failed } from "../../lib/forms";
import { activeLang } from "../../lib/learning";
import { NICKNAME_ERRORS, getProfiles } from "../../lib/profiles";

export const prerender = false;

/** POST /api/profile  { displayName?, level?, avatar? } (avatar: JSON from the editor; the level is that of the language on screen) */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const pick = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);
  const displayName = pick("displayName");
  const error = await getProfiles().update(email, {
    firstName: pick("firstName"),
    lastName: pick("lastName"),
    displayName,
    level: pick("level"),
    avatar: pick("avatar"),
  }, activeLang(locals.user));
  if (error && !isJson && (Object.values(NICKNAME_ERRORS) as string[]).includes(error)) {
    // Avatar and level were saved; show the nickname problem next to the field.
    const params = new URLSearchParams({ nickError: error, nick: (displayName ?? "").slice(0, 60) });
    return seeOther(`/app/profile?${params}`);
  }
  if (error) return failed(isJson, "/app/profile", error, 400);
  return done(isJson, "/app/profile", "profile-saved");
};
