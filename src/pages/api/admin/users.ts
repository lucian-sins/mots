import { adminPost, runUserAction } from "../../../lib/admin";

export const prerender = false;

/**
 * POST /api/admin/users (JSON, admins only)
 *   { op: "block" | "unblock" | "sign-out" | "reset-password", email }
 *   { op: "set-role", email, role: "admin" | "member" }      superuser only
 *   { op: "set-teacher", email, teacher: boolean }
 * reset-password answers { temporaryPassword }, shown once and never stored in clear text.
 */
export const POST = adminPost((client, actor, data) => runUserAction(client, actor, data));
