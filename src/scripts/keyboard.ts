/**
 * A sheet stands at the bottom of the screen, right where the on-screen keyboard comes, and phones lay the
 * keyboard over the page. While somebody writes in a sheet, `--keyboard` and `--panned` on it say how much is
 * covered; its style (global.css) keeps the content above that, and here the field is kept in sight.
 */
import { keyboardOver, scrollToShow } from "../lib/keyboard";

/** The keyboard, the view and the sheet do not move together, and not every phone tells when they do: so they are followed for a moment. */
const FOLLOW_MS = 800;
const NO_KEYBOARD = /^(?:button|checkbox|color|file|image|radio|range|reset|submit)$/;

const view = window.visualViewport;
let lifted: HTMLElement | null = null;
let until = 0;
let frame = 0;
let showField = false;

const isWritten = (el: Element | null): el is HTMLElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && !NO_KEYBOARD.test(el.type));

function set(sheet: HTMLElement, name: string, px: number): void {
  const value = `${px}px`;
  if (sheet.style.getPropertyValue(name) !== value) sheet.style.setProperty(name, value);
}

function keepInSight(field: HTMLElement): void {
  const body = field.closest(".sheet-body");
  if (!body) return;
  const by = scrollToShow(field.getBoundingClientRect(), body.getBoundingClientRect());
  if (by !== 0) body.scrollTop += by;
}

function place(): void {
  const field = document.activeElement;
  const sheet = isWritten(field) ? field.closest<HTMLElement>("dialog.sheet[open]") : null;
  const { keyboard, panned } = sheet ? keyboardOver(window.innerHeight, view!) : { keyboard: 0, panned: 0 };
  if (lifted && (lifted !== sheet || keyboard === 0)) {
    lifted.style.removeProperty("--keyboard");
    lifted.style.removeProperty("--panned");
    lifted = null;
  }
  if (!sheet || keyboard === 0) return;
  lifted = sheet;
  set(sheet, "--keyboard", keyboard);
  set(sheet, "--panned", panned);
  if (showField) keepInSight(field as HTMLElement);
}

function step(): void {
  place();
  if (performance.now() < until) {
    frame = requestAnimationFrame(step);
  } else {
    frame = 0;
    showField = false;
  }
}

/** `show`: the field may have gone out of sight. (Not when only the view moves: that can be the person looking around.) */
const follow = (show: boolean) => () => {
  if (!lifted && !document.querySelector("dialog.sheet[open]")) return;
  showField ||= show;
  until = performance.now() + FOLLOW_MS;
  frame ||= requestAnimationFrame(step);
};

if (view) {
  document.addEventListener("focusin", follow(true));
  document.addEventListener("focusout", follow(false));
  document.addEventListener("close", follow(false), true);
  // From here on the person decides where to look, until another field is touched.
  document.addEventListener("touchstart", () => void (showField = false), { passive: true, capture: true });
  view.addEventListener("resize", follow(true));
  view.addEventListener("scroll", follow(false));
}
