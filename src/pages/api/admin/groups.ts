import { adminPost, runAdminGroups } from "../../../lib/admin";

export const prerender = false;

/**
 * POST /api/admin/groups (JSON, admins only)
 *   { op: "assign-group" | "unassign-group", email, groupId }
 * The target must be a teacher. Assign makes them a moderator (an owner stays owner);
 * unassign turns a moderator back into a member and never touches the owner.
 */
export const POST = adminPost((client, actor, data) => runAdminGroups(client, actor, data));
