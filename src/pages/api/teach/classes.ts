import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { type ClassInput, getClasses } from "../../../lib/classes";

export const prerender = false;

/** Fields present in the body, typed loosely: the library validates them (400 on bad). */
function classFields(data: Record<string, unknown>): Partial<ClassInput> {
  const out: Record<string, unknown> = {};
  for (const key of ["name", "emoji", "color", "level", "schedule", "term", "description", "weeklyGoal"]) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out as Partial<ClassInput>;
}

/**
 * POST /api/teach/classes (JSON, teachers only; origin + session are checked by the middleware)
 *   { op: "create", name, emoji?, color?, level, schedule, term, description, weeklyGoal } → { ok, id }
 *   { op: "update", id, ...any of the fields above }
 *   { op: "archive" | "unarchive", id }
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request);
  const classes = getClasses();
  const op = str(data.op);
  const id = str(data.id);
  if (op === "create") {
    const f = classFields(data);
    const result = await classes.createClass(email, {
      name: f.name as string,
      level: f.level as string,
      schedule: f.schedule as string,
      term: f.term as string,
      description: f.description as string,
      weeklyGoal: f.weeklyGoal as number,
      ...(f.emoji !== undefined ? { emoji: f.emoji } : {}),
      ...(f.color !== undefined ? { color: f.color } : {}),
    });
    return result.ok ? json({ ok: true, id: result.value.id }) : errorResponse(result.error, result.status);
  }
  const result =
    op === "update"
      ? await classes.updateClass(email, id, classFields(data))
      : op === "archive"
        ? await classes.archiveClass(email, id)
        : op === "unarchive"
          ? await classes.unarchiveClass(email, id)
          : null;
  if (!result) {
    // Unknown op: still 403 for non-teachers, so the answer does not reveal anything to them.
    const check = await classes.listMyClasses(email);
    return check.ok ? errorResponse("Unknown operation.", 400) : errorResponse(check.error, check.status);
  }
  return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
};
