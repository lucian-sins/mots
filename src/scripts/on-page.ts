/**
 * Page scripts run once per document, but the signed-in app changes pages inside one document.
 * `onPage(start)` runs `start` for the page on screen and again for every page that replaces it.
 * `start` looks its elements up each time and does nothing when the page has none of them;
 * listeners on the page's own elements go away with them. A listener on `window` or `document`
 * belongs outside `start`.
 */
export function onPage(start: () => void): void {
  start();
  document.addEventListener("astro:after-swap", start);
}
