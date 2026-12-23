import { useEffect, useRef, useState } from "preact/hooks";
import { motionMode } from "../../lib/motion";

/** A number that runs to `value`, from the moment `at` when there is one; it jumps there when motion is reduced. */
export function useCountUp(value: number, { ms = 500, at }: { ms?: number; at?: number } = {}): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (value === start || motionMode() === "reduced") {
      from.current = value;
      setShown(value);
      return;
    }
    const t0 = Math.max(at ?? 0, performance.now());
    let frame = 0;
    const step = (now: number) => {
      const k = Math.max(0, Math.min(1, (now - t0) / ms));
      const v = Math.round(start + (value - start) * (1 - (1 - k) ** 3));
      from.current = v;
      setShown(v);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return shown;
}

/** Desktop only: a button leans toward the mouse. Sets --rx / --ry that the CSS hover rule reads. */
export const tilt = {
  onPointerMove(event: PointerEvent) {
    if (event.pointerType !== "mouse" || motionMode() === "reduced") return;
    const el = event.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--ry", `${(((event.clientX - r.left) / r.width) * 2 - 1) * 4}deg`);
    el.style.setProperty("--rx", `${(((event.clientY - r.top) / r.height) * 2 - 1) * -4}deg`);
  },
  onPointerLeave(event: PointerEvent) {
    const el = event.currentTarget as HTMLElement;
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  },
};
