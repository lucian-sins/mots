/**
 * Who may do what in the admin panel. Pure (no environment, no database), so the middleware, the
 * API routes, the pages and the islands all apply the same rules. Who the superuser is comes from
 * env MOTS_SUPERUSER_EMAIL and is decided in `admin.ts`; here it is just a flag.
 */

import type { Role } from "./schema";

export interface Actor {
  email: string;
  role: Role;
  superuser: boolean;
}

/** Access list, users and settings: admins and the superuser. */
export function canManage(actor: Actor | null | undefined): boolean {
  return !!actor && (actor.superuser || actor.role === "admin");
}

/** Making and unmaking admins: the superuser only. */
export function canSetRole(actor: Actor | null | undefined): boolean {
  return !!actor && actor.superuser;
}

/**
 * Teacher powers in a group: the global teacher flag AND being its owner or a moderator there.
 * The flag alone gives nothing: a plain member keeps member rights even if they are a teacher.
 */
export function isGroupTeacher(isTeacher: boolean, myRole: "owner" | "moderator" | "member"): boolean {
  return isTeacher && (myRole === "owner" || myRole === "moderator");
}

export type UserAction = "block" | "unblock" | "sign-out" | "reset-password" | "set-role" | "set-teacher";

/**
 * null = allowed; "forbidden" = this actor may not do this to anyone; "protected" = not to this account.
 * Nobody acts on the superuser except the superuser on themself (sign out, reset password), and only the
 * superuser acts on another admin: otherwise an admin could reset the superuser's password and sign in
 * as them. Nobody blocks themself.
 */
export function userActionProblem(
  actor: Actor | null | undefined,
  target: { email: string; role: Role; superuser: boolean },
  action: UserAction,
): "forbidden" | "protected" | null {
  if (!actor || !canManage(actor)) return "forbidden";
  if (action === "set-role") {
    if (!canSetRole(actor)) return "forbidden";
    return target.superuser ? "protected" : null;
  }
  const self = actor.email === target.email;
  if (target.superuser) return self && (action === "sign-out" || action === "reset-password" || action === "set-teacher") ? null : "protected";
  if (self && action === "block") return "protected";
  if (target.role === "admin" && !actor.superuser && !self) return "protected";
  return null;
}
