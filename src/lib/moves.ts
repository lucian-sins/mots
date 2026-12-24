/**
 * The moves of the games: a deck that is shuffled, a card that is drawn, turned over, put aside,
 * fetched back or tucked into the pile, and the small reactions (pop, shake, burst, confetti).
 *
 * Every move takes `at`, the moment it starts on the clock the sounds use too (performance.now()),
 * and its steps come from timeline.ts: a card that lands and its tap cannot drift apart. Only
 * transform and opacity are animated, so the graphics card does the work even while the page is
 * busy. With reduced motion a move is a short fade, or nothing.
 *
 * A card that leaves or turns over is a picture of it (`picture`): the real page has already
 * changed underneath, so no answer waits for an animation and fast players are never held up.
 * Looking back at solved cards, the cards themselves move: they stay on the page.
 */

import { motionMode, particleVectors } from "./motion";
import {
  DEAL_LAND_MS,
  DEAL_MS,
  FLIP_LAND_MS,
  FLIP_MS,
  FLIP_TURN_MS,
  PAIR_LAND_MS,
  SHUFFLE_FALL_MS,
  SHUFFLE_MS,
  SHUFFLE_SPLIT_MS,
  SHUFFLE_SQUARE_MS,
  SLIDE_MS,
  shuffleLanding,
} from "./timeline";

const SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** Faster and faster, as something that falls. */
const FALL = "cubic-bezier(0.5, 0, 0.9, 0.7)";

const calm = () => motionMode() === "reduced";

/** A keyframe with its time in milliseconds from the start of the move. */
export type Frame = Keyframe & { ms: number };

export function timed(frames: readonly Frame[]): Keyframe[] {
  const total = frames[frames.length - 1].ms;
  return frames.map(({ ms, ...frame }) => ({ ...frame, offset: ms / total }));
}

/** Animate an element from the moment `at`. Until then it shows the first frame. */
export function move(el: Element | null | undefined, frames: readonly Frame[], at: number, options: KeyframeAnimationOptions = {}): Animation | null {
  if (!el || typeof el.animate !== "function") return null;
  const animation = el.animate(timed(frames), { duration: frames[frames.length - 1].ms, fill: "backwards", ...options });
  try {
    // The page's timeline and performance.now() count from the same zero.
    animation.startTime = at;
  } catch {
    // an old engine: it starts with the next frame
  }
  return animation;
}

/** Take a picture (or a particle) away when its move is over. */
function removeAfter(el: Element, animation: Animation | null): void {
  if (!animation) return el.remove();
  const gone = () => el.remove();
  animation.finished.then(gone, gone);
}

export function fadeIn(el: Element | null | undefined, at = performance.now()): void {
  move(el, [{ ms: 0, opacity: 0 }, { ms: 160, opacity: 1 }], at);
}

// ---------------------------------------------------------------------------
// Pictures of cards
// ---------------------------------------------------------------------------

/** Somebody fast: whatever was still moving is taken where it was going. */
export function settle(el: Element): void {
  for (const animation of el.getAnimations?.() ?? []) {
    try {
      animation.finish();
    } catch {
      // endless: it has no end to go to
    }
  }
}

/** Where each picture was taken: a move need not ask the page again. */
const taken = new WeakMap<Element, DOMRect>();
const boxOf = (el: Element): DOMRect => taken.get(el) ?? el.getBoundingClientRect();

/**
 * Copies of elements, on `layer`, exactly where the elements are now; the last one lies on top.
 * All of them are measured before the first copy is there: each change in between would make the
 * page work out its layout once more, in the very moment a card should start to move.
 */
export function pictures(els: readonly HTMLElement[], layer: HTMLElement): HTMLElement[] {
  els.forEach(settle);
  const origin = layer.getBoundingClientRect();
  const boxes = els.map((el) => el.getBoundingClientRect());
  const copies = els.map((el, i) => {
    const copy = el.cloneNode(true) as HTMLElement;
    for (const node of [copy, ...copy.querySelectorAll("[id], [autofocus]")]) {
      node.removeAttribute("id");
      node.removeAttribute("autofocus");
    }
    copy.style.position = "absolute";
    copy.style.left = `${boxes[i].left - origin.left}px`;
    copy.style.top = `${boxes[i].top - origin.top}px`;
    copy.style.width = `${boxes[i].width}px`;
    copy.style.height = `${boxes[i].height}px`;
    copy.style.margin = "0";
    taken.set(copy, boxes[i]);
    return copy;
  });
  layer.append(...copies);
  return copies;
}

export const picture = (el: HTMLElement, layer: HTMLElement): HTMLElement => pictures([el], layer)[0];

/** The buttons of the finished question: gone before the new ones have come up. */
export function dropAway(copy: HTMLElement, at: number): void {
  if (calm()) return copy.remove();
  removeAfter(copy, move(copy, [{ ms: 0, opacity: 1 }, { ms: 110, opacity: 0 }], at, { fill: "both", easing: "ease-out" }));
}

/** The same for the buttons of a card that stays on the page, out of view. */
export function dropDock(dock: Element | null, at: number): Animation | null {
  if (calm()) return null;
  return move(dock, [{ ms: 0, opacity: 1, visibility: "visible" }, { ms: 110, opacity: 0, visibility: "visible" }], at, { easing: "ease-out" });
}

/** The buttons under a card that is back in view come up from the edge, as `dock-in` (global.css) does for a new one. */
export function raise(dock: Element | null, at: number): void {
  if (!dock || calm()) return;
  dock.querySelectorAll(":scope > :not(.grid), :scope > .grid > *").forEach((button, i) => {
    move(button, [{ ms: 0, opacity: 0, transform: "translateY(14px)", easing: SOFT }, { ms: 170 }], at + 20 + i * 18);
  });
}

/** Move the edges of the pile that lies under a card. */
function movePile(card: HTMLElement, frames: readonly Frame[], at: number, options: KeyframeAnimationOptions = {}): void {
  for (const pseudoElement of ["::before", "::after"]) move(card.parentElement, frames, at, { ...options, pseudoElement });
}

/** A card of another height takes the place of `old`: the pile grows or shrinks to it instead of jumping. */
function fitPile(old: HTMLElement | null, card: HTMLElement, at: number): void {
  const ratio = old ? old.offsetHeight / Math.max(1, card.offsetHeight) : 1;
  if (Math.abs(ratio - 1) < 0.01) return;
  movePile(card, [{ ms: 0, transform: `scaleY(${ratio.toFixed(4)})`, easing: SOFT }, { ms: 300, transform: "scaleY(1)" }], at, { composite: "add" });
}

/** Turned over: the old side up to its edge, the new side from there until it lies flat. */
export function turnOver(old: HTMLElement | null, card: HTMLElement, at: number): void {
  if (calm()) {
    old?.remove();
    return fadeIn(card, at);
  }
  const depth = `perspective(${Math.round(Math.max(1100, card.offsetWidth * 3))}px)`;
  fitPile(old, card, at);
  if (old) {
    removeAfter(
      old,
      move(
        old,
        [
          { ms: 0, transform: `${depth} translateY(0) rotateY(0) scale(1)`, easing: "cubic-bezier(0.45, 0, 0.85, 0.6)" },
          { ms: FLIP_TURN_MS, transform: `${depth} translateY(-9px) rotateY(90deg) scale(1.03)` },
        ],
        at,
        { fill: "both" },
      ),
    );
  }
  const lands = FLIP_LAND_MS - FLIP_TURN_MS;
  move(
    card,
    [
      { ms: 0, transform: `${depth} translateY(-9px) rotateY(-90deg) scale(1.03)`, easing: "cubic-bezier(0.15, 0.5, 0.5, 1)" },
      { ms: lands, transform: `${depth} translateY(0) rotateY(0) scale(1)`, easing: "ease-out" },
      { ms: lands + 40, transform: `${depth} translateY(1px) rotateY(0) scale(0.996)`, easing: "ease-in-out" },
      { ms: FLIP_MS - FLIP_TURN_MS, transform: `${depth} translateY(0) rotateY(0) scale(1)` },
    ],
    at + FLIP_TURN_MS,
  );
}

// Where a card is on its way. A finger holds it anywhere in between, and the moves go on from there.

/** How far a card goes to be off the table, on the left of the place it lies in. */
export const offTable = (place: { right: number; width: number }): number => Math.round(Math.min(place.right + 30, place.width * 1.12));

/** How a card goes the rest of its way. */
export interface Glide {
  ms: number;
  easing: string;
}

/**
 * A finger lets go of a card `px` pixels before the end of its way: the card goes on at the speed
 * it had there (pixels per millisecond), and takes `calm` milliseconds at most. Without that the
 * hand-over is seen, as a jump or a stop. `stays`: it slows down into its place; otherwise it leaves.
 */
export function carryOn(px: number, speed: number, calm: number, stays: boolean): Glide {
  const ms = Math.round(Math.max(calm * 0.5, Math.min(calm, ((stays ? 2 : 1) * px) / Math.max(speed, 0.001))));
  // How steep the curve begins: 1 would be the average speed of the whole way.
  const start = Math.max(stays ? 0.6 : 0.4, Math.min(stays ? 3 : 2.4, (speed * ms) / Math.max(1, px)));
  return { ms, easing: `cubic-bezier(0.3, ${(0.3 * start).toFixed(3)}, ${stays ? "0.35, 1" : "0.7, 0.8"})` };
}

/** Going to the left: 0 = in its place, 1 = off the table (`far`). */
export const asidePose = (gone: number, far: number): string =>
  `translate(${(-far * gone).toFixed(1)}px, ${(16 * gone).toFixed(1)}px) rotate(${(-7 * gone).toFixed(2)}deg) scale(1)`;

/** In the middle of a wide page a card must not appear or vanish at once: it is clear on the inner half of its way. */
export const asideClear = (gone: number): number => Math.min(1, Math.max(0, (1 - gone) / 0.45));

/** Under a card that comes or goes: 0 = in its place, 1 = the first of the pile (just where global.css draws its edge). */
export const belowPose = (deep: number): string => `translateY(${(6 * deep).toFixed(2)}px) scaleX(${(1 - 0.033 * deep).toFixed(4)})`;

/** The next card of the pile comes up into the place of `old`, or from where a finger had uncovered it (`pose`). */
export function comeUp(old: HTMLElement | null, card: HTMLElement, at: number, pose = "translateY(12px) scale(0.95)"): void {
  if (calm()) return fadeIn(card, at);
  fitPile(old, card, at);
  move(
    card,
    [
      { ms: 0, transform: pose, easing: "cubic-bezier(0.3, 0.6, 0.4, 1)" },
      { ms: DEAL_LAND_MS, transform: "translateY(-2px) scale(1.004)", easing: "ease-in-out" },
      { ms: DEAL_MS, transform: "translateY(0) scale(1)" },
    ],
    at,
  );
}

/** Where a finger let go of a card: `gone` of its way to the side, as `clear` as it was there, at this `speed` (0: it had stopped). */
export interface Released {
  gone: number;
  clear?: number;
  speed?: number;
}

/** A finished card goes off the table (`far`), by itself or from where a finger had brought it. */
export function goAside(card: HTMLElement, at: number, far: number, { gone, clear = 1, speed = 0 }: Released): Animation | null {
  const { ms, easing } = gone > 0 ? carryOn(far * (1 - gone), speed, 60 + SLIDE_MS * (1 - gone), false) : { ms: SLIDE_MS, easing: "cubic-bezier(0.4, 0, 0.75, 0.6)" };
  return move(
    card,
    [
      { ms: 0, transform: asidePose(gone, far), opacity: clear, easing },
      ...(clear === 1 ? [{ ms: ms * 0.55, opacity: 1 }] : []),
      { ms, transform: asidePose(1, far), opacity: 0 },
    ],
    at,
    { fill: "both" },
  );
}

/** The same for the picture of a card. */
export function putAside(old: HTMLElement, at: number, from: Released = { gone: 0 }): void {
  if (calm()) return old.remove();
  removeAfter(old, goAside(old, at, offTable(boxOf(old)), from));
}

/** An earlier card comes back from the side and is laid on the pile, `glide.ms` after `at`. */
export function comeBack(card: HTMLElement, at: number, far: number, { gone, clear = 1 }: Released, glide: Glide): void {
  if (calm()) return fadeIn(card, at);
  const lands = glide.ms;
  move(
    card,
    [
      { ms: 0, transform: asidePose(gone, far), easing: glide.easing, ...(clear < 1 ? { opacity: clear } : {}) },
      ...(clear < 1 ? [{ ms: lands * 0.45, opacity: 1 }] : []),
      { ms: lands, transform: asidePose(0, far), easing: "ease-out" },
      { ms: lands + 45, transform: "translate(0px, 1px) rotate(0deg) scale(0.996)", easing: "ease-in-out" },
      { ms: lands + 110, transform: asidePose(0, far) },
    ],
    at,
  );
}

/** What lies under a card that lands is there a little longer than that one needs. */
const UNDER_MS = 80;

/** A card stays under the one that comes back over it (or was never pushed far enough). */
export function goUnder(card: Element | null, at: number, deep: number, ms: number): Animation | null {
  return move(card, [{ ms: 0, transform: belowPose(deep), easing: "ease-out" }, { ms, transform: belowPose(1) }, { ms: ms + UNDER_MS, transform: belowPose(1) }], at, { fill: "both" });
}

/** Taller than the card that covers it, it would still be seen: it fades away meanwhile. */
export function fadeUnder(place: Element | null, at: number, ms: number): Animation | null {
  return move(place, [{ ms: 0, opacity: 1 }, { ms: ms + 25, opacity: 1 }, { ms: ms + UNDER_MS, opacity: 0 }], at, { fill: "both" });
}

export const SPRING_MS = 300;

/** Let go too early: from where the finger had it (`pose`) back into its place. */
export function springBack(card: HTMLElement, at: number, pose: string): void {
  if (!pose) return;
  move(card, [{ ms: 0, transform: pose, easing: "cubic-bezier(0.34, 1.4, 0.64, 1)" }, { ms: calm() ? 90 : SPRING_MS, transform: "none" }], at);
}

/** A missed card goes back into the pile, under the next one: it will come again. */
export function tuckUnder(old: HTMLElement, under: HTMLElement, at: number, gone = 0): void {
  if (calm()) return old.remove();
  // Pushed by a finger it is on the left already, and goes under from there.
  const side = gone > 0 ? -1 : 1;
  const out = `translate(${36 * side}%, -6px) rotate(${5 * side}deg) scale(1)`;
  const outMs = 150;
  const below = old.cloneNode(true) as HTMLElement;
  // Not to be seen before the card is beside the pile: only its own move shows it.
  below.style.opacity = "0";
  under.append(below);
  removeAfter(
    old,
    move(
      old,
      [
        { ms: 0, transform: asidePose(gone, offTable(boxOf(old))), easing: "cubic-bezier(0.3, 0.3, 0.5, 1)" },
        { ms: outMs, transform: out },
      ],
      at,
      { fill: "both" },
    ),
  );
  removeAfter(
    below,
    move(
      below,
      [
        { ms: 0, transform: out, opacity: 1, easing: "cubic-bezier(0.5, 0, 0.5, 1)" },
        { ms: 210, transform: "translate(0, 12px) rotate(0) scale(0.94)", opacity: 1 },
      ],
      at + outMs,
      { fill: "none" },
    ),
  );
}

// ---------------------------------------------------------------------------
// The opening
// ---------------------------------------------------------------------------

/** Where card `i` of the deck lies before and after the shuffle: a neat stack with a visible edge. */
export const stackLift = (i: number): number => -i * 1.1;

/** The steps of one card in the shuffle: into its half, up at the edge, onto the pile, and square. */
export function riffleFrames(i: number, cards: number): Frame[] {
  const side = i % 2 ? 1 : -1;
  const rank = Math.floor(i / 2);
  const lands = shuffleLanding(i, cards);
  const falls = Math.max(SHUFFLE_SPLIT_MS + 1, lands - SHUFFLE_FALL_MS);
  const half = `translate(${side * (62 + rank * 1.5)}px, ${5 - rank * 1.5}px) rotate(${side * (7 + rank * 0.5)}deg)`;
  const bent = `translate(${side * (58 + rank * 1.5)}px, ${-4 - rank * 2}px) rotate(${side * (11 + rank * 0.6)}deg)`;
  const down = `translate(${side * (13 - rank)}px, ${rank % 2 ? 2 : -1}px) rotate(${side * (2 - rank * 0.3)}deg)`;
  return [
    { ms: 0, transform: "translate(0, 0) rotate(0)", easing: "cubic-bezier(0.35, 0.3, 0.3, 1)" },
    { ms: SHUFFLE_SPLIT_MS, transform: half, easing: "ease-in-out" },
    { ms: falls, transform: bent, easing: FALL },
    { ms: lands, transform: down },
    { ms: SHUFFLE_SQUARE_MS - 60, transform: down, easing: "ease-in" },
    { ms: SHUFFLE_SQUARE_MS, transform: "translate(0, 0) rotate(0)" },
    { ms: SHUFFLE_MS, transform: "translate(0, 0) rotate(0)" },
  ];
}

/** The deck is split, riffled together and squared. Resolves when it lies still (or was stopped). */
export function riffle(stack: HTMLElement, at: number): { done: Promise<void>; stop(): void } {
  const cards = Array.from(stack.children);
  const moves = cards.map((card, i) => move(card, riffleFrames(i, cards.length), at));
  // The hand taps the finished deck on the table.
  moves.push(
    move(
      stack,
      [
        { ms: 0, transform: "translateY(0)" },
        { ms: SHUFFLE_SPLIT_MS, transform: "translateY(-6px)" },
        { ms: SHUFFLE_SQUARE_MS - 60, transform: "translateY(-5px)", easing: FALL },
        { ms: SHUFFLE_SQUARE_MS, transform: "translateY(2px)", easing: "ease-out" },
        { ms: SHUFFLE_MS, transform: "translateY(0)" },
      ],
      at,
    ),
  );
  const running = moves.filter((animation) => animation !== null);
  return {
    done: Promise.all(running.map((animation) => animation.finished)).then(
      () => undefined,
      () => undefined,
    ),
    stop: () => running.forEach((animation) => animation.cancel()),
  };
}

/** The first card: taken off the shuffled deck and turned over as it grows into its place. */
export function drawCard(deck: { top: HTMLElement; rest: HTMLElement } | null, card: HTMLElement, at: number): void {
  if (calm() || !deck) {
    deck?.top.remove();
    deck?.rest.remove();
    return calm() ? fadeIn(card, at) : comeUp(null, card, at);
  }
  const from = deck.top.getBoundingClientRect();
  const to = card.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2);
  const dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const depth = "perspective(1100px)";
  const grown = 1.3;
  removeAfter(
    deck.top,
    move(
      deck.top,
      [
        { ms: 0, transform: `translate(0, 0) ${depth} rotateY(0) scale(1)`, easing: "cubic-bezier(0.4, 0, 0.85, 0.6)" },
        { ms: FLIP_TURN_MS, transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 14}px) ${depth} rotateY(90deg) scale(${grown})` },
      ],
      at,
      { fill: "both" },
    ),
  );
  // The new card soon covers what is left of the deck: it becomes the pile underneath.
  movePile(card, [{ ms: 0, opacity: 0 }, { ms: 70, opacity: 1 }], at + FLIP_LAND_MS - 70);
  removeAfter(
    deck.rest,
    move(
      deck.rest,
      [
        { ms: 0, opacity: 1, transform: "translate(0, 0)" },
        { ms: FLIP_TURN_MS, opacity: 1, transform: `translate(${dx * 0.6}px, ${dy * 0.6}px)` },
        { ms: FLIP_LAND_MS, opacity: 0, transform: `translate(${dx}px, ${dy}px)` },
      ],
      at,
      { fill: "both" },
    ),
  );
  const start = ((from.height * grown) / to.height).toFixed(3);
  const lands = FLIP_LAND_MS - FLIP_TURN_MS;
  move(
    card,
    [
      { ms: 0, transform: `translate(${-dx * 0.5}px, ${-dy * 0.5 - 14}px) ${depth} rotateY(-90deg) scale(${start})`, easing: "cubic-bezier(0.15, 0.45, 0.45, 1)" },
      { ms: lands, transform: `translate(0, 0) ${depth} rotateY(0) scale(1.012)`, easing: "ease-in-out" },
      { ms: FLIP_MS - FLIP_TURN_MS, transform: `translate(0, 0) ${depth} rotateY(0) scale(1)` },
    ],
    at + FLIP_TURN_MS,
  );
}

/** A small card (a pair, a result) thrown onto the table; it lands PAIR_LAND_MS after `at`. */
export function dealTile(el: Element | null | undefined, at: number, lean = -6): void {
  if (calm()) return fadeIn(el, at);
  move(
    el,
    [
      { ms: 0, opacity: 0, transform: `translate(${lean * 4}px, -42px) rotate(${lean}deg) scale(1.07)`, easing: "cubic-bezier(0.3, 0.2, 0.6, 1)" },
      { ms: 60, opacity: 1 },
      { ms: PAIR_LAND_MS, opacity: 1, transform: "translate(0, 0) rotate(0) scale(0.985)", easing: "ease-out" },
      { ms: PAIR_LAND_MS + 110, opacity: 1, transform: "translate(0, 0) rotate(0) scale(1)" },
    ],
    at,
  );
}

// ---------------------------------------------------------------------------
// Reactions
// ---------------------------------------------------------------------------

/** Right: it jumps up and settles. */
export function pop(el: Element | null | undefined, at: number, size = 1.06): void {
  if (calm()) return;
  move(
    el,
    [
      { ms: 0, transform: "scale(1)", easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
      { ms: 110, transform: `scale(${size})`, easing: "ease-in-out" },
      { ms: 240, transform: `scale(${1 - (size - 1) * 0.28})`, easing: "ease-in-out" },
      { ms: 360, transform: "scale(1)" },
    ],
    at,
    { fill: "none" },
  );
}

/** Wrong: it shakes its head, less each time (also while it is still on its way back to its place). */
export function shake(el: Element | null | undefined, at: number): void {
  if (calm()) return;
  const steps = [0, -7, 6, -5, 3.5, -2, 0];
  move(
    el,
    steps.map((x, i) => ({ ms: i * 60, translate: `${x}px`, easing: "ease-in-out" })),
    at,
    { fill: "none" },
  );
}

/** Combo counter: a jump and a wobble on each increase, bigger when it reaches x3, x5 and x10. */
export function wobble(el: Element | null | undefined, big: boolean, at: number): void {
  if (calm()) return;
  const s = big ? 1.5 : 1.24;
  const r = big ? 12 : 7;
  move(
    el,
    [
      { ms: 0, transform: "scale(1) rotate(0)", easing: "cubic-bezier(0.2, 0.7, 0.4, 1)" },
      { ms: 120, transform: `scale(${s}) rotate(${-r}deg)`, easing: "ease-in-out" },
      { ms: 240, transform: `scale(${1 + (s - 1) / 2}) rotate(${r * 0.7}deg)`, easing: "ease-in-out" },
      { ms: 360, transform: `scale(1.04) rotate(${-r / 4}deg)`, easing: "ease-in-out" },
      { ms: 460, transform: "scale(1) rotate(0)" },
    ],
    at,
    { fill: "none" },
  );
}

/** A broken combo deflates. */
export function deflate(el: Element | null | undefined): Animation | null {
  if (calm()) return null;
  return move(el, [{ ms: 0, transform: "scale(1)", opacity: 1, easing: "ease-in" }, { ms: 240, transform: "scale(0.4) rotate(-12deg)", opacity: 0 }], performance.now(), { fill: "both" });
}

// ---------------------------------------------------------------------------
// Sparks and confetti
// ---------------------------------------------------------------------------

export const SPARK_COLORS = ["#4f9a63", "#e0a52b", "#c4553d"] as const;
/** Sparks around a whole card; a button takes fewer. */
export const CARD_SPARKS = 24;

/** Where sparks leave the edge of a box (measured from its centre), and how far each one is thrown: away from it. */
export function edgeSparks(count: number, width: number, height: number) {
  const [w, h] = [width / 2, height / 2];
  return particleVectors(count).map((dot, i) => {
    // Golden ratio: all the way around, never in a regular pattern.
    let along = ((i * 0.618034 + 0.09) % 1) * 2 * (width + height);
    let [x, y, nx, ny] = [along - w, -h, 0, -1];
    if (along >= width) {
      along -= width;
      if (along < height) [x, y, nx, ny] = [w, along - h, 1, 0];
      else if (along < height + width) [x, y, nx, ny] = [w - (along - height), h, 0, 1];
      else [x, y, nx, ny] = [-w, h - (along - height - width), -1, 0];
    }
    const out = 24 + ((i * 47) % 97);
    const aside = ((i * 37) % 60) - 30;
    return { ...dot, x, y, dx: nx * out + (x / w) * 24 + Math.abs(ny) * aside, dy: ny * out + (y / h) * 24 + Math.abs(nx) * aside };
  });
}

/** The path of one dot: thrown out, slowed by the air, pulled down. */
export function flight(dot: { dx: number; dy: number; spin: number }, power = 1, ms = 820): Frame[] {
  const steps = 9;
  return Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const out = (1 - Math.exp(-4.2 * t)) / (1 - Math.exp(-4.2));
    const x = dot.dx * power * out;
    const y = dot.dy * power * out + 66 * t * t * Math.max(1, power * 0.8);
    const size = t < 0.15 ? 0.4 + 4.6 * t : 1.09 - 0.55 * (t - 0.15);
    return {
      ms: t * ms,
      opacity: t < 0.6 ? 1 : Math.max(0, 1 - (t - 0.6) / 0.4),
      transform: `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px)) rotate(${(dot.spin * t * 1.5).toFixed(0)}deg) scale(${size.toFixed(2)})`,
    };
  });
}

/**
 * Right: a ring of light runs out from the edge of an element and sparks fly off it. They leave
 * from the edge, so what is written there can be read meanwhile. (Fixed, above everything, gone
 * within a second.)
 */
export function burst(el: Element | null | undefined, colors: readonly string[], { count = 14, power = 1, ring = true, at = performance.now() } = {}): void {
  if (!el || calm() || typeof document === "undefined") return;
  const box = el.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const show = (className: string, style: string, frames: Frame[]) => {
    const node = document.createElement("span");
    node.setAttribute("aria-hidden", "true");
    node.className = className;
    node.style.cssText = `opacity:0;${style}`;
    document.body.append(node);
    removeAfter(node, move(node, frames, at, { fill: "none" }));
  };
  if (ring) {
    const radius = getComputedStyle(el.querySelector(".game-card") ?? el).borderRadius;
    // The same few pixels on every side, whatever the shape.
    const grown = (px: number) => `scale(${(1 + (2 * px) / box.width).toFixed(4)}, ${(1 + (2 * px) / box.height).toFixed(4)})`;
    show("fx-ring", `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;border-radius:${radius}`, [
      { ms: 0, opacity: 0, transform: grown(-3), easing: SOFT },
      { ms: 130, opacity: 1, transform: grown(0), easing: "ease-out" },
      { ms: 440, opacity: 0, transform: grown(7) },
    ]);
  }
  edgeSparks(count, box.width, box.height).forEach((dot, i) =>
    show(
      i % 3 === 0 ? "fx-dot fx-square" : "fx-dot",
      `left:${box.left + box.width / 2 + dot.x}px;top:${box.top + box.height / 2 + dot.y}px;width:${dot.size}px;height:${dot.size}px;background:${colors[i % colors.length]}`,
      flight(dot, power, 740 + (i % 4) * 60),
    ),
  );
}

/** One piece of the confetti rain: how it falls, sways and flutters. */
export function fallFrames(i: number, height: number): Frame[] {
  const ms = 2300 + ((i * 397) % 1100);
  const sway = 14 + ((i * 31) % 26);
  const phase = (i * 1.7) % 6.28;
  const steps = 9;
  return Array.from({ length: steps }, (_, n) => {
    const t = n / (steps - 1);
    const y = -40 + (height + 80) * (0.86 * t + 0.14 * t * t);
    const x = Math.sin(phase + t * 7) * sway + ((i % 5) - 2) * 16 * t;
    return {
      ms: t * ms,
      opacity: t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2,
      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotateZ(${((i * 47) % 360) + Math.round(t * (i % 2 ? 300 : -260))}deg) rotateX(${Math.round(t * (640 + (i % 4) * 180))}deg)`,
    };
  });
}

/** A round worth celebrating: paper rain over the whole screen, once. */
export function confetti(colors: readonly string[], at = performance.now(), count = 46): void {
  if (calm() || typeof document === "undefined") return;
  const rain = document.createElement("div");
  rain.className = "fx-rain";
  rain.setAttribute("aria-hidden", "true");
  let last: Animation | null = null;
  let end = 0;
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    piece.className = i % 4 === 0 ? "fx-paper is-round" : "fx-paper";
    piece.style.cssText = `left:${((i * 61.8) % 100).toFixed(1)}%;background:${colors[i % colors.length]};width:${7 + (i % 4) * 2}px;height:${i % 4 === 0 ? 9 : 12 + ((i * 5) % 7)}px`;
    rain.append(piece);
    if (i === 0) document.body.append(rain);
    const frames = fallFrames(i, window.innerHeight);
    const start = at + ((i * 173) % 620);
    const fall = move(piece, frames, start, { fill: "both" });
    const over = start + frames[frames.length - 1].ms;
    if (over > end) [last, end] = [fall, over];
  }
  removeAfter(rain, last);
}
