import { adminPost, runAllowlist } from "../../../lib/admin";

export const prerender = false;

/**
 * POST /api/admin/allowlist (JSON, admins only)
 *   { op: "add", emails: string[] }            -> { added, existing, invalid }
 *   { op: "remove", emails: string[] }         -> { removed: AllowRow[], skipped }
 *   { op: "restore", items: AllowRow[] }       -> { restored }   (undo of a removal)
 * At most 200 items per call; every write is logged in admin_log.
 */
export const POST = adminPost((client, actor, data) => runAllowlist(client, actor, data));
