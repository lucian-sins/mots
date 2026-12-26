import { cameFrom } from "../lib/go";
import { shouldUseHistoryBack } from "../lib/nav";

/**
 * Shell behaviour (loaded by AppShell):
 *  - `‹ Parent` is a real link; when the previous history entry is that parent we
 *    call history.back() instead (scroll and state come back, the stack doesn't grow);
 *  - re-tapping the active tab scrolls to the top instead of reloading;
 *  - an open menu closes on an outside click and on Esc.
 */

const OPEN_MENUS = "details:is(.user-menu, .member-menu)[open]";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement | null;
  if (!target || event.defaultPrevented) return;
  const plain = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

  const back = target.closest<HTMLAnchorElement>("a[data-back-link]");
  if (back && plain) {
    const useBack = shouldUseHistoryBack({
      referrer: cameFrom(),
      origin: window.location.origin,
      parentHref: back.getAttribute("href") ?? "",
      historyLength: window.history.length,
    });
    if (useBack) {
      event.preventDefault();
      window.history.back();
    }
    return;
  }

  const tab = target.closest<HTMLAnchorElement>("a[data-tab-link][aria-current='page']");
  if (tab && plain) {
    const here = new URL(tab.href, window.location.href);
    if (here.pathname === window.location.pathname && here.search === window.location.search) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    }
    return;
  }

  for (const menu of document.querySelectorAll<HTMLDetailsElement>(OPEN_MENUS)) {
    if (!menu.contains(target)) menu.open = false;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>(OPEN_MENUS)) {
    menu.open = false;
    menu.querySelector<HTMLElement>("summary")?.focus();
  }
});
