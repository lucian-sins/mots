/**
 * How the app answers a press: what is pressed gives way under the finger and springs back, and the
 * press has its sound. One set of listeners for the whole document, so a new button needs nothing.
 *
 * `data-sound="trash"` on an element, or around a group, names another sound; `data-sound=""` is
 * silence, for things that are heard in their own way.
 */
import { motionMode } from "../lib/motion";
import { cue } from "../lib/sfx";
import { SOUNDS, type SoundName } from "../lib/sound-synth";

const CONTROL = 'button, a[href], summary, [role="button"], [role="option"], [data-press]';

// -- sounds --------------------------------------------------------------------------------------

/** The first rule that fits names the sound of a press. */
export const PRESS_SOUNDS: readonly (readonly [selector: string, sound: SoundName | ""])[] = [
  // Picking rows of a list: the same sound wherever the row is touched.
  ['[role="option"], [role="option"] *', "select"],
  // A word is about to be heard, and the moves of a game are played by the game.
  [".audio-btn, .big-audio, [data-audio], .card-table :not(a)", ""],
  ['[data-tab-link], [role="tab"], .segmented > a', "tab"],
  ['[aria-pressed], [role="radio"], .sel-check-btn', "select"],
  ['.btn-destructive, .btn-delete[type="submit"]', "trash"],
  [".btn-primary, .cta-card", "tap"],
  ["*", "soft"],
];

function soundOf(control: Element): SoundName | null {
  const named = control.closest<HTMLElement>("[data-sound]")?.dataset.sound;
  const name = named ?? PRESS_SOUNDS.find(([selector]) => control.matches(selector))?.[1];
  return name && name in SOUNDS ? (name as SoundName) : null;
}

const isOff = (control: Element) => control.matches(':disabled, [aria-disabled="true"]');

// In the capture phase: the sound starts before the press does its work.
document.addEventListener(
  "click",
  (event) => {
    if (!event.isTrusted) return;
    const control = (event.target as Element | null)?.closest?.(CONTROL);
    if (!control || isOff(control)) return;
    const sound = soundOf(control);
    if (sound) cue(sound);
  },
  true,
);

// Switches, options and lists are heard when they change, by finger or by key.
document.addEventListener(
  "change",
  (event) => {
    const field = event.target;
    if (!event.isTrusted || !(field instanceof HTMLElement) || field.closest('[data-sound=""]')) return;
    if (field instanceof HTMLSelectElement) cue("select");
    else if (field instanceof HTMLInputElement && field.type === "radio") cue("select");
    else if (field instanceof HTMLInputElement && field.type === "checkbox") cue(field.checked ? "on" : "off");
  },
  true,
);

// -- the press itself ----------------------------------------------------------------------------

/** A row of a list or a tab lights up instead (global.css): shrinking, it would come loose from the others. */
const FLAT =
  ".me-row, .sheet-item, .card-row, .card-row-main, .member-row, .archived-row, .user-menu-item, .combo-option, .tab-item, .app-nav-link, .segmented-item, .seg button, .chat-word, .sentence > summary";
/** A link that is only a part of what is pressed. */
const PART_OF: readonly (readonly [part: string, whole: string])[] = [
  [".cover-card-panel", ".cover-card"],
  [".deck-row-link", ".deck-row"],
  [".class-card-link", ".class-card"],
];
/** A finger that rests this long is pressing; one that moves on is scrolling. */
const REST_MS = 40;
const DOWN_MS = 90;
const UP_MS = 380;

interface Press {
  box: HTMLElement;
  /** How far it gives way: the same few pixels for something small and something wide. */
  deep: number;
  held: Animation | null;
  timer: ReturnType<typeof setTimeout> | undefined;
}

let press: Press | null = null;

/** Let go: past its size and back, less each time. */
const springBack = (from: number, deep: number): Keyframe[] => [
  { scale: from, easing: "ease-out" },
  { scale: 1 + (1 - deep) * 0.45, offset: 0.42, easing: "ease-in-out" },
  { scale: 1 - (1 - deep) * 0.14, offset: 0.72, easing: "ease-in-out" },
  { scale: 1 },
];

function sink(p: Press): void {
  p.held = p.box.animate([{ scale: 1 }, { scale: p.deep }], { duration: DOWN_MS, easing: "ease-out", fill: "forwards" });
}

function letGo(pressed: boolean): void {
  const p = press;
  press = null;
  if (!p) return;
  clearTimeout(p.timer);
  if (p.held) {
    const now = Number.parseFloat(getComputedStyle(p.box).scale) || 1;
    p.held.cancel();
    if (pressed) p.box.animate(springBack(now, p.deep), UP_MS);
    else p.box.animate([{ scale: now }, { scale: 1 }], { duration: 160, easing: "ease-out" });
  } else if (pressed) {
    // A quick tap: down and up in one.
    const down = DOWN_MS / (DOWN_MS + UP_MS);
    const [first, ...rest] = springBack(p.deep, p.deep);
    p.box.animate(
      [{ scale: 1, easing: "ease-out" }, { ...first, offset: down }, ...rest.map((frame) => ({ ...frame, offset: down + (1 - down) * Number(frame.offset ?? 1) }))],
      DOWN_MS + UP_MS,
    );
  }
}

document.addEventListener(
  "pointerdown",
  (event) => {
    letGo(false);
    if (event.button !== 0 || !event.isPrimary) return;
    const control = (event.target as Element | null)?.closest?.(CONTROL);
    if (!(control instanceof HTMLElement) || isOff(control) || control.matches(FLAT) || motionMode() === "reduced") return;
    const whole = PART_OF.find(([part]) => control.matches(part))?.[1];
    const box = (whole && control.closest<HTMLElement>(whole)) || control;
    if (typeof box.animate !== "function" || box.offsetWidth === 0) return;
    const deep = Math.min(0.985, Math.max(0.92, 1 - 6 / box.offsetWidth));
    const p: Press = { box, deep, held: null, timer: undefined };
    press = p;
    if (event.pointerType === "mouse") sink(p);
    else p.timer = setTimeout(sink, REST_MS, p);
  },
  { capture: true, passive: true },
);
document.addEventListener("pointerup", () => letGo(true), { capture: true, passive: true });
document.addEventListener("pointercancel", () => letGo(false), { capture: true, passive: true });

// Safari on iPhone and iPad shows :active styles only on pages that listen to touches.
document.addEventListener("touchstart", () => undefined, { passive: true });
