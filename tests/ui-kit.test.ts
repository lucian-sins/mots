import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { splitActions } from "../src/components/ui/actions";
import { LayerStack, type HistoryLike } from "../src/components/ui/history-layer";
import { ToastStore } from "../src/components/ui/toast";

describe("splitActions (action bar layout)", () => {
  const a = (id: string, destructive = false) => ({ id, destructive });

  it("keeps up to 4 actions and puts the destructive one last", () => {
    const { bar, overflow } = splitActions([a("del", true), a("move"), a("copy"), a("export")]);
    expect(bar.map((x) => x.id)).toEqual(["move", "copy", "export", "del"]);
    expect(overflow).toEqual([]);
  });

  it("spills extra actions and `more` into the overflow sheet, never the destructive one", () => {
    const { bar, overflow } = splitActions(
      [a("one"), a("two"), a("three"), a("four"), a("del", true)],
      [a("reset")],
    );
    expect(bar.map((x) => x.id)).toEqual(["one", "two", "three", "del"]);
    expect(overflow.map((x) => x.id)).toEqual(["four", "reset"]);
  });
});

/** A browser-like history: back() is asynchronous and fires popstate. */
class FakeHistory implements HistoryLike {
  entries: unknown[] = [null];
  index = 0;
  onPop: () => void = () => undefined;
  get state() {
    return this.entries[this.index];
  }
  pushState(state: unknown) {
    this.entries = [...this.entries.slice(0, this.index + 1), state];
    this.index += 1;
  }
  back() {
    queueMicrotask(() => {
      this.index = Math.max(0, this.index - 1);
      this.onPop();
    });
  }
  /** The user presses Back. */
  userBack() {
    this.index = Math.max(0, this.index - 1);
    this.onPop();
  }
}

function setup() {
  const history = new FakeHistory();
  const stack = new LayerStack(history);
  history.onPop = () => stack.handlePopState();
  return { history, stack };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("history layers", () => {
  it("pushes one entry and closes the layer on system Back", () => {
    const { history, stack } = setup();
    const onPop = vi.fn();
    stack.push(onPop);
    expect(history.index).toBe(1);
    history.userBack();
    expect(onPop).toHaveBeenCalledTimes(1);
    expect(stack.size).toBe(0);
    expect(history.index).toBe(0);
  });

  it("pops its own entry when released from code, without calling onPop", async () => {
    const { history, stack } = setup();
    const onPop = vi.fn();
    const layer = stack.push(onPop);
    layer.release();
    layer.release();
    await tick();
    expect(onPop).not.toHaveBeenCalled();
    expect(history.index).toBe(0);
    expect(stack.size).toBe(0);
  });

  it("waits for an in-flight back() before pushing the next layer", async () => {
    const { history, stack } = setup();
    const first = stack.push(() => undefined);
    first.release();
    const onPop = vi.fn();
    stack.push(onPop); // opened in the same tick as the first closed
    // Deferred: an entry pushed now would be popped by the pending back().
    expect(history.entries).toHaveLength(2);
    expect(stack.size).toBe(0);
    await tick();
    expect(stack.size).toBe(1);
    expect(history.index).toBe(1);
    history.userBack();
    expect(onPop).toHaveBeenCalledTimes(1);
  });

  it("closes stacked layers top-first when Back lands below them", () => {
    const { history, stack } = setup();
    const order: string[] = [];
    stack.push(() => order.push("lower"));
    stack.push(() => order.push("upper"));
    history.userBack();
    expect(order).toEqual(["upper"]);
    history.userBack();
    expect(order).toEqual(["upper", "lower"]);
  });

  it("does not touch the history when released after something else was pushed above it", async () => {
    const { history, stack } = setup();
    const lower = stack.push(() => undefined);
    stack.push(() => undefined);
    lower.release();
    await tick();
    expect(history.index).toBe(2);
  });
});

describe("toast store", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows one message at a time and expires after 8 s by default", () => {
    const store = new ToastStore();
    const onClose = vi.fn();
    store.show("hello", { onClose });
    expect(store.view?.message).toBe("hello");
    vi.advanceTimersByTime(7999);
    expect(store.view).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.view).toBeNull();
    expect(onClose).toHaveBeenCalledWith("timeout");
  });

  it("replaces the current toast and tells it so (a pending undo can commit)", () => {
    const store = new ToastStore();
    const first = vi.fn();
    store.show("one", { onClose: first });
    store.show("two");
    expect(first).toHaveBeenCalledWith("replaced");
    expect(store.view?.message).toBe("two");
  });

  it("runs the action once and closes with reason 'action'", () => {
    const store = new ToastStore();
    const onAction = vi.fn();
    const onClose = vi.fn();
    store.show("3 tarjetas eliminadas", { actionLabel: "Deshacer", onAction, onClose });
    expect(store.view?.actionLabel).toBe("Deshacer");
    store.runAction();
    store.runAction();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith("action");
    expect(store.view).toBeNull();
  });

  it("pauses while hovered and keeps the time it had left", () => {
    const store = new ToastStore();
    store.show("hi", { timeoutMs: 1000 });
    vi.advanceTimersByTime(600);
    store.pause();
    vi.advanceTimersByTime(5000);
    expect(store.view).not.toBeNull();
    store.resume();
    vi.advanceTimersByTime(399);
    expect(store.view).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(store.view).toBeNull();
  });

  it("notifies subscribers and dismisses by id", () => {
    const store = new ToastStore();
    const listener = vi.fn();
    const off = store.subscribe(listener);
    const id = store.show("x", { timeoutMs: 0 });
    store.dismiss(id + 1);
    expect(store.view).not.toBeNull();
    store.dismiss(id);
    expect(store.view).toBeNull();
    expect(listener).toHaveBeenCalledTimes(2);
    off();
    store.show("y");
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
