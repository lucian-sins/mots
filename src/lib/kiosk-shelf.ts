/** What the pages need to know about the kiosk (kiosk.ts is for the server): its levels and its pictures. */

import { DRAWN } from "./drawn.ts";
import type { LearntLang } from "./lang.ts";

export const KIOSK_LEVELS = ["a", "b", "c"] as const;
export type KioskLevel = (typeof KIOSK_LEVELS)[number];

export const isKioskLevel = (value: unknown): value is KioskLevel => KIOSK_LEVELS.includes(value as KioskLevel);

/** Where somebody starts: at the level they gave themselves (A1 to C2), or at the first one. */
export function startLevel(ownLevel: string): KioskLevel {
  const letter = ownLevel.charAt(0).toLowerCase();
  return isKioskLevel(letter) ? letter : "a";
}

/** The picture of a ready-made deck, 64 × 64. */
export const kioskIconSrc = (key: string): string => `/icons/kiosk/${key}.webp${DRAWN}`;

/** The stand itself, 120 × 104: it looks like the ones where that language is spoken. */
export const kioskStandSrc = (lang: LearntLang): string => `/icons/kiosk/stand-${lang}.webp${DRAWN}`;
