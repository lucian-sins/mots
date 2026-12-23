/**
 * Snackbar store: one message at a time, framework-free so Astro scripts
 * (`window.mots.toast`) and Preact islands share the same state. The view is
 * `Snackbar.tsx`, mounted once in Base.astro.
 */

export type ToastCloseReason = "timeout" | "action" | "dismiss" | "replaced";

export interface ToastOptions {
  /** Label of the single action button (e.g. "Deshacer"). */
  actionLabel?: string;
  onAction?: () => void;
  /** Visible time in ms; by default the undo window with a button, the time to read it without. 0 keeps it until dismissed. */
  timeoutMs?: number;
  /** Always called once, whichever way the toast ends. Lets "undo" flows commit on `timeout`/`replaced`. */
  onClose?: (reason: ToastCloseReason) => void;
}

export interface ToastView {
  id: number;
  message: string;
  actionLabel?: string;
}

/** With something to press: the undo window. */
export const DEFAULT_TOAST_MS = 8000;

/** A message that only tells something: long enough to read it calmly, then out of the way. */
export function readingMs(message: string): number {
  return Math.min(DEFAULT_TOAST_MS, Math.max(4000, 1500 + message.length * 75));
}

export class ToastStore {
  private current: (ToastView & { options: ToastOptions }) | null = null;
  private listeners = new Set<() => void>();
  private nextId = 1;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private remaining = 0;
  private startedAt = 0;

  /** Show a message, replacing the current one. Returns its id. */
  show(message: string, options: ToastOptions = {}): number {
    this.finish("replaced", false);
    const id = this.nextId++;
    this.current = { id, message, actionLabel: options.actionLabel, options };
    this.remaining = options.timeoutMs ?? (options.actionLabel ? DEFAULT_TOAST_MS : readingMs(message));
    this.arm();
    this.emit();
    return id;
  }

  /** Close the current toast (or only the one with `id`). */
  dismiss(id?: number): void {
    if (this.current && (id === undefined || this.current.id === id)) this.finish("dismiss");
  }

  /** The user pressed the action button. */
  runAction(): void {
    const current = this.current;
    if (!current) return;
    current.options.onAction?.();
    this.finish("action");
  }

  /** Hover/focus keeps the toast on screen (WCAG 2.2.1: timing is adjustable). */
  pause(): void {
    if (!this.current || this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.remaining = Math.max(0, this.remaining - (Date.now() - this.startedAt));
  }

  resume(): void {
    if (this.current && this.timer === undefined) this.arm();
  }

  get view(): ToastView | null {
    return this.current ? { id: this.current.id, message: this.current.message, actionLabel: this.current.actionLabel } : null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private arm(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.current || this.remaining <= 0) return;
    this.startedAt = Date.now();
    this.timer = setTimeout(() => this.finish("timeout"), this.remaining);
  }

  private finish(reason: ToastCloseReason, notify = true): void {
    const current = this.current;
    if (!current) return;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.current = null;
    if (notify) this.emit();
    current.options.onClose?.(reason);
  }

  private emit(): void {
    for (const listener of [...this.listeners]) listener();
  }
}

export const toastStore = new ToastStore();

/** Show a snackbar. Also exposed as `window.mots.toast`. */
export function toast(message: string, options?: ToastOptions): number {
  return toastStore.show(message, options);
}

export interface MotsGlobal {
  toast: typeof toast;
}

declare global {
  interface Window {
    mots?: MotsGlobal;
  }
}

/** Publish `window.mots.toast` for plain Astro scripts. */
export function installMotsGlobal(target: Window = window): void {
  target.mots = { ...target.mots, toast };
}
