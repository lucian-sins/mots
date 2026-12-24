/**
 * A card that is pushed to a side with a finger (or a mouse). "¿Le o la?" takes it as an answer;
 * in every session it brings back the card before, or goes on to the one after (look-back.tsx).
 */

/** Let go beyond this many pixels, the push counts; so does a shorter flick (pixels, pixels per millisecond). */
export const SWIPE_PX = 80;
const FLICK_PX = 24;
const FLICK_SPEED = 0.45;
/** A finger that has rested this long is not flicking. */
const FLICK_MS = 60;

/** -1: to the left, 1: to the right, 0: neither. */
export type Side = -1 | 0 | 1;

/** A finger on a card: where it took it, where it is, and how fast it goes. */
export interface Push {
  from: number;
  x: number;
  at: number;
  speed: number;
}

export const take = (x: number, at: number): Push => ({ from: x, x, at, speed: 0 });

/** The side a card is pushed to, once that is far enough to count. */
export const pushedTo = (x: number): Side => (x < -SWIPE_PX ? -1 : x > SWIPE_PX ? 1 : 0);

/** The finger is at `x` now. True when the push counts from here on. */
export function follow(push: Push, x: number, at: number): boolean {
  const ms = at - push.at;
  if (ms > 0) push.speed = ((x - push.x) / ms) * 0.7 + push.speed * 0.3;
  const before = pushedTo(push.x - push.from);
  push.x = x;
  push.at = at;
  const side = pushedTo(x - push.from);
  return side !== 0 && side !== before;
}

/** How fast the finger goes as it is lifted (pixels per millisecond, less than 0 to the left): not at all once it has rested. */
export const speedAt = (push: Push, at: number): number => (at - push.at < FLICK_MS ? push.speed : 0);

/** The finger is lifted: far enough (or fast enough) the card goes to that side, otherwise it springs back (0). */
export function letGo(push: Push, at: number): Side {
  const x = push.x - push.from;
  const speed = speedAt(push, at);
  const flicked = Math.abs(x) > FLICK_PX && Math.abs(speed) > FLICK_SPEED && speed * x > 0;
  return pushedTo(x) || (flicked ? (x < 0 ? -1 : 1) : 0);
}

/** What a finger that has come down on the table is doing: pushing a card, or moving the page. "" = too early to say. */
export function heading(dx: number, dy: number, slop: number): "side" | "page" | "" {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < slop) return "";
  return Math.abs(dx) > Math.abs(dy) ? "side" : "page";
}

/** There is nothing on that side: the card gives way a little, less and less. */
export const lean = (x: number): number => Math.sign(x) * 28 * (1 - Math.exp(-Math.abs(x) / 110));
