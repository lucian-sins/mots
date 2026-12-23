import { useEffect, useState } from "preact/hooks";
import { cue } from "../../lib/sfx";
import { toastStore } from "./toast";

/** How long the message takes to leave (global.css `snackbar-out`). */
const LEAVE_MS = 170;

/**
 * The one snackbar of the page (mounted in Base.astro). Messages come from
 * `toast()` / `window.mots.toast()`; the region is always in the DOM so screen
 * readers announce each new message (`role="status"`). Click the text to dismiss.
 */
export function Snackbar() {
  const [view, setView] = useState(toastStore.view);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const follow = () => {
      clearTimeout(timer);
      const next = toastStore.view;
      setLeaving(!next);
      if (next) {
        setView(next);
        cue("toast");
      } else timer = setTimeout(() => setView(null), LEAVE_MS);
    };
    if (toastStore.view) setView(toastStore.view);
    const stop = toastStore.subscribe(follow);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);

  const hold = () => toastStore.pause();
  const release = () => toastStore.resume();

  return (
    <div class="snackbar-region" role="status" aria-live="polite" aria-atomic="true">
      {view ? (
        <div
          class={leaving ? "snackbar is-leaving" : "snackbar"}
          key={view.id}
          onPointerEnter={hold}
          onPointerLeave={release}
          onFocusIn={hold}
          onFocusOut={release}
        >
          <p class="snackbar-text" onClick={() => toastStore.dismiss(view.id)}>
            {view.message}
          </p>
          {view.actionLabel ? (
            <button type="button" class="snackbar-action" onClick={() => toastStore.runAction()}>
              {view.actionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
