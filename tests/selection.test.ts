import { describe, expect, it } from "vitest";
import {
  EMPTY_SELECTION,
  allSelected,
  isSelected,
  selectionReducer as reduce,
  type SelectionState,
} from "../src/components/ui/selection";

const order = ["a", "b", "c", "d", "e"];

function run(...actions: Parameters<typeof reduce>[1][]): SelectionState {
  return actions.reduce(reduce, EMPTY_SELECTION);
}

describe("selection reducer", () => {
  it("starts idle", () => {
    expect(EMPTY_SELECTION).toEqual({ active: false, selected: [], anchor: null });
  });

  it("enters with an item (long-press) or empty (the Seleccionar button)", () => {
    expect(run({ type: "enter", id: "b" })).toEqual({ active: true, selected: ["b"], anchor: "b" });
    expect(run({ type: "enter" })).toEqual({ active: true, selected: [], anchor: null });
  });

  it("toggles items and picks up where it left off", () => {
    const state = run({ type: "enter", id: "a" }, { type: "toggle", id: "c" });
    expect(state.selected).toEqual(["a", "c"]);
    expect(state.anchor).toBe("c");
    expect(reduce(state, { type: "toggle", id: "a" }).selected).toEqual(["c"]);
  });

  it("toggle from idle enters selection mode (desktop checkbox)", () => {
    expect(run({ type: "toggle", id: "d" })).toEqual({ active: true, selected: ["d"], anchor: "d" });
  });

  it("exits when the last item is deselected", () => {
    const state = run({ type: "enter", id: "a" }, { type: "toggle", id: "a" });
    expect(state).toEqual(EMPTY_SELECTION);
    // …but an empty selection entered with the button stays open until something is picked.
    expect(run({ type: "enter" }).active).toBe(true);
  });

  it("selects a range from the anchor in either direction, keeping earlier picks", () => {
    const down = run({ type: "enter", id: "b" }, { type: "range", id: "d", order });
    expect(down.selected).toEqual(["b", "c", "d"]);
    expect(down.anchor).toBe("b");

    const up = run({ type: "enter", id: "d" }, { type: "range", id: "b", order });
    expect(new Set(up.selected)).toEqual(new Set(["b", "c", "d"]));

    const extra = run(
      { type: "enter", id: "a" },
      { type: "toggle", id: "e" },
      { type: "range", id: "c", order },
    );
    // anchor is the last toggled item (e): range e..c adds c and d
    expect(new Set(extra.selected)).toEqual(new Set(["a", "c", "d", "e"]));
  });

  it("falls back to a plain toggle when there is no usable anchor", () => {
    expect(run({ type: "range", id: "c", order }).selected).toEqual(["c"]);
    const state = run({ type: "enter", id: "zzz" }, { type: "range", id: "c", order });
    expect(state.selected).toEqual(["zzz", "c"]);
  });

  it("selects all in display order (Ctrl/⌘+A) and reports it", () => {
    const state = run({ type: "enter", id: "c" }, { type: "all", order });
    expect(state.selected).toEqual(order);
    expect(allSelected(state, order)).toBe(true);
    expect(allSelected(state, [...order, "f"])).toBe(false);
    expect(allSelected(EMPTY_SELECTION, [])).toBe(false);
    expect(run({ type: "all", order: [] })).toEqual(EMPTY_SELECTION);
  });

  it("clears and leaves the mode (✕, Esc, Back, after an action)", () => {
    expect(run({ type: "enter", id: "a" }, { type: "all", order }, { type: "clear" })).toEqual(EMPTY_SELECTION);
    expect(run({ type: "enter" }, { type: "clear" })).toEqual(EMPTY_SELECTION);
  });

  it("drops items that disappeared, and leaves the mode when none remain", () => {
    const state = run({ type: "enter", id: "a" }, { type: "toggle", id: "b" }, { type: "toggle", id: "c" });
    const pruned = reduce(state, { type: "prune", order: ["a", "c", "d"] });
    expect(pruned.selected).toEqual(["a", "c"]);
    expect(pruned.anchor).toBe("c");
    expect(reduce(pruned, { type: "prune", order: ["a", "c", "d"] })).toBe(pruned);
    expect(reduce(pruned, { type: "prune", order: ["x"] })).toEqual(EMPTY_SELECTION);
    // Idle state is untouched.
    expect(reduce(EMPTY_SELECTION, { type: "prune", order: [] })).toBe(EMPTY_SELECTION);
  });

  it("isSelected reads the state", () => {
    const state = run({ type: "enter", id: "a" });
    expect(isSelected(state, "a")).toBe(true);
    expect(isSelected(state, "b")).toBe(false);
  });
});
