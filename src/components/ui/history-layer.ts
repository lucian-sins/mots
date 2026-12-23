/**
 * History layers: sheets, menus and selection mode push one history entry when
 * they open, so the system Back gesture (Android, iOS edge-swipe) closes the
 * layer first and the page second. Closing a layer from the UI (✕, Esc, scrim)
 * pops its entry again, so the history never grows.
 *
 * Each entry carries `state.motsDepth`; on `popstate` every layer deeper than
 * the entry we landed on is closed. The class takes a `HistoryLike` so the
 * logic is testable without a browser.
 */

export interface HistoryLike {
  state: unknown;
  pushState(state: unknown, unused: string): void;
  back(): void;
  go(delta: number): void;
}

export interface Layer {
  /** Close the layer from code (pops its history entry if it is still on top). Idempotent. */
  release(): void;
}

type LayerPhase = "pending" | "live" | "released";

interface LayerRecord {
  depth: number;
  phase: LayerPhase;
  onPop: () => void;
}

export class LayerStack {
  private layers: LayerRecord[] = [];
  /** `history.back()` calls we made and have not yet seen the popstate for. */
  private pendingBacks = 0;
  /** Pushes requested while a back() was in flight: pushing early would be popped by it. */
  private deferred: (() => void)[] = [];
  /** Page changes waiting for the same reason. */
  private waiting: (() => void)[] = [];

  constructor(private readonly history: HistoryLike) {}

  private currentDepth(): number {
    const state = this.history.state as { motsDepth?: unknown } | null;
    return typeof state?.motsDepth === "number" ? state.motsDepth : 0;
  }

  /** Open a layer. `onPop` runs when the user navigates Back past it. */
  push(onPop: () => void): Layer {
    const record: LayerRecord = { depth: 0, phase: "pending", onPop };
    const start = () => {
      if (record.phase !== "pending") return;
      record.depth = this.currentDepth() + 1;
      const previous = this.history.state && typeof this.history.state === "object" ? this.history.state : {};
      this.history.pushState({ ...previous, motsDepth: record.depth }, "");
      record.phase = "live";
      this.layers.push(record);
    };
    if (this.pendingBacks > 0) this.deferred.push(start);
    else start();

    return {
      release: () => {
        if (record.phase === "released") return;
        const wasLive = record.phase === "live";
        record.phase = "released";
        if (!wasLive) return;
        this.layers = this.layers.filter((layer) => layer !== record);
        // Only pop the entry if nothing was pushed above it.
        if (record.depth === this.currentDepth()) {
          this.pendingBacks += 1;
          this.history.back();
        }
      },
    };
  }

  /** Call from the window's `popstate` listener. */
  handlePopState(): void {
    if (this.pendingBacks > 0) {
      this.pendingBacks -= 1;
      if (this.pendingBacks === 0) {
        const queued = this.deferred.splice(0);
        for (const start of queued) start();
        for (const then of this.waiting.splice(0)) then();
      }
      return;
    }
    const depth = this.currentDepth();
    const popped = this.layers.filter((layer) => layer.depth > depth).sort((a, b) => b.depth - a.depth);
    if (popped.length === 0) return;
    this.layers = this.layers.filter((layer) => layer.depth <= depth);
    for (const layer of popped) {
      layer.phase = "released";
      layer.onPop();
    }
  }

  get size(): number {
    return this.layers.length;
  }

  /** The current history entry belongs to a layer (open, or left behind), not to the page itself. */
  get onLayer(): boolean {
    return this.currentDepth() > 0;
  }

  /** Close every layer and go back to the page's own entry. */
  closeAll(): void {
    const depth = this.currentDepth();
    const open = [...this.layers].sort((a, b) => b.depth - a.depth);
    this.layers = [];
    for (const layer of open) {
      layer.phase = "released";
      layer.onPop();
    }
    if (depth > 0) {
      this.pendingBacks += 1;
      this.history.go(-depth);
    }
  }

  /** Runs `then` when no closing layer is still on its way through the history (now, if none is). */
  whenSettled(then: () => void): void {
    if (this.pendingBacks === 0) then();
    else this.waiting.push(then);
  }

  /** The page under the layers was replaced: forget them without touching the history. */
  reset(): void {
    for (const layer of this.layers) layer.phase = "released";
    this.layers = [];
    this.deferred = [];
  }
}

let shared: LayerStack | null = null;
let swipedAt = Number.NEGATIVE_INFINITY;

/** The browser has just drawn a Back step itself (a swipe from the edge): nothing is left to animate. */
export const justSwiped = (): boolean => performance.now() - swipedAt < 200;

/** The page-wide stack (browser only). */
export function layerStack(): LayerStack {
  if (!shared) {
    shared = new LayerStack(window.history);
    window.addEventListener("popstate", (event) => {
      if (event.hasUAVisualTransition) swipedAt = performance.now();
      shared?.handlePopState();
    });
  }
  return shared;
}

/** Open a history layer on the real window history. */
export function pushLayer(onPop: () => void): Layer {
  return layerStack().push(onPop);
}
