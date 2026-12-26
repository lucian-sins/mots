import type { APIRoute } from "astro";
import { errorResponse, readBody, str } from "../../../lib/api";
import { done, failed } from "../../../lib/forms";
import { getGroups } from "../../../lib/groups";
import { activeLang } from "../../../lib/learning";

export const prerender = false;

/** POST /api/groups  { name, emoji? } → creates a group owned by the user, for the language they have on screen. */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const result = await getGroups().createGroup(email, { name: str(data.name), emoji: str(data.emoji), lang: activeLang(locals.user) });
  if (!result.ok) return failed(isJson, "/app/groups", result.error, result.status);
  return done(isJson, `/app/groups/${result.value.id}`, "group-created", { id: result.value.id });
};
