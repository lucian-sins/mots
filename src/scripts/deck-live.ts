/**
 * Keeps the deck header (card count, due/new chips, "Estudiar (N)") in step
 * with the card list: after cards are deleted or moved, CardList fires
 * `mots:cards-changed` and the marked elements are swapped for the ones in a
 * fresh copy of this page. No reload, scroll position untouched.
 */
const LIVE = "[data-deck-live]";

async function refresh() {
  try {
    const response = await fetch(location.pathname, { headers: { Accept: "text/html" }, credentials: "same-origin" });
    if (!response.ok) return;
    const doc = new DOMParser().parseFromString(await response.text(), "text/html");
    for (const current of document.querySelectorAll<HTMLElement>(LIVE)) {
      const fresh = doc.querySelector<HTMLElement>(`[data-deck-live="${current.dataset.deckLive}"]`);
      if (fresh) current.replaceWith(document.importNode(fresh, true));
    }
  } catch {
    // The header catches up on the next load.
  }
}

window.addEventListener("mots:cards-changed", () => void refresh());
