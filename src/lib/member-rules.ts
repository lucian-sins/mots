/** Who may remove whom from a group (shared by the server and the Personas selection). */

import type { GroupRole } from "./groups";

/**
 * Why `me` cannot remove `target`, or null when they can. Never yourself or
 * the owner; members cannot remove anybody; only the owner removes moderators.
 */
export function removalBlock(
  myRole: GroupRole,
  targetRole: GroupRole,
  isSelf: boolean,
): "self" | "owner" | "forbidden" | null {
  if (isSelf) return "self";
  if (targetRole === "owner") return "owner";
  if (myRole === "member") return "forbidden";
  if (targetRole === "moderator" && myRole !== "owner") return "forbidden";
  return null;
}
