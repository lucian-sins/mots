/**
 * Segmented tabs (group page): `[data-tabs]` buttons with `data-tab`, panels with
 * `data-panel`. The active tab lives in the URL hash (refresh and shared links
 * work); switching uses replaceState, so system Back leaves the screen instead
 * of stepping through tabs, and the `‹ Parent` back link can use history.back().
 */
import { onPage } from "./on-page";

/** Shows the tab named in the address, on the page on screen. */
let follow: (() => void) | null = null;
window.addEventListener("hashchange", () => follow?.());

onPage(() => {
  follow = null;
  const root = document.querySelector<HTMLElement>("[data-tabs]");
  if (!root) return;
  const tabs = Array.from(root.querySelectorAll<HTMLElement>("[data-tab]"));
  const panels = Array.from(document.querySelectorAll<HTMLElement>("[data-panel]"));
  const names = tabs.map((tab) => tab.dataset.tab ?? "");

  const activate = (name: string, focus = false) => {
    const active = names.includes(name) ? name : names[0];
    for (const tab of tabs) {
      const on = tab.dataset.tab === active;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    }
    for (const panel of panels) panel.hidden = panel.dataset.panel !== active;
  };

  const fromHash = () => window.location.hash.replace(/^#/, "");
  follow = () => activate(fromHash());
  follow();

  root.addEventListener("click", (event) => {
    const tab = (event.target as HTMLElement).closest<HTMLElement>("[data-tab]");
    if (!tab) return;
    const name = tab.dataset.tab ?? "";
    activate(name);
    window.history.replaceState(window.history.state, "", `#${name}`);
  });

  root.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const current = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
    const next = (current + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    event.preventDefault();
    const name = names[next];
    activate(name, true);
    window.history.replaceState(window.history.state, "", `#${name}`);
  });
});
