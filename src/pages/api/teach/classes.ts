import type { APIRoute } from "astro";
import { errorResponse, json, readBody, str } from "../../../lib/api";
import { type ClassInput, getClasses } from "../../../lib/classes";
import { getDeckRepo } from "../../../lib/decks";
import { isSharePermission } from "../../../lib/groups";
import { notifyClasses } from "../../../lib/notify";
import { type JoinExpiry, type JoinLinkOptions, getClassAccess } from "../../../lib/class-access";

export const prerender = false;

/** Fields present in the body, typed loosely: the library validates them (400 on bad). */
function classFields(data: Record<string, unknown>): Partial<ClassInput> {
  const out: Record<string, unknown> = {};
  for (const key of ["name", "lang", "emoji", "color", "level", "schedule", "term", "description", "weeklyGoal"]) {
    if (data[key] !== undefined) out[key] = data[key];
  }
  return out as Partial<ClassInput>;
}

/**
 * POST /api/teach/classes (JSON, teachers only; origin + session are checked by the middleware)
 *   { op: "create", name, lang?, emoji?, color?, level, schedule, term, description, weeklyGoal } → { ok, id }   (lang "fr" | "en")
 *   { op: "update", id, ...any of the fields above }   (lang only while the class has no decks, tests or games)
 *   { op: "archive" | "unarchive", id }
 *
 * Join links (one per class; the code is in the link, shown as XXXX-XXXX):
 *   { op: "link-get", id }                                  → { ok, link | null }
 *   { op: "link-create", id, enabled?, expiry?, maxUses?, restricted? } → { ok, link }   (expiry "7d" | "30d" | "never"; maxUses 0 = unlimited)
 *   { op: "link-update", id, ...same options }              → { ok, link }   (a new expiry counts from now)
 *   { op: "link-regenerate", id }                           → { ok, link }   (the old code stops working at once)
 *   { op: "link-disable", id }                              → { ok, link }
 *   link = { code, display, url, enabled, expiryDays, expiresAt, maxUses, uses, restricted, lastUsedAt, createdAt, status }
 * Access list:
 *   { op: "access-list", id }                               → { ok, entries: [{ email, status: joined|pending|blocked, displayName, since }], capacity }
 *   { op: "access-add", id, emails: string[] }              → { ok, added, pending, already, blocked, invalid, full }
 *   { op: "access-remove", id, email }                      (cancels a pending entry, or removes a joined student)
 * Several classes:
 *   { op: "assign-deck", deckId, classIds: string[], permission?, dueAt?, note? } → { ok, classIds, pushed }   (the students are notified)
 *   { op: "announce", classIds: string[], body, pinned?, push? } → { ok, classIds, pushed }
 *   { op: "move-student", email, fromId, toId }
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
      ...(f.lang !== undefined ? { lang: f.lang } : {}),
      ...(f.emoji !== undefined ? { emoji: f.emoji } : {}),
      ...(f.color !== undefined ? { color: f.color } : {}),
    });
    return result.ok ? json({ ok: true, id: result.value.id }) : errorResponse(result.error, result.status);
  }
  const access = getClassAccess();
  const linkOptions = (): JoinLinkOptions => ({
    ...(data.enabled !== undefined ? { enabled: data.enabled as boolean } : {}),
    ...(data.expiry !== undefined ? { expiry: data.expiry as JoinExpiry } : {}),
    ...(data.maxUses !== undefined ? { maxUses: data.maxUses as number } : {}),
    ...(data.restricted !== undefined ? { restricted: data.restricted as boolean } : {}),
  });
  const linkResult = async () =>
    op === "link-get"
      ? access.getLink(email, id)
      : op === "link-create"
        ? access.createLink(email, id, linkOptions())
        : op === "link-update"
          ? access.updateLink(email, id, linkOptions())
          : op === "link-regenerate"
            ? access.regenerateLink(email, id)
            : access.disableLink(email, id);
  if (op === "link-get" || op === "link-create" || op === "link-update" || op === "link-regenerate" || op === "link-disable") {
    const result = await linkResult();
    return result.ok ? json({ ok: true, link: result.value.link }) : errorResponse(result.error, result.status);
  }
  if (op === "access-list") {
    const result = await access.accessList(email, id);
    return result.ok ? json({ ok: true, ...result.value }) : errorResponse(result.error, result.status);
  }
  if (op === "access-add") {
    const result = await access.accessAdd(email, id, data.emails);
    return result.ok ? json({ ok: true, ...result.value }) : errorResponse(result.error, result.status);
  }
  if (op === "access-remove") {
    const result = await access.accessRemove(email, id, data.email);
    return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
  }
  if (op === "assign-deck") {
    const permission = isSharePermission(data.permission) ? data.permission : undefined;
    const result = await access.assignDeck(email, data.deckId, data.classIds, str(data.dueAt), str(data.note), permission);
    if (!result.ok) return errorResponse(result.error, result.status);
    const title = (await getDeckRepo().getDeck(email, str(data.deckId)))?.name ?? "";
    const pushed = await notifyClasses(email, result.value.classIds, { kind: "deck", id: str(data.deckId), title, dueAt: str(data.dueAt) });
    return json({ ok: true, ...result.value, pushed });
  }
  if (op === "announce") {
    const result = await access.announceTo(email, data.classIds, str(data.body), data.pinned === true);
    if (!result.ok) return errorResponse(result.error, result.status);
    const pushed = data.push === true ? await notifyClasses(email, result.value.classIds, { kind: "message", body: str(data.body) }) : 0;
    return json({ ok: true, ...result.value, pushed });
  }
  if (op === "move-student") {
    const result = await access.moveStudent(email, data.email, data.fromId, data.toId);
    return result.ok ? json({ ok: true }) : errorResponse(result.error, result.status);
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
