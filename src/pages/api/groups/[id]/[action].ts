import type { APIRoute } from "astro";
import { errorResponse, readBody, str } from "../../../../lib/api";
import { done, failed } from "../../../../lib/forms";
import { type GroupRole, getGroups, isSharePermission } from "../../../../lib/groups";
import { getChallenges } from "../../../../lib/challenges";
import { getChat } from "../../../../lib/chat";

export const prerender = false;

const ROLES: GroupRole[] = ["owner", "moderator", "member"];

/**
 * POST /api/groups/[id]/[action]
 *   invite         { email }
 *   cancel-invite  { email }
 *   member         { memberId, op: remove | owner | moderator | member }
 *   share-deck     { deckId, permission }
 *   rename         { name, emoji? }
 *   leave
 *   delete
 */
export const POST: APIRoute = async ({ request, locals, params }) => {
  const email = locals.user?.email;
  if (!email) return errorResponse("Not signed in.", 401);
  const groupId = params.id ?? "";
  const back = `/app/groups/${groupId}`;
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
      const memberId = str(data.memberId);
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
      return done(isJson, back, "deck-shared");
    }
    case "challenge": {
      const result = await getChat().post(email, groupId, `/reto ${str(data.title)}`);
      if (!result.ok) return failed(isJson, back, result.error, result.status);
      void getChallenges;
      return done(isJson, back, "challenge-created");
    }
    case "rename": {
      const result = await groups.renameGroup(email, groupId, str(data.name), str(data.emoji));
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
