/**
 * Pure reducer behind multi-select lists (deck cards, decks, members…).
 * No DOM here: `useSelection.ts` wires it to pointers, keys and history.
 *
 * Rules (proposal §f): entering with an id selects it; toggling off the last
 * selected item leaves selection mode; "enter" with no id (the `Seleccionar`
 * button) stays active with nothing selected.
 */

export interface SelectionState {
  /** Selection mode is on. */
  active: boolean;
  /** Selected ids in the order they were picked. */
  selected: readonly string[];
  /** Last item toggled: the start of a shift-range. */
  anchor: string | null;
}

export const EMPTY_SELECTION: SelectionState = { active: false, selected: [], anchor: null };

export type SelectionAction =
  | { type: "enter"; id?: string }
  | { type: "toggle"; id: string }
  /** Shift+click: select everything between the anchor and `id` (in `order`). */
  | { type: "range"; id: string; order: readonly string[] }
  | { type: "all"; order: readonly string[] }
  /** Leave selection mode and forget the selection (✕, Esc, Back, after an action). */
  | { type: "clear" }
  /** Drop ids that no longer exist (e.g. after a delete); leaves the mode if none remain. */
  | { type: "prune"; order: readonly string[] };

export function isSelected(state: SelectionState, id: string): boolean {
  return state.selected.includes(id);
}

function withSelected(selected: string[], anchor: string | null): SelectionState {
  return { active: true, selected, anchor };
}

export function selectionReducer(state: SelectionState, action: SelectionAction): SelectionState {
  switch (action.type) {
    case "enter": {
      if (action.id === undefined) return state.active ? state : { ...state, active: true };
      return state.active && isSelected(state, action.id)
        ? state
        : withSelected([...state.selected.filter((x) => x !== action.id), action.id], action.id);
    }
    case "toggle": {
      if (isSelected(state, action.id)) {
        const selected = state.selected.filter((x) => x !== action.id);
        // Deselecting the last item exits selection mode.
        if (selected.length === 0) return EMPTY_SELECTION;
        return withSelected(selected, action.id);
      }
      return withSelected([...state.selected, action.id], action.id);
    }
    case "range": {
      const from = state.anchor === null ? -1 : action.order.indexOf(state.anchor);
      const to = action.order.indexOf(action.id);
      if (from === -1 || to === -1) return selectionReducer(state, { type: "toggle", id: action.id });
      const [lo, hi] = from < to ? [from, to] : [to, from];
      const picked = action.order.slice(lo, hi + 1);
      const selected = [...state.selected, ...picked.filter((id) => !state.selected.includes(id))];
      // The anchor stays put so a second shift+click re-extends from the same item.
      return withSelected(selected, state.anchor);
    }
    case "all": {
      if (action.order.length === 0) return state;
      return withSelected([...action.order], state.anchor ?? action.order[0] ?? null);
    }
    case "clear":
      return EMPTY_SELECTION;
    case "prune": {
      if (!state.active) return state;
      const keep = new Set(action.order);
      const selected = state.selected.filter((id) => keep.has(id));
      if (selected.length === state.selected.length) return state;
      if (selected.length === 0) return EMPTY_SELECTION;
      return { active: true, selected, anchor: state.anchor && keep.has(state.anchor) ? state.anchor : null };
    }
  }
}

/** Every id in `order` is selected (drives the "Todas" button state). */
export function allSelected(state: SelectionState, order: readonly string[]): boolean {
  return order.length > 0 && order.every((id) => isSelected(state, id));
}
