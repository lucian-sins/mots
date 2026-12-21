/**
 * Avatar editor flow rules, kept framework-free so they can be unit tested.
 * The art catalogue itself lives in `avatar.ts`; read its body-split options
 * through `hairsFor` / `facialsFor` there, never from a hard-coded list.
 */
import { isAvatarJson, randomAvatar, type AvatarConfig, type BodyKey } from "./avatar";

export const AVATAR_TABS = [
  "gender",
  "skin",
  "hair",
  "face",
  "accessories",
  "clothes",
  "background",
] as const;
export type AvatarTab = (typeof AVATAR_TABS)[number];

/** Gender is the first, mandatory step: every other tab is locked until it is chosen. */
export function tabIsLocked(tab: AvatarTab, hasGender: boolean): boolean {
  return tab !== "gender" && !hasGender;
}

export function canSaveAvatar(hasGender: boolean): boolean {
  return hasGender;
}

export function canRandomizeAvatar(hasGender: boolean): boolean {
  return hasGender;
}

/** Stored v1 avatars already carry a body; empty or legacy values still have to choose one. */
export function storedAvatarHasGender(raw: string | null | undefined): boolean {
  return isAvatarJson(raw);
}

/** Randomize while keeping the chosen gender (and its valid hairs / facial hair). */
export function randomizeAvatar(body: BodyKey, seed?: string): AvatarConfig {
  return randomAvatar(seed, body);
}
