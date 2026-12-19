import type { APIRoute } from "astro";
import { errorResponse, readBody } from "../../lib/api";
import { done, failed } from "../../lib/forms";
import { getProfiles } from "../../lib/profiles";

export const prerender = false;

/** POST /api/profile  { displayName?, level?, avatar? } (avatar: small data URL, "" removes it) */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const pick = (key: string) => (typeof data[key] === "string" ? (data[key] as string) : undefined);
  const error = await getProfiles().update(email, {
    displayName: pick("displayName"),
    level: pick("level"),
    avatar: pick("avatar"),
  });
  if (error) return failed(isJson, "/app/profile", error, 400);
  return done(isJson, "/app/profile", "profile-saved");
};
