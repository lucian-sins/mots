import { adminPost } from "../../../lib/admin";
import { runStatus } from "../../../lib/admin-status";

export const prerender = false;

/**
 * POST /api/admin/status (JSON, admins only)
 *   { op: "copy" }       makes and checks a copy of the database now -> { copy }
 *   { op: "solve", id }  a problem is solved -> { problems }
 *   { op: "test" }       emails the owner an alert to try -> { ok }
 */
export const POST = adminPost((client, actor, data) => runStatus(client, actor, data));
