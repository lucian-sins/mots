import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getClasses } from "../../../lib/classes";
import { isLearntLang } from "../../../lib/lang";
import { limitRoute } from "../../../lib/request-limit";

export const prerender = false;

/**
 * POST /api/teach/students (JSON, teachers only; origin + session are checked by the middleware)
 *   { op: "search", query, lang? }                   → { ok, users: [{ email, displayName, avatar, level }] }   (the level in the language of the class)
 *   { op: "add", id, emails: string[] }              → { ok, added, unknown, blocked, already }
 *   { op: "remove", id, email }
 *   { op: "markers", student, level?, tags?, note? } → { ok, markers: { level, tags, note } }
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const classes = getClasses();
  switch (str(data.op)) {
    case "search": {
      // Searching runs on every keystroke (debounced in the browser): generous, but not unbounded.
      const limited = await limitRoute(email, "teach-search", 90);
      if (limited) return limited;
      const result = await classes.searchUsers(email, str(data.query), isLearntLang(data.lang) ? data.lang : "fr");
      return result.ok ? json({ ok: true, users: result.value }) : errorResponse(result.error, result.status);
    }
    case "add": {
      const emails = Array.isArray(data.emails) ? data.emails : [];
      const result = await classes.addStudents(email, str(data.id), emails as string[]);
      return result.ok ? json({ ok: true, ...result.value }) : errorResponse(result.error, result.status);
    }
    case "remove": {
      const result = await classes.removeStudent(email, str(data.id), str(data.email));
      return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
    }
    case "markers": {
      const patch: { level?: string; tags?: string[]; note?: string } = {};
      if (data.level !== undefined) patch.level = data.level as string;
      if (data.tags !== undefined) patch.tags = data.tags as string[];
      if (data.note !== undefined) patch.note = data.note as string;
      const result = await classes.setStudentMarkers(email, str(data.student), patch);
      return result.ok ? json({ ok: true, markers: result.value }) : errorResponse(result.error, result.status);
    }
    default: {
      const check = await classes.listMyClasses(email);
      return check.ok ? errorResponse("Unknown operation.", 400) : errorResponse(check.error, check.status);
    }
  }
};
