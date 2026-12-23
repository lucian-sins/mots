import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getClassTests } from "../../../lib/class-tests";
import { dismissReminder } from "../../../lib/class-tasks";

export const prerender = false;

/**
 * POST /api/classes/work (JSON), what a student does with their class work:
 *   { op: "dismiss", classId, deckId }     hide a reminder
 *   { op: "test-start", id }
 *   { op: "test-submit", id, answers: string[] } → { ok, test }   (with the mark and the corrections)
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const { data } = await readBody(request, 50_000);
  switch (str(data.op)) {
    case "dismiss":
      await dismissReminder(email, str(data.classId), str(data.deckId));
      return json({ ok: true });
    case "test-start": {
      const result = await getClassTests().start(email, str(data.id));
      return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
    }
    case "test-submit": {
      const result = await getClassTests().submit(email, str(data.id), data.answers);
      return result.ok ? json({ ok: true, test: result.value }) : errorResponse(result.error, result.status);
    }
    default:
      return errorResponse("Unknown operation.", 400);
  }
};
