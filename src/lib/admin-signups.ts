/**
 * Admin writes and reads for registration links (POST/GET /api/admin/signup-links). Kept apart from
 * admin.ts so the middleware, which imports that file, does not load this one.
 */

import type { Client } from "@libsql/client";
import { logAdmin, type Actor, type Outcome } from "./admin";
import { canManage } from "./roles";
import {
  MAX_LINK_HOURS,
  MAX_LINK_LABEL,
  MAX_LINK_USES,
  createSignupLink,
  listSignupLinks,
  revokeSignupLink,
  signupLinkUrl,
} from "./signup-links";
import { zonedLocalToDate } from "./time";

const HOUR_MS = 3_600_000;
const fail = (error: string, status: number): Outcome => ({ ok: false, error, status });
const ok = (result: Record<string, unknown>): Outcome => ({ ok: true, result });

type Expiry = { ok: true; at: string | null } | { ok: false; error: string };

/** The expiry the form asked for: "no expiry", N hours from now, or a local date and time in the admin's zone. */
function parseExpiry(value: unknown, timeZone: string, now: Date): Expiry {
  const spec = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  if (spec.kind === "none") return { ok: true, at: null };
  if (spec.kind === "hours") {
    const hours = spec.hours;
    if (typeof hours !== "number" || !Number.isInteger(hours) || hours < 1 || hours > MAX_LINK_HOURS) {
      return { ok: false, error: `Enter a whole number of hours between 1 and ${MAX_LINK_HOURS}.` };
    }
    return { ok: true, at: new Date(now.getTime() + hours * HOUR_MS).toISOString() };
  }
  if (spec.kind === "date") {
    const at = typeof spec.local === "string" ? zonedLocalToDate(spec.local, timeZone) : null;
    if (!at || at.getTime() <= now.getTime() || at.getTime() > now.getTime() + MAX_LINK_HOURS * HOUR_MS) {
      return { ok: false, error: "Pick a date and time in the future, within a year." };
    }
    return { ok: true, at: at.toISOString() };
  }
  return { ok: false, error: "Choose when the link expires." };
}

/** POST /api/admin/signup-links  { op: "create", label?, expiry, maxUses? } | { op: "revoke", id } */
export async function runSignupLinks(
  client: Client,
  actor: Actor,
  data: Record<string, unknown>,
  ctx: { timeZone: string },
  now: Date = new Date(),
): Promise<Outcome> {
  if (!canManage(actor)) return fail("Forbidden.", 403);

  if (data.op === "create") {
    const label = typeof data.label === "string" ? data.label.trim() : "";
    if (label.length > MAX_LINK_LABEL) return fail(`The label can have at most ${MAX_LINK_LABEL} characters.`, 400);
    const expiry = parseExpiry(data.expiry, ctx.timeZone, now);
    if (!expiry.ok) return fail(expiry.error, 400);
    const raw = data.maxUses;
    const maxUses = raw === undefined || raw === null || raw === "" ? null : raw;
    if (maxUses !== null && (typeof maxUses !== "number" || !Number.isInteger(maxUses) || maxUses < 1 || maxUses > MAX_LINK_USES)) {
      return fail(`Max uses must be a whole number between 1 and ${MAX_LINK_USES}.`, 400);
    }
    const { link, token } = await createSignupLink(client, { label, createdBy: actor.email, expiresAt: expiry.at, maxUses }, now);
    await logAdmin(client, actor.email, "signup-link.create", label || link.id.slice(0, 8));
    // The only time the full URL exists: the database keeps just its hash.
    return ok({ link, url: signupLinkUrl(token) });
  }

  if (data.op === "revoke") {
    const id = typeof data.id === "string" ? data.id : "";
    if (!id || id.length > 64) return fail("Link not found.", 404);
    const before = (await listSignupLinks(client, now, 1000)).find((row) => row.id === id);
    if (!before) return fail("Link not found.", 404);
    const link = await revokeSignupLink(client, id, now);
    if (!before.revokedAt) await logAdmin(client, actor.email, "signup-link.revoke", before.label || id.slice(0, 8));
    return ok({ link });
  }

  return fail("Unknown action.", 400);
}

/** GET /api/admin/signup-links -> { links } */
export async function readSignupLinks(client: Client, actor: Actor, now: Date = new Date()): Promise<Outcome> {
  if (!canManage(actor)) return fail("Forbidden.", 403);
  return ok({ links: await listSignupLinks(client, now) });
}
