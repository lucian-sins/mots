import { adminGet, adminPost } from "../../../lib/admin";
import { readSignupLinks, runSignupLinks } from "../../../lib/admin-signups";

export const prerender = false;

/**
 * Registration links (JSON, admins only).
 *   GET  -> { links }                                    status, uses and expiry; never the URL or token
 *   POST { op: "create", label?, expiry, maxUses? }      -> { link, url }   the URL is shown once
 *        expiry: { kind: "none" } | { kind: "hours", hours } | { kind: "date", local: "YYYY-MM-DDTHH:mm" } (admin's time zone)
 *   POST { op: "revoke", id }                            -> { link }
 */
export const GET = adminGet((client, actor) => readSignupLinks(client, actor));
export const POST = adminPost((client, actor, data, ctx) => runSignupLinks(client, actor, data, ctx));
