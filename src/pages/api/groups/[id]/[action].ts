import type { APIRoute } from "astro";
import { errorResponse, readBody, str } from "../../../../lib/api";
import { done, failed } from "../../../../lib/forms";
import { type GroupRole, getGroups, isSharePermission } from "../../../../lib/groups";
import { getChat } from "../../../../lib/chat";
import { notifyShared } from "../../../../lib/notify";
import { getTeacher } from "../../../../lib/teacher";
import { groupBack } from "../../../../lib/group-tabs";

export const prerender = false;

const ROLES: GroupRole[] = ["owner", "moderator", "member"];

/**
 * POST /api/groups/[id]/[action]
 *   invite         { email }
 *   cancel-invite  { email }
 *   member         { memberId, op: remove | owner | moderator | member }
 *   share-deck     { deckId, permission }
 *   announce       { body, pinned? = 1 }                     teacher
 *   announcement-delete { id }                               teacher
 *   announcement-pin    { id, pinned: 0 | 1 }                teacher
 *   feature-deck   { deckId, featured: 0 | 1, note?, dueAt? }   teacher
 *   rename         { name, emoji? }
 *   leave
 *   delete
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const groupId = params.id ?? "";
  const back = groupBack(groupId, params.action);
  const groups = getGroups();
  const { isJson, data } = await readBody(request);

  switch (params.action) {
    case "invite": {
      const result = await groups.invite(email, groupId, str(data.email));
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, result.value.joined ? "member-added" : "invite-sent", result.value);
    }
    case "cancel-invite": {
      const result = await groups.cancelInvite(email, groupId, str(data.email));
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "invite-cancelled");
    }
    case "member": {
      // The browser names the member by an opaque key (or an email); resolve it inside this group.
      const memberRef = str(data.memberId);
      const memberId = (await groups.resolveMemberRefs(groupId, [memberRef])).get(memberRef) ?? memberRef;
      const op = str(data.op);
      const result =
        op === "remove"
          ? await groups.removeMember(email, groupId, memberId)
          : ROLES.includes(op as GroupRole)
            ? await groups.setRole(email, groupId, memberId, op as GroupRole)
            : ({ ok: false, status: 400, error: "Unknown action." } as const);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "member-updated");
    }
    case "share-deck": {
      const permission = str(data.permission) || "view";
      if (!isSharePermission(permission)) return failed(isJson, back, "Unknown action.", 400);
      const result = await groups.shareDeck(email, str(data.deckId), groupId, permission);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      if (result.value.given) await notifyShared(email, groupId, [str(data.deckId)]);
      return done(isJson, back, "deck-shared");
    }
    case "challenge": {
      const result = await getChat().post(email, groupId, `/reto ${str(data.title)}`);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "challenge-created");
    }
    case "announce": {
      const pinned = str(data.pinned) === "1" || data.pinned === true;
      const result = await getTeacher().announce(email, groupId, str(data.body), pinned);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "announcement-posted", result.value);
    }
    case "announcement-delete": {
      const result = await getTeacher().deleteAnnouncement(email, groupId, str(data.id));
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "announcement-deleted");
    }
    case "announcement-pin": {
      const pinned = str(data.pinned) === "1" || data.pinned === true;
      const result = await getTeacher().pinAnnouncement(email, groupId, str(data.id), pinned);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "announcement-updated");
    }
    case "feature-deck": {
      const featured = str(data.featured) === "1" || data.featured === true;
      const result = await getTeacher().featureDeck(email, groupId, str(data.deckId), featured, str(data.note), str(data.dueAt));
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "deck-featured");
    }
    case "rename": {
      const result = await groups.renameGroup(email, groupId, str(data.name), data.emoji === undefined ? undefined : str(data.emoji));
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, back, "group-updated");
    }
    case "leave": {
      const result = await groups.leave(email, groupId);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, "/app/groups", "group-left");
    }
    case "delete": {
      const result = await groups.deleteGroup(email, groupId);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      return done(isJson, "/app/groups", "group-deleted");
    }
    default:
      return errorResponse("Unknown action.", 404);
  }
};
