/**
 * Game motion and the per-device effect settings (sounds on/off, animations full/reduced).
 *
 * Everything animated here is transform/opacity only, through the Web Animations API (no library).
 * `prefers-reduced-motion` forces "reduced": fades only, no shake, particles, shuffle or wobble.
 * The pure helpers (settings, decisions, particle layout) are unit-tested; the DOM ones are thin.
 */

export type MotionPref = "full" | "reduced";
export interface FxSettings {
  sounds: boolean;
  motion: MotionPref;
}

export const FX_KEY = "mots:fx";
export const FX_DEFAULTS: FxSettings = { sounds: true, motion: "full" };
/** Fired on window when the settings change, so open islands can follow. */
export const FX_EVENT = "mots:fx-change";

type Store = Pick<Storage, "getItem" | "setItem">;

function deviceStore(): Store | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

/** Stored JSON -> settings; anything missing or malformed falls back to the defaults. */
export function parseFx(raw: string | null | undefined): FxSettings {
  try {
    const data = JSON.parse(raw ?? "null") as Partial<FxSettings> | null;
    return {
      sounds: typeof data?.sounds === "boolean" ? data.sounds : FX_DEFAULTS.sounds,
      motion: data?.motion === "reduced" ? "reduced" : FX_DEFAULTS.motion,
    };
  } catch {
    return { ...FX_DEFAULTS };
  }
}

export function readFx(store: Store | null = deviceStore()): FxSettings {
  try {
    return parseFx(store?.getItem(FX_KEY));
  } catch {
    return { ...FX_DEFAULTS };
  }
}

export function writeFx(patch: Partial<FxSettings>, store: Store | null = deviceStore()): FxSettings {
  const next = { ...readFx(store), ...patch };
  try {
    store?.setItem(FX_KEY, JSON.stringify(next));
  } catch {
    // private mode / quota: the choice then lasts for this page only
  }
  if (typeof window !== "undefined") {
    applyMotionAttr();
    window.dispatchEvent(new CustomEvent(FX_EVENT));
  }
  return next;
}

/** The OS setting wins over the user's choice; a user can always choose "reduced" on their own. */
export function resolveMotion(pref: MotionPref, prefersReduced: boolean): MotionPref {
  return prefersReduced ? "reduced" : pref;
}

export function motionMode(): MotionPref {
  const os = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  return resolveMotion(readFx().motion, os);
}

/** CSS hook: `html[data-fx="reduced"]` switches the decorative animations off. */
export function applyMotionAttr(): void {
  if (typeof document !== "undefined") document.documentElement.dataset.fx = motionMode();
}

/** 0 below x3, then 1 (x3), 2 (x5), 3 (x10): colour and pop size of the combo counter. */
export function comboTier(combo: number): 0 | 1 | 2 | 3 {
  return combo >= 10 ? 3 : combo >= 5 ? 2 : combo >= 3 ? 1 : 0;
}

/** Particle layout: n small dots spread around the circle with a stable pseudo-random spread. */
export function particleVectors(count: number): { dx: number; dy: number; size: number; spin: number }[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = i * 2.399963 + 0.4; // golden angle: even spread, never a regular star
    const reach = 46 + ((i * 29) % 34);
    return { dx: Math.cos(angle) * reach, dy: Math.sin(angle) * reach - 10, size: 7 + ((i * 7) % 5), spin: ((i * 53) % 90) - 45 };
  });
}

// ---------------------------------------------------------------------------
// DOM animations (browser only)
// ---------------------------------------------------------------------------

const SPRING = "cubic-bezier(0.34, 1.56, 0.64, 1)";
const SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";

function run(el: Element | null | undefined, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
  if (!el || typeof el.animate !== "function") return null;
  return el.animate(keyframes, { fill: "backwards", ...options });
}

function fade(el: Element | null | undefined, delay = 0) {
  return run(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay });
}

/** The intro riffle: the stack splits in two halves and the cards interleave back (~700 ms). */
export function shuffleStack(cards: Element[]): Promise<unknown> {
  return Promise.all(
    cards.map((el, i) => {
      const side = i % 2 ? 1 : -1;
      const apart = `translate(${side * 58}px, ${(i - cards.length / 2) * 3}px) rotate(${side * 9}deg)`;
      const a = run(
        el,
        [
          { transform: "translate(0,0) rotate(0)" },
          { transform: apart, offset: 0.4 },
          { transform: `translate(${side * 10}px, ${-i * 2}px) rotate(${side * 2}deg)`, offset: 0.75 },
          { transform: "translate(0,0) rotate(0)" },
        ],
        { duration: 640, delay: i * 25, easing: "ease-in-out" },
      );
      return a ? a.finished.catch(() => undefined) : Promise.resolve();
    }),
  );
}

/** Correct: the card pops 1.04 and settles. */
export function pop(el: Element | null | undefined) {
  if (motionMode() === "reduced") return null;
  return run(el, [{ transform: "scale(1)" }, { transform: "scale(1.04)", offset: 0.4 }, { transform: "scale(1)" }], { duration: 260, easing: SPRING });
}

/** Wrong: 3 horizontal cycles of 6 px. */
export function shake(el: Element | null | undefined) {
  if (motionMode() === "reduced") return null;
  const x = (n: number) => ({ transform: `translateX(${n}px)` });
  return run(el, [x(0), x(-6), x(6), x(-6), x(6), x(-6), x(6), x(0)], { duration: 380, easing: "ease-in-out" });
}

/** The right answer turns up like a card turned over. */
export function flip(el: Element | null | undefined) {
  if (motionMode() === "reduced") return fade(el);
  return run(el, [{ opacity: 0, transform: "perspective(600px) rotateX(-85deg)" }, { opacity: 1, transform: "none" }], { duration: 340, delay: 120, easing: SOFT });
}

/** Combo counter: scale + wobble on each increase, bigger at the x3 / x5 / x10 tiers. */
export function wobble(el: Element | null | undefined, big: boolean) {
  if (motionMode() === "reduced") return null;
  const s = big ? 1.55 : 1.28;
  const r = big ? 14 : 8;
  return run(
    el,
    [
      { transform: "scale(1) rotate(0)" },
      { transform: `scale(${s}) rotate(${-r}deg)`, offset: 0.3 },
      { transform: `scale(${1 + (s - 1) / 2}) rotate(${r}deg)`, offset: 0.55 },
      { transform: `scale(1.05) rotate(${-r / 3}deg)`, offset: 0.8 },
      { transform: "scale(1) rotate(0)" },
    ],
    { duration: big ? 560 : 420, easing: "ease-out" },
  );
}

/** A broken combo deflates. */
export function deflate(el: Element | null | undefined) {
  if (motionMode() === "reduced") return null;
  return run(el, [{ transform: "scale(1)", opacity: 1 }, { transform: "scale(0.4) rotate(-12deg)", opacity: 0 }], { duration: 260, easing: "ease-in", fill: "forwards" });
}

/** Small dots flying out of an element (fixed, above everything, removed when done). */
export function burst(el: Element | null | undefined, colors: string[], count = 8, power = 1) {
  if (!el || motionMode() === "reduced" || typeof document === "undefined") return;
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  particleVectors(count).forEach((p, i) => {
    const dot = document.createElement("span");
    dot.setAttribute("aria-hidden", "true");
    dot.className = "fx-dot";
    dot.style.cssText = `left:${cx}px;top:${cy}px;width:${p.size}px;height:${p.size}px;background:${colors[i % colors.length]}`;
    document.body.appendChild(dot);
    const a = run(
      dot,
      [
        { opacity: 1, transform: "translate(-50%,-50%) scale(1)" },
        { opacity: 0, transform: `translate(calc(-50% + ${p.dx * power}px), calc(-50% + ${p.dy * power + 18}px)) rotate(${p.spin}deg) scale(0.4)` },
      ],
      { duration: 620 + (i % 3) * 60, easing: SOFT, fill: "forwards" },
    );
    if (a) a.onfinish = () => dot.remove();
    else dot.remove();
  });
}
