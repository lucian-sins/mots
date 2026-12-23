/**
 * How a sheet arrives, leaves, and follows a finger. Shared by ui/Sheet (islands) and the card
 * sheet of the deck page (scripts/card-sheet.ts); the arrival itself is a CSS animation.
 */
import { motionMode } from "../../lib/motion";
import { cue } from "../../lib/sfx";
import { justSwiped } from "./history-layer";

const isPhone = () => window.matchMedia("(max-width: 767px)").matches;

/** One sheet giving way to another is one move: only the arrival is heard. */
let closing: ReturnType<typeof setTimeout> | undefined;

export function sheetOpened(): void {
  clearTimeout(closing);
  cue("open");
}

/** What cloneNode() leaves behind: what was typed or ticked, and how far things were scrolled. */
function copyState(from: Element, to: Element): void {
  const fields = "input, textarea, select";
  const twins = to.querySelectorAll<HTMLInputElement>(fields);
  from.querySelectorAll<HTMLInputElement>(fields).forEach((field, i) => {
    const twin = twins[i];
    if (!twin || field.type === "file") return;
    // Same name, same group: a copied radio button would untick the real one.
    twin.removeAttribute("name");
    twin.value = field.value;
    twin.checked = field.checked;
  });
  for (const el of to.querySelectorAll("[id]")) el.removeAttribute("id");
}

/**
 * Call it just before the dialog closes. A picture of the sheet slides away while the real one
 * closes at once: the page below can be used immediately, and the sheet's own content is free to
 * change or disappear.
 */
export function slideAway(dialog: HTMLDialogElement): void {
  if (!dialog.open || !dialog.isConnected) return;
  clearTimeout(closing);
  closing = setTimeout(() => cue("close"), 0);
  if (motionMode() === "reduced" || justSwiped() || typeof dialog.animate !== "function") return;
  const box = dialog.getBoundingClientRect();
  if (box.height === 0) return;
  const look = getComputedStyle(dialog);

  const scrim = document.createElement("div");
  scrim.className = "sheet-ghost-scrim";
  const ghost = document.createElement("div");
  ghost.className = "sheet-ghost";
  ghost.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px;border-radius:${look.borderRadius};box-shadow:${look.boxShadow};--keyboard:${look.getPropertyValue("--keyboard")};--panned:${look.getPropertyValue("--panned")}`;
  ghost.append(...[...dialog.childNodes].map((node) => node.cloneNode(true)));
  copyState(dialog, ghost);
  for (const el of [scrim, ghost]) {
    el.inert = true;
    el.setAttribute("aria-hidden", "true");
  }
  document.body.append(scrim, ghost);
  const from = dialog.querySelector(".sheet-body");
  const to = ghost.querySelector(".sheet-body");
  if (from && to) to.scrollTop = from.scrollTop;

  const phone = isPhone();
  const timing: KeyframeAnimationOptions = { duration: phone ? 220 : 150, easing: phone ? "cubic-bezier(0.4, 0, 0.9, 0.6)" : "ease-out", fill: "forwards" };
  const away = phone ? { transform: `translateY(${window.innerHeight - box.top}px)` } : { opacity: 0, transform: "translateY(6px) scale(0.985)" };
  const pulled = Number(dialog.style.getPropertyValue("--pulled")) || 0;
  scrim.animate([{ opacity: 1 - pulled }, { opacity: 0 }], timing);
  ghost.animate([{ opacity: 1, transform: "none" }, away], timing).finished.then(
    () => (scrim.remove(), ghost.remove()),
    () => (scrim.remove(), ghost.remove()),
  );
}

/** Pulled further than this, or flicked, the sheet closes. */
const PULL_PX = 120;
const FLICK = 0.55;

/** On phones the top of the sheet follows the finger. Returns the function that stops it. */
export function dragToClose(dialog: HTMLDialogElement, close: () => void): () => void {
  let pull: { id: number; y: number; dy: number; lastY: number; lastAt: number; speed: number } | null = null;

  const place = (dy: number) => {
    // Upwards it only gives a little, like something attached.
    const y = dy > 0 ? dy : dy / 8;
    dialog.style.transform = `translateY(${y}px)`;
    dialog.style.setProperty("--pulled", String(Math.max(0, Math.min(1, y / dialog.offsetHeight))));
  };
  const reset = () => {
    dialog.style.removeProperty("transform");
    dialog.style.removeProperty("--pulled");
  };
  const down = (event: PointerEvent) => {
    const target = event.target as Element | null;
    if (event.pointerType === "mouse" || pull || !isPhone()) return;
    if (!target?.closest(".sheet-grab, .sheet-head") || target.closest("button, a, input")) return;
    pull = { id: event.pointerId, y: event.clientY, dy: 0, lastY: event.clientY, lastAt: event.timeStamp, speed: 0 };
    dialog.setPointerCapture(event.pointerId);
  };
  const track = (event: PointerEvent) => {
    if (!pull || event.pointerId !== pull.id) return;
    const passed = event.timeStamp - pull.lastAt;
    if (passed > 0) pull.speed = 0.6 * ((event.clientY - pull.lastY) / passed) + 0.4 * pull.speed;
    pull.lastY = event.clientY;
    pull.lastAt = event.timeStamp;
    pull.dy = event.clientY - pull.y;
    place(pull.dy);
  };
  const up = (event: PointerEvent) => {
    if (!pull || event.pointerId !== pull.id) return;
    const { dy, speed } = pull;
    pull = null;
    if (event.type === "pointerup" && (dy > PULL_PX || (dy > 24 && speed > FLICK))) {
      close();
      reset();
      return;
    }
    const at = dialog.style.transform;
    reset();
    if (at && motionMode() !== "reduced") {
      dialog.animate([{ transform: at }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(0.2, 1.2, 0.4, 1)" });
    }
  };
  // With a mouse the wheel over the scrim or the title must not move the page behind.
  const wheel = (event: WheelEvent) => {
    const body = (event.target as Element | null)?.closest<HTMLElement>(".sheet-body");
    if (!body || body.scrollHeight <= body.clientHeight) event.preventDefault();
  };

  dialog.addEventListener("pointerdown", down);
  dialog.addEventListener("pointermove", track);
  dialog.addEventListener("pointerup", up);
  dialog.addEventListener("pointercancel", up);
  dialog.addEventListener("wheel", wheel, { passive: false });
  return () => {
    dialog.removeEventListener("pointerdown", down);
    dialog.removeEventListener("pointermove", track);
    dialog.removeEventListener("pointerup", up);
    dialog.removeEventListener("pointercancel", up);
    dialog.removeEventListener("wheel", wheel);
  };
}
