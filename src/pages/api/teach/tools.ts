import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { getClassTests } from "../../../lib/class-tests";
import type { GroupResult } from "../../../lib/groups";
import { getLiveGames } from "../../../lib/live-game";
import { limitRoute } from "../../../lib/request-limit";
import { emailStudents, remindStudents } from "../../../lib/teacher-mail";
import { assignMissedWords, reuseClass } from "../../../lib/teacher-tools";

export const prerender = false;

/**
 * POST /api/teach/tools (JSON, teachers only; origin + session are checked by the middleware, powers in lib)
 *   { op: "email", classIds? | students?, subject, body, replies? }  → { ok, sent, skipped }
 *   { op: "remind", classId, kind: "deck"|"test", refId, email? }    → { ok, reminded, emailed }
 *   { op: "practice", cardIds, name, classIds, dueAt? }              → { ok, deckIds, words }
 *   { op: "reuse", id, name, term? }                                 → { ok, id, decks }
 *   { op: "test-create", classIds, deckId, title?, count, kind, dueAt? } → { ok, ids }
 *   { op: "test-delete", id }   { op: "test-reopen", id, student }
 *   { op: "live-create", classId, deckId, count, seconds }           → { ok, id }
 */
export const POST: APIRoute = async ({ request, locals }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  // The libraries check it again; this keeps everybody else from learning which operations exist.
  if (!locals.user?.teacher) return errorResponse("Only teachers can do that.", 403);
  const limited = await limitRoute(email, "teach-tools", 30);
  if (limited) return limited;
  const { data } = await readBody(request);
  const answer = (result: GroupResult<object> | GroupResult) =>
    result.ok ? json({ ok: true, ...("value" in result ? (result.value as object) : {}) }) : errorResponse(result.error, result.status);
  switch (str(data.op)) {
    case "email":
      return answer(await emailStudents(email, { classIds: data.classIds, students: data.students, subject: data.subject, body: data.body, replies: data.replies }));
    case "remind":
      return answer(await remindStudents(email, { classId: data.classId, kind: data.kind, refId: data.refId, email: data.email }));
    case "practice":
      return answer(await assignMissedWords(email, { cardIds: data.cardIds, name: data.name, classIds: data.classIds, dueAt: str(data.dueAt) }));
    case "reuse":
      return answer(await reuseClass(email, { id: data.id, name: data.name, term: data.term }));
    case "test-create":
      return answer(
        await getClassTests().create(email, { classIds: data.classIds, deckId: data.deckId, title: data.title, count: data.count, kind: data.kind, dueAt: data.dueAt }, locals.timeZone),
      );
    case "test-delete":
      return answer(await getClassTests().remove(email, data.id));
    case "test-reopen":
      return answer(await getClassTests().reopen(email, data.id, data.student));
    case "live-create":
      return answer(await getLiveGames().create(email, { classId: data.classId, deckId: data.deckId, count: data.count, seconds: data.seconds }));
    default:
      return errorResponse("Unknown operation.", 400);
  }
};
