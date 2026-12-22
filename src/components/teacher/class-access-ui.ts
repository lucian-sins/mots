/**
 * Pure helpers for the teacher class tools: join links, the access list,
 * assigning a deck and moving students. Framework-free so they can be
 * unit tested without a browser.
 */

import type { AccessStatus, JoinLinkStatus } from "../../lib/class-access";

/** Mirrors the server limits (checked in tests so they stay in sync). */
export const MAX_ADD_EMAILS = 50;
export const MAX_JOIN_USES = 1000;
export const MAX_ASSIGN_CLASSES = 20;
export const MAX_DECK_NOTE = 200;

/** Split pasted emails on commas, spaces, tabs or new lines; de-duplicate case-insensitively. */
export function parseEmailList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of raw.split(/[,\s]+/)) {
    const email = part.trim();
    if (!email) continue;
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(email);
  }
  return out;
}

export type AccessStatusKey = "accessStatusJoined" | "accessStatusPending" | "accessStatusBlocked";

const ACCESS_STATUS_KEYS: Record<AccessStatus, AccessStatusKey> = {
  joined: "accessStatusJoined",
  pending: "accessStatusPending",
  blocked: "accessStatusBlocked",
};

/** Which i18n label describes an access-list entry status. */
export function accessStatusKey(status: AccessStatus): AccessStatusKey {
  return ACCESS_STATUS_KEYS[status] ?? "accessStatusJoined";
}

export type JoinStatusKey = "joinStatusActive" | "joinStatusOff" | "joinStatusExpired" | "joinStatusUsedUp";

const JOIN_STATUS_KEYS: Record<JoinLinkStatus, JoinStatusKey> = {
  active: "joinStatusActive",
  disabled: "joinStatusOff",
  expired: "joinStatusExpired",
  "used-up": "joinStatusUsedUp",
};

/** Which i18n label describes a join link status. */
export function joinStatusKey(status: JoinLinkStatus): JoinStatusKey {
  return JOIN_STATUS_KEYS[status] ?? "joinStatusOff";
}

/** The projector overlay shows the link without its protocol or trailing slash. */
export function shortJoinUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
}

/** Text field to a number: empty means 0 (unlimited); anything non-integer is NaN (the caller rejects it). */
export function parseMaxUses(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === "") return 0;
  const value = Number(trimmed);
  return Number.isInteger(value) ? value : Number.NaN;
}
