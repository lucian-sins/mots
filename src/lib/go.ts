/**
 * Moving between the app's pages from code (islands and page scripts).
 *
 * Inside the signed-in app the page mover (scripts/pages.ts) changes pages in place, so sounds,
 * messages and animations carry on. Where it is not running (public pages, tests) these are plain
 * page loads.
 */

export interface GoOptions {
  /** This page is over or gone (a deleted deck, a saved change): the new one takes its place in the history. */
  replace?: boolean;
}

export interface Mover {
  go(href: string, options: GoOptions): void;
  refresh(): void;
  warm(href: string): void;
  /** The page below this one in the history ("" when unknown). */
  cameFrom(): string;
  /** Resolves when the movement between two pages is over (at once when there is none). */
  settled(): Promise<void>;
}

let mover: Mover | null = null;

export function setMover(next: Mover | null): void {
  mover = next;
}

export function go(href: string, options: GoOptions = {}): void {
  if (mover) mover.go(href, options);
  else if (options.replace) window.location.replace(href);
  else window.location.assign(href);
}

/** Show this page again with fresh data, where it was scrolled to. */
export function refresh(): void {
  if (mover) mover.refresh();
  else window.location.reload();
}

const FIELD = "input, textarea, select";
/** Nothing was touched for this long. */
const QUIET_MS = 700;
const TOUCHES = ["pointerdown", "pointerup", "touchmove", "scroll", "keydown"];

/** Is someone in the middle of something that a new copy of the page would undo? */
function handsOn(): boolean {
  if (document.activeElement?.matches(FIELD)) return true;
  // A sheet is open, rows are being picked or something is held down.
  if (document.querySelector("dialog[open], .sel-list.is-selecting, :active")) return true;
  // A search, or words not sent yet.
  const written = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('main :is([type="search"], [type="text"], textarea)');
  return [...written].some((field) => field.value !== field.defaultValue && field.offsetParent !== null);
}

/**
 * The same for changes made in the background (words completed, recordings found): never under
 * someone's hands.
 */
export function refreshWhenCalm(): void {
  const page = window.location.pathname;
  let touched = performance.now();
  const touch = () => {
    touched = performance.now();
  };
  for (const type of TOUCHES) window.addEventListener(type, touch, { capture: true, passive: true });
  const look = () => {
    const here = window.location.pathname === page; // moved on: that page is fresh anyway
    if (here && (performance.now() - touched < QUIET_MS || handsOn())) {
      window.setTimeout(look, 300);
      return;
    }
    for (const type of TOUCHES) window.removeEventListener(type, touch, { capture: true });
    if (here) refresh();
  };
  look();
}

/** Fetch a page that is likely to be next. */
export function warmPage(href: string): void {
  mover?.warm(href);
}

export function cameFrom(): string {
  if (mover) return mover.cameFrom();
  return typeof document === "undefined" ? "" : document.referrer;
}

export function pageSettled(): Promise<void> {
  return mover ? mover.settled() : Promise.resolve();
}
