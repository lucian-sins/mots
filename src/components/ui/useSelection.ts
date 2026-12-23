import { useCallback, useEffect, useMemo, useReducer, useRef } from "preact/hooks";
import { buzz, cue } from "../../lib/sfx";
import { pushLayer, type Layer } from "./history-layer";
import { allSelected, EMPTY_SELECTION, isSelected, selectionReducer } from "./selection";

export const LONG_PRESS_MS = 450;
export const LONG_PRESS_MOVE_PX = 10;

interface Options {
  /** Ids of the visible items, in display order (drives ranges and Ctrl/⌘+A). */
  ids: readonly string[];
  /** aria-label of the list while selecting. */
  label?: string;
  longPressMs?: number;
}

const TYPING = /^(input|textarea|select)$/i;

/** A long press has done its work: the click that may end it must not also toggle, open or be heard. */
function swallowClick(): void {
  const done = () => {
    window.removeEventListener("click", stop, true);
    window.removeEventListener("pointerdown", done, true);
  };
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    done();
  };
  window.addEventListener("click", stop, true);
  // Android sends no such click: the next finger down begins something new.
  window.addEventListener("pointerdown", done, true);
}

/**
 * Multi-select for a list of rows. Selection state is the pure reducer in
 * `selection.ts`; this hook adds the browser behaviour:
 *  - long-press ≥450 ms on touch/pen (cancelled by a 10 px move or a scroll),
 *  - tap toggles while selecting, Shift+click selects a range,
 *  - Ctrl/⌘+A selects all, Esc leaves, Space/Enter toggle the focused row,
 *  - one history entry while the mode is on (system Back leaves it),
 *  - the aria attributes for a multiselectable listbox.
 *
 * Spread `containerProps` on the list and `rowProps(id)` on each row. Rows need
 * `touch-action: pan-y` (class `sel-row` does it) so vertical scrolling still works.
 */
export function useSelection({ ids, label, longPressMs = LONG_PRESS_MS }: Options) {
  const [state, dispatch] = useReducer(selectionReducer, EMPTY_SELECTION);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const { active } = state;

  // History entry while selecting: Back leaves the mode before leaving the page.
  useEffect(() => {
    if (!active) return;
    const layer: Layer = pushLayer(() => dispatch({ type: "clear" }));
    return () => layer.release();
  }, [active]);

  // Focus: the trigger button unmounts when the mode starts, so keyboard and screen-reader users
  // land on the bar's ✕ ; when it ends they land back on the trigger instead of the page top.
  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current === active) return;
    wasActive.current = active;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (!lost) return;
    const target = active ? ".selection-bar-exit" : "[data-sel-trigger]";
    document.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
  }, [active]);

  // Esc and Ctrl/⌘+A.
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (event.key === "Escape") {
        event.preventDefault();
        dispatch({ type: "clear" });
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
        const target = event.target as HTMLElement | null;
        if (target && (TYPING.test(target.tagName) || target.isContentEditable)) return;
        event.preventDefault();
        dispatch({ type: "all", order: idsRef.current });
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [active]);

  // Items that disappear (deleted, moved) leave the selection.
  const idsKey = ids.join("\u0000");
  useEffect(() => {
    dispatch({ type: "prune", order: idsRef.current });
  }, [idsKey]);

  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const held = useRef(false);
  const lastTouchAt = useRef(0);

  const cancelPress = useCallback(() => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  }, []);
  useEffect(() => cancelPress, [cancelPress]);

  const toggle = useCallback((id: string, range = false) => {
    dispatch(range ? { type: "range", id, order: idsRef.current } : { type: "toggle", id });
  }, []);

  const rowProps = useCallback(
    (id: string) => ({
      class: ["sel-row", active ? "is-selecting" : "", isSelected(state, id) ? "is-selected" : ""]
        .filter(Boolean)
        .join(" "),
      role: active ? ("option" as const) : undefined,
      "aria-selected": active ? isSelected(state, id) : undefined,
      tabIndex: active ? 0 : undefined,
      onPointerDown: (event: PointerEvent) => {
        if (event.pointerType === "mouse" || event.button !== 0) return;
        lastTouchAt.current = Date.now();
        held.current = false;
        if (active) return;
        cancelPress();
        press.current = {
          x: event.clientX,
          y: event.clientY,
          timer: setTimeout(() => {
            press.current = null;
            held.current = true;
            swallowClick();
            cue("select");
            buzz("light");
            dispatch({ type: "enter", id });
          }, longPressMs),
        };
      },
      onPointerMove: (event: PointerEvent) => {
        const start = press.current;
        if (!start) return;
        if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > LONG_PRESS_MOVE_PX) cancelPress();
      },
      onPointerUp: cancelPress,
      onPointerCancel: cancelPress,
      onPointerLeave: cancelPress,
      onContextMenu: (event: Event) => {
        // Android shows a context menu on a long-press: not while we are handling it.
        if (held.current || Date.now() - lastTouchAt.current < 1500) event.preventDefault();
      },
      onClick: (event: MouseEvent) => {
        if (!active) return;
        event.preventDefault();
        toggle(id, event.shiftKey);
      },
      onKeyDown: (event: KeyboardEvent) => {
        if (!active || event.target !== event.currentTarget) return;
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          // (A press of the finger is heard through scripts/press.ts.)
          cue("select");
          toggle(id, event.shiftKey);
        }
      },
      "data-selected": isSelected(state, id) ? "true" : undefined,
    }),
    [active, state, longPressMs, cancelPress, toggle],
  );

  const containerProps = useMemo(
    () => ({
      class: active ? "sel-list is-selecting" : "sel-list",
      role: active ? ("listbox" as const) : undefined,
      "aria-multiselectable": active ? true : undefined,
      "aria-label": active ? label : undefined,
    }),
    [active, label],
  );

  return {
    state,
    active,
    count: state.selected.length,
    selected: state.selected,
    isSelected: (id: string) => isSelected(state, id),
    allSelected: allSelected(state, ids),
    /** Enter selection mode, optionally selecting `id` (the `Seleccionar` button enters empty). */
    enter: (id?: string) => dispatch({ type: "enter", id }),
    toggle,
    selectAll: () => dispatch({ type: "all", order: ids }),
    /** Leave the mode and forget the selection (after an action, or ✕). */
    clear: () => dispatch({ type: "clear" }),
    containerProps,
    rowProps,
  };
}

export type SelectionApi = ReturnType<typeof useSelection>;
