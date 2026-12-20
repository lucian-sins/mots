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

/**
 * May the access-list entry that an invite created be removed now that the invite is gone?
 * Only when the entry was added by the person who sent this invite (not one an admin put there),
 * the invited person has no account, and no other group still has them invited.
 */
export function inviteAllowlistRemovable(p: {
  hasAccount: boolean;
  otherInvites: number;
  entry: { addedBy: string } | null;
  invite: { invitedBy: string };
}): boolean {
  return !p.hasAccount && p.otherInvites === 0 && p.entry !== null && p.entry.addedBy === p.invite.invitedBy;
}
