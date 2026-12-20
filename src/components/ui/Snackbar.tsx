import { useEffect, useState } from "preact/hooks";
import { toastStore } from "./toast";

/**
 * The one snackbar of the page (mounted in Base.astro). Messages come from
 * `toast()` / `window.mots.toast()`; the region is always in the DOM so screen
 * readers announce each new message (`role="status"`). Click the text to dismiss.
 */
export function Snackbar() {
  const [view, setView] = useState(toastStore.view);

  useEffect(() => {
    setView(toastStore.view);
    return toastStore.subscribe(() => setView(toastStore.view));
  }, []);

  const hold = () => toastStore.pause();
  const release = () => toastStore.resume();

  return (
    <div class="snackbar-region" role="status" aria-live="polite" aria-atomic="true">
      {view ? (
        <div
          class="snackbar"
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
