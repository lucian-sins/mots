import { offerStorageKey } from "../lib/ui-language";
import { onPage } from "./on-page";

/** Hide the interface-language offer after a dismissal stored for this browser. */
function syncOffers() {
  document.querySelectorAll<HTMLElement>("[data-ui-lang-offer]").forEach((offer) => {
    const lang = offer.dataset.uiLangOffer;
    if (lang !== "es" && lang !== "en") return;
    try {
      if (localStorage.getItem(offerStorageKey(lang)) !== null) offer.hidden = true;
    } catch {
      // Storage can be unavailable (private mode); keep the offer visible.
    }
  });
}

onPage(syncOffers);

document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-ui-lang-offer-dismiss]");
  if (!button) return;
  const offer = button.closest<HTMLElement>("[data-ui-lang-offer]");
  if (!offer) return;
  const lang = offer.dataset.uiLangOffer;
  if (lang === "es" || lang === "en") {
    try {
      localStorage.setItem(offerStorageKey(lang), "1");
    } catch {
      // Still hide it for this page view.
    }
  }
  offer.hidden = true;
});
