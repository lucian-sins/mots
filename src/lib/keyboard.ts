/** The part of the page that is seen, as `window.visualViewport` tells it. */
export interface SeenPart {
  height: number;
  offsetTop: number;
  /** More than 1 while somebody has zoomed in. */
  scale: number;
}

export interface KeyboardRoom {
  /** How much of the page is not seen because of the keyboard; 0 when there is none. */
  keyboard: number;
  /** How far the browser has moved the view down by itself, to show the field. */
  panned: number;
}

/** Less than this is no keyboard: iOS 26 can leave 24px behind when it goes away. */
const MIN_KEYBOARD = 80;

/**
 * The on-screen keyboard lies over the page. The page (`total` high) does not get smaller, only the part of it
 * that is seen: the difference is the keyboard. (Zooming in makes that part smaller as well, but not on the screen.)
 */
export function keyboardOver(total: number, seen: SeenPart): KeyboardRoom {
  if (total - seen.height * seen.scale < MIN_KEYBOARD) return { keyboard: 0, panned: 0 };
  const keyboard = Math.round(total - seen.height);
  return { keyboard, panned: Math.min(keyboard, Math.max(0, Math.round(seen.offsetTop))) };
}

interface Span {
  top: number;
  bottom: number;
}

const EDGE = 8;
const LABEL = 32;
/** Some sheets have a button that stays at the bottom, over what is scrolled. */
const BUTTON = 96;

/** How far to scroll a sheet so that a field in it is seen. When not everything fits, what comes later here wins. */
export function scrollToShow(field: Span, room: Span): number {
  const start = field.top - room.top;
  const end = field.bottom - room.bottom;
  // Higher than the room and all over it: the browser itself follows what is being written.
  if (start < EDGE && end > -EDGE) return 0;
  let by = Math.max(0, end + BUTTON);
  by = Math.min(by, start - LABEL);
  by = Math.max(by, end + EDGE);
  return Math.min(by, start - EDGE);
}
