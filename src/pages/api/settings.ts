import type { APIRoute } from "astro";
import { errorResponse, readBody } from "../../lib/api";
import { done } from "../../lib/forms";
import { saveSettings } from "../../lib/profiles";

export const prerender = false;

/** POST /api/settings  { dailyGoal, showStats: "on"?, soundEffects: "on"?, classEmails: "on"? } */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { isJson, data } = await readBody(request);
  const flag = (value: unknown) => value === "on" || value === true || value === "true";
  await saveSettings(email, {
    dailyGoal: Number(data.dailyGoal),
    showStats: flag(data.showStats),
    soundEffects: flag(data.soundEffects),
    classEmails: flag(data.classEmails),
  });
  return done(isJson, "/app/profile", "profile-saved");
};
