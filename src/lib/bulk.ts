/**
 * Bulk operations on cards and decks: the shared result shape and the
 * request runners behind POST /api/cards/bulk and POST /api/decks/bulk.
 *
 * Every id is checked on its own with the same rules as the single-item
 * routes, so a mixed selection (own decks and shared ones, editable and
 * view-only cards) applies what it can and reports the rest as skipped, with
 * a machine-readable reason the UI can translate.
 */

import type { DeckRepo } from "./decks";
import type { GroupRepo } from "./groups";
import { mapPool } from "./pool";
import { isSharePermission, type MemberBulkResult } from "./groups";

export const MAX_BULK_IDS = 200;
/** Decks handled at the same time in one bulk request. */
const BULK_CONCURRENCY = 4;

export type BulkReason =
  /** The item does not exist or the user cannot see it. */
  | "not-found"
  /** The user can see it but may not do this to it (view-only card, deck they do not own). */
  | "forbidden"
  /** The target deck already has a card with the same text and answer. */
  | "duplicate"
  /** The card is already in the target deck. */
  | "same-deck"
  /** The target deck has a different direction (esfr / fres), which would flip the card. */
  | "mode-mismatch"
  /** "Stop studying" on a deck the user owns. */
  | "own-deck"
  | "failed";

export interface BulkResult {
  /** Ids the operation was applied to. */
  done: string[];
  skipped: { id: string; reason: BulkReason }[];
  /** For copy / duplicate: the new item for each source id (so the UI can offer undo). */
  created?: { from: string; id: string }[];
}

export type BulkOutcome =
  /** `given`: decks a teacher has just given to a class, whose students are to be told. */
  | { ok: true; result: BulkResult; given?: string[] }
  | { ok: false; status: number; error: string };

const fail = (status: number, error: string): BulkOutcome => ({ ok: false, status, error });

/** Validate and de-duplicate a list of ids from a request. */
export function parseBulkIds(
  value: unknown,
): { ok: true; ids: string[] } | { ok: false; status: number; error: string } {
  if (!Array.isArray(value)) return { ok: false, status: 400, error: "Nothing selected." };
  if (value.length > MAX_BULK_IDS) {
    return { ok: false, status: 400, error: `Select at most ${MAX_BULK_IDS} items at once.` };
  }
  const ids = [...new Set(value.filter((id): id is string => typeof id === "string" && id !== ""))];
  if (ids.length === 0) return { ok: false, status: 400, error: "Nothing selected." };
  return { ok: true, ids };
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

export const CARD_BULK_OPS = ["delete", "move", "copy", "reset-progress"] as const;
export const DECK_BULK_OPS = [
  "archive",
  "unarchive",
  "pin",
  "unpin",
  "duplicate",
  "share",
  "stop-studying",
  "delete",
] as const;

/** POST /api/cards/bulk  { op: delete | move | copy | reset-progress, ids, targetDeckId? } */
export async function runCardBulk(
  decks: DeckRepo,
  userId: string,
  data: Record<string, unknown>,
): Promise<BulkOutcome> {
  const op = text(data.op);
  if (!(CARD_BULK_OPS as readonly string[]).includes(op)) return fail(400, "Unknown action.");
  const parsed = parseBulkIds(data.ids);
  if (!parsed.ok) return parsed;
  const { ids } = parsed;

  if (op === "delete") return { ok: true, result: await decks.deleteCards(userId, ids) };
  if (op === "reset-progress") return { ok: true, result: await decks.resetMyProgress(userId, ids) };

  // move / copy need a deck the user can edit.
  const targetDeckId = text(data.targetDeckId);
  if (!targetDeckId) return fail(400, "Choose a target deck.");
  const target = await decks.getDeck(userId, targetDeckId);
  if (!target) return fail(404, "Deck not found.");
  if (target.access === "view") return fail(403, "You can only view this deck.");
  const result =
    op === "move"
      ? await decks.moveCards(userId, ids, targetDeckId)
      : await decks.copyCards(userId, ids, targetDeckId);
  return { ok: true, result };
}

/** POST /api/decks/bulk  { op, ids, groupId?, permission? } */
export async function runDeckBulk(
  decks: DeckRepo,
  groups: GroupRepo,
  userId: string,
  data: Record<string, unknown>,
): Promise<BulkOutcome> {
  const op = text(data.op);
  if (!(DECK_BULK_OPS as readonly string[]).includes(op)) return fail(400, "Unknown action.");
  const parsed = parseBulkIds(data.ids);
  if (!parsed.ok) return parsed;
  const { ids } = parsed;

  let groupId = "";
  let permission: "view" | "edit" = "view";
  if (op === "share") {
    groupId = text(data.groupId);
    if (!groupId) return fail(400, "Choose a group.");
    const requested = text(data.permission) || "view";
    if (!isSharePermission(requested)) return fail(400, "Unknown action.");
    permission = requested;
    if (!(await groups.getGroup(userId, groupId))) return fail(404, "Group not found.");
  }

  const access = await decks.deckAccessMap(userId, ids);
  const result: BulkResult = { done: [], skipped: [] };
  const created: { from: string; id: string }[] = [];

  // A few decks at a time (one at a time for pin: its order is the order of the ids). Each deck's
  // outcome is collected and then applied to the result in the order the ids came in.
  type Outcome = { done: boolean; reason?: BulkReason; created?: string; given?: boolean };
  const outcomes = await mapPool(ids, op === "pin" ? 1 : BULK_CONCURRENCY, async (id): Promise<Outcome> => {
    const level = access.get(id);
    if (!level) return { done: false, reason: "not-found" };
    if (op === "stop-studying") {
      if (level === "owner") return { done: false, reason: "own-deck" };
      return (await decks.setStudying(userId, id, false)) ? { done: true } : { done: false, reason: "failed" };
    }
    if (op === "duplicate") {
      const copy = await decks.duplicateDeck(userId, id);
      return copy ? { done: true, created: copy.id } : { done: false, reason: "failed" };
    }
    // Everything else is the owner's call.
    if (level !== "owner") return { done: false, reason: "forbidden" };
    let ok: boolean;
    switch (op) {
      case "archive":
        ok = await decks.setArchived(userId, id, true);
        break;
      case "unarchive":
        ok = await decks.setArchived(userId, id, false);
        break;
      case "pin":
        ok = await decks.setPinned(userId, id, true);
        break;
      case "unpin":
        ok = await decks.setPinned(userId, id, false);
        break;
      case "delete":
        ok = await decks.deleteDeck(userId, id);
        break;
      default: {
        // share: reuse the existing share function (it checks ownership and membership again)
        const shared = await groups.shareDeck(userId, id, groupId, permission);
        if (shared.ok) return { done: true, given: shared.value.given };
        return { done: false, reason: shared.status === 404 ? "not-found" : "forbidden" };
      }
    }
    return ok ? { done: true } : { done: false, reason: "failed" };
  });
  ids.forEach((id, i) => {
    const outcome = outcomes[i]!;
    if (outcome.done) result.done.push(id);
    else result.skipped.push({ id, reason: outcome.reason ?? "failed" });
    if (outcome.created) created.push({ from: id, id: outcome.created });
  });

  if (created.length > 0) result.created = created;
  const given = ids.filter((_, i) => outcomes[i]!.given);
  return { ok: true, result, ...(given.length > 0 ? { given } : {}) };
}

export const MEMBER_BULK_OPS = ["remove", "cancel-invite"] as const;

/**
 * POST /api/groups/[id]/members-bulk  { op: remove | cancel-invite, ids }
 * `ids` are user ids (remove) or invited emails (cancel-invite). Each one is
 * checked on its own in the group repo; the caller and the owner are skipped.
 */
export async function runMemberBulk(
  groups: GroupRepo,
  userId: string,
  groupId: string,
  data: Record<string, unknown>,
): Promise<{ ok: true; result: MemberBulkResult } | { ok: false; status: number; error: string }> {
  const op = text(data.op);
  if (!(MEMBER_BULK_OPS as readonly string[]).includes(op)) return { ok: false, status: 400, error: "Unknown action." };
  const parsed = parseBulkIds(data.ids);
  if (!parsed.ok) return parsed;
  if (op === "remove") {
    // Browsers name members by an opaque key; resolve to emails here and answer with the ids that were sent.
    const refs = await groups.resolveMemberRefs(groupId, parsed.ids);
    const back = new Map([...refs].map(([ref, email]) => [email, ref]));
    const outcome = await groups.removeMembers(userId, groupId, parsed.ids.map((id) => refs.get(id) ?? id));
    if (!outcome.ok) return outcome;
    return {
      ok: true,
      result: {
        done: outcome.value.done.map((id) => back.get(id) ?? id),
        skipped: outcome.value.skipped.map((entry) => ({ ...entry, id: back.get(entry.id) ?? entry.id })),
      },
    };
  }
  const outcome = await groups.cancelInvites(userId, groupId, parsed.ids);
  if (!outcome.ok) return outcome;
  return { ok: true, result: outcome.value };
}
