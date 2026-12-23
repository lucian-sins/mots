/**
 * The signed-in app is ONE document: moving between its pages fetches the next page and puts it in
 * the place of the current one (Astro's router does the swap). That is what makes it feel like an
 * app, and it is what keeps the sound on: a browser allows sound per document, after a tap, so a
 * full page load would start every study session mute.
 *
 * Loaded by Base.astro for signed-in pages only. What it adds around the router:
 *  - pages are fetched when a link is pressed (not when it is released), kept for a moment, and the
 *    other tabs are fetched while nothing happens (lib/page-store.ts);
 *  - sheets keep their Back step: closing one never reloads the page under it;
 *  - which movement is drawn (lib/page-moves.ts), as `html[data-move]` for global.css;
 *  - anything it is not sure about (another version of the app, another account, a page that is not
 *    of the app, no connection) becomes a normal page load.
 */
import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from "astro:transitions/client";
import { layerStack } from "../components/ui/history-layer";
import { toastStore } from "../components/ui/toast";
import { cameFrom, setMover, type GoOptions } from "../lib/go";
import { applyMotionAttr } from "../lib/motion";
import { isAppPage, isSession, pageMove, type PageMove } from "../lib/page-moves";
import { PageStore, type Page } from "../lib/page-store";

/** Names the account of every signed-in answer (lib/user-key.ts, which is server code). */
const USER_KEY_HEADER = "X-Mots-Uid";

const root = document.documentElement;
const layers = layerStack();
const realFetch = window.fetch.bind(window);

// -- fetching pages ------------------------------------------------------------------------------

/** One page, or null when it has to be a normal page load. */
async function read(href: string): Promise<Page | null> {
  // The header tells the service worker that this is a page (it keeps those for offline use).
  const response = await realFetch(href, { headers: { Accept: "text/html", "X-Mots-Nav": "1" }, credentials: "same-origin" });
  if (!(response.headers.get("content-type") ?? "").startsWith("text/html")) return null;
  // Somebody else signed in from another tab: this document must not show their pages.
  const owner = response.headers.get(USER_KEY_HEADER);
  if (owner && owner !== document.body.dataset.uid) return null;
  return { url: response.url || href, html: await response.text(), ok: response.ok };
}

const pages = new PageStore(read);

// Every request that is not a plain read may change what the pages say: forget the kept ones, before
// it leaves and again when it is answered.
window.fetch = (input, init) => {
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  if (method === "GET" || method === "HEAD") return realFetch(input, init);
  pages.forget();
  const answer = realFetch(input, init);
  const done = () => pages.forget();
  answer.then(done, done);
  return answer;
};

const keyOf = (url: URL) => url.origin + url.pathname + url.search;

/** The link of an event when it leads to another page of the app and nothing asks for a normal load. */
function appLink(event: MouseEvent): HTMLAnchorElement | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = (event.target as Element | null)?.closest?.("a[href]");
  if (!(link instanceof HTMLAnchorElement)) return null;
  if ((link.target && link.target !== "_self") || link.hasAttribute("download") || link.dataset.astroReload !== undefined) return null;
  const url = new URL(link.href);
  return url.origin === location.origin && isAppPage(url.pathname) ? link : null;
}

const isHere = (url: URL) => url.pathname === location.pathname && url.search === location.search;

// A finger that rests for a moment is a tap, one that moves is scrolling: only the first fetches.
const TAP_MS = 40;
let pressed: ReturnType<typeof setTimeout> | undefined;
const letGo = () => clearTimeout(pressed);
document.addEventListener(
  "pointerdown",
  (event) => {
    letGo();
    const link = appLink(event);
    if (!link) return;
    const url = new URL(link.href);
    // (A "study" link opens the sheet of games on this page.)
    if (isHere(url) || link.dataset.studyOpen !== undefined) return;
    if (event.pointerType === "mouse") pages.warm(keyOf(url));
    else pressed = setTimeout(() => pages.warm(keyOf(url)), TAP_MS);
  },
  { passive: true },
);
document.addEventListener("pointercancel", letGo, { passive: true });

/** While nothing happens on a tab, fetch the other tabs. Not on a slow or metered connection. */
function warmTabs(): void {
  const net = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (net?.saveData || /(^|-)2g$/.test(net?.effectiveType ?? "")) return;
  const page = location.pathname;
  const idle: (run: () => void) => void =
    typeof window.requestIdleCallback === "function" ? (run) => window.requestIdleCallback(run, { timeout: 3000 }) : (run) => setTimeout(run, 600);
  idle(() => {
    if (location.pathname !== page || document.visibilityState !== "visible") return;
    for (const link of document.querySelectorAll<HTMLAnchorElement>(".tab-bar a[data-tab-link], .app-nav a[data-tab-link]")) {
      const url = new URL(link.href);
      if (!isHere(url) && link.checkVisibility?.() !== false) pages.warm(keyOf(url));
    }
  });
}

// -- Back and Forward ----------------------------------------------------------------------------

const here = () => location.pathname + location.search;
/** The history entry on screen, to tell a sheet's step from a page's. */
let entry = { page: "", index: -1 };
const noteEntry = () => {
  entry = { page: here(), index: (history.state as { index?: number } | null)?.index ?? -1 };
};

window.addEventListener("popstate", (event) => {
  const state = history.state as { index?: number } | null;
  if (!state || state.index !== entry.index || here() !== entry.page) return;
  // Still the same page: a sheet closed (its own listener, added before this one, has seen to it) or
  // its leftover step was reached. Nothing for the router.
  event.stopImmediatePropagation();
});

// The router listens for the same event from the moment it is loaded, and listeners of the window run
// in the order they were added: it is loaded here, after ours.
const router = import("astro:transitions/client");
void router.then(noteEntry);

// -- moving --------------------------------------------------------------------------------------

interface Trip {
  move: PageMove;
  /** The path of the page being left. */
  from: string;
  /** The page below the new one in the history; null when its entry already knows (Back, Forward). */
  below: string | null;
  /** Same page again: where it was scrolled to, and the hash it had. */
  keep?: { y: number; hash: string };
}

let trip: Trip | null = null;
/** What the next `astro:before-preparation` belongs to, when it was started from here. */
let next: Pick<Trip, "below" | "keep"> | null = null;
/** The movement being drawn, and when it is over. */
let drawing: unknown;
let settled: Promise<void> = Promise.resolve();

function leave(href: string, replace: boolean): void {
  if (replace) location.replace(href);
  else location.assign(href);
}

/** Runs `then` when a sheet that is closing has given its history entry back. */
function afterLayers(then: () => void): void {
  let ran = false;
  const once = () => {
    if (!ran) then();
    ran = true;
  };
  layers.whenSettled(once);
  // A browser that never reports the step back must not block the app.
  setTimeout(once, 300);
}

function move(href: string, options: GoOptions = {}, source?: Element): void {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin || !isAppPage(url.pathname)) return leave(url.href, options.replace === true);
  // A page that takes the place of this one starts from the page's own entry, not from a sheet's.
  if (options.replace) layers.closeAll();
  afterLayers(() => {
    // The entry of an open sheet is handed over to the page opened from it: Back then goes to the page below the sheet.
    const overSheet = layers.onLayer;
    next = { below: options.replace ? cameFrom() : here() };
    void router.then(({ navigate }) =>
      navigate(url.href, { history: options.replace || overSheet ? "replace" : "auto", sourceElement: source }),
    );
  });
}

function refresh(): void {
  const keep = { y: window.scrollY, hash: location.hash };
  pages.forget();
  layers.closeAll();
  afterLayers(() => {
    next = { below: cameFrom(), keep };
    // Without the hash: with one, the router only scrolls to it.
    void router.then(({ navigate }) => navigate(here(), { history: "replace" }));
  });
}

setMover({
  go: (href, options) => {
    // Moving to the same page with another message or filter replaces it, like a refresh.
    const url = new URL(href, location.href);
    move(href, url.pathname === location.pathname ? { ...options, replace: true } : options);
  },
  refresh,
  warm: (href) => pages.warm(keyOf(new URL(href, location.href))),
  cameFrom: () => {
    const state = history.state as { motsFrom?: unknown } | null;
    return typeof state?.motsFrom === "string" ? state.motsFrom : document.referrer;
  },
  settled: () => settled,
});

// On `window`, so that every handler of the page itself (on `document` or below) has had its say.
window.addEventListener("click", (event) => {
  if (event.defaultPrevented) return;
  const link = appLink(event);
  if (!link) return;
  event.preventDefault();
  move(link.href, { replace: link.dataset.astroHistory === "replace" }, link);
});

window.addEventListener("submit", (event) => {
  const form = event.target;
  // (A browser that does not say which button was pressed sends the form itself.)
  if (event.defaultPrevented || !(form instanceof HTMLFormElement) || !("submitter" in event)) return;
  const by = event.submitter as HTMLButtonElement | null;
  const method = (by?.getAttribute("formmethod") ?? form.getAttribute("method") ?? "get").toLowerCase();
  // Forms that change something keep the browser's own way (send, redirect, load).
  if (method !== "get" || form.hasAttribute("target") || form.dataset.astroReload !== undefined) return;
  const url = new URL(by?.getAttribute("formaction") ?? form.getAttribute("action") ?? here(), location.href);
  if (url.origin !== location.origin || !isAppPage(url.pathname)) return;
  event.preventDefault();
  const query = new URLSearchParams();
  for (const [name, value] of new FormData(form)) if (typeof value === "string") query.append(name, value);
  if (by?.name) query.append(by.name, by.value);
  url.search = query.toString();
  move(url.href, {}, by ?? form);
});

// -- the change itself ---------------------------------------------------------------------------

const buildOf = (doc: Document) => doc.querySelector<HTMLMetaElement>('meta[name="mots-build"]')?.content ?? "";
const isInlineScript = (script: HTMLScriptElement) => !script.src && /^(|module|text\/javascript)$/.test(script.type);
/** The page's security policy allows exactly the inline scripts it was sent with. */
const allowedScripts = new Set([...document.scripts].filter(isInlineScript).map((script) => script.textContent));

/** The page was made by the same version of the app, for this router. */
function fits(doc: Document): boolean {
  return (
    doc.querySelector('meta[name="astro-view-transitions-enabled"]') !== null &&
    buildOf(doc) === buildOf(document) &&
    [...doc.scripts].every((script) => !isInlineScript(script) || allowedScripts.has(script.textContent))
  );
}

/** Styles the new page needs and this one does not have, loaded before it is shown. */
function newStyles(doc: Document): Promise<unknown> {
  const missing = [...doc.head.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')].filter(
    (link) => !document.head.querySelector(`link[rel="stylesheet"][href="${CSS.escape(link.getAttribute("href") ?? "")}"]`),
  );
  return Promise.all(
    missing.map(
      (link) =>
        new Promise((resolve) => {
          const ahead = document.createElement("link");
          ahead.rel = "preload";
          ahead.as = "style";
          ahead.href = link.getAttribute("href") ?? "";
          ahead.onload = ahead.onerror = resolve;
          document.head.append(ahead);
        }),
    ),
  );
}

/** Show which tab a page belongs to. The phone's bar stays the same element from tab to tab, so its mark can slide. */
function lightTab(bar: HTMLElement, pathname: string): void {
  const links = [...bar.querySelectorAll<HTMLAnchorElement>("a[data-tab-link]")];
  const at = links.findIndex((link) => link.pathname === pathname);
  links.forEach((link, i) => {
    link.classList.toggle("is-active", i === at);
    if (i === at) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (at >= 0) bar.style.setProperty("--tab", String(at));
  bar.classList.toggle("is-none", at < 0);
}

/** The chosen tab lights up at once; its page follows. */
function chooseTab(pathname: string): void {
  for (const bar of document.querySelectorAll<HTMLElement>(".tab-bar, .app-nav")) {
    if (bar.querySelector(`a[data-tab-link][href="${pathname}"]`)) lightTab(bar, pathname);
  }
}

// A deck opens from its card: the same card is in the list and at the top of the deck's page, so it
// goes from one place to the other (global.css draws the way of what is named "deck-card"). Its text
// goes on its own: it stands a little higher or lower on each of the two.
const cardInList = (doc: Document, deck: string) =>
  doc.querySelector(`.cover-card > a[href="${CSS.escape(deck)}"]`)?.closest<HTMLElement>(".cover-card") ?? null;
const cardOnTop = (doc: Document) => doc.querySelector<HTMLElement>(".deck-hero .cover-card");
const inSight = (el: HTMLElement) => {
  const box = el.getBoundingClientRect();
  return box.height > 0 && box.bottom > 90 && box.top < window.innerHeight - 90;
};
const travellers = new Set<HTMLElement>();
function nameCard(card: HTMLElement | null): void {
  for (const old of travellers) old.style.removeProperty("view-transition-name");
  travellers.clear();
  if (!card || !inSight(card)) return;
  const text = card.querySelector<HTMLElement>(".cover-card-text");
  for (const [el, name] of [[card, "deck-card"], [text, "deck-text"]] as const) {
    if (!el) continue;
    el.style.setProperty("view-transition-name", name);
    travellers.add(el);
  }
}

/** The move, once both pages are here: with the card of the deck, when it can be seen on both. */
function withCard(move: PageMove, from: URL, to: URL, doc: Document): PageMove {
  if (move !== "push" && move !== "pop") return move;
  const opens = move === "push";
  const card = opens ? cardInList(document, to.pathname) : cardOnTop(document);
  if (!card || !inSight(card) || !(opens ? cardOnTop(doc) : cardInList(doc, from.pathname))) return move;
  nameCard(card);
  return opens ? "open" : "shut";
}

// Nothing visible for a quick page; a slow one gets a thin bar at the top.
const SLOW_MS = 140;
let slow: ReturnType<typeof setTimeout> | undefined;
function waiting(on: boolean): void {
  clearTimeout(slow);
  if (on) slow = setTimeout(() => root.setAttribute("data-loading", ""), SLOW_MS);
  else root.removeAttribute("data-loading");
}

async function load(event: TransitionBeforePreparationEvent, astros: () => Promise<void>): Promise<void> {
  // The development server rewrites styles and scripts on the fly: Astro's own loader knows how.
  if (import.meta.env.DEV) return astros();
  const page = await pages.take(keyOf(event.to), { back: event.navigationType === "traverse", once: isSession(event.to.pathname) });
  if (event.signal.aborted) return;
  if (!page) return event.preventDefault();
  const doc = new DOMParser().parseFromString(page.html, "text/html");
  // The parser returns the contents of <noscript> as markup.
  for (const el of doc.querySelectorAll("noscript")) el.remove();
  const url = new URL(page.url);
  if (url.origin !== location.origin || !isAppPage(url.pathname) || !fits(doc)) return event.preventDefault();
  if (keyOf(url) !== keyOf(event.to)) {
    url.hash = event.to.hash;
    event.to = url;
  }
  event.newDocument = doc;
  await newStyles(doc);
}

document.addEventListener("astro:before-preparation", (e) => {
  const event = e as TransitionBeforePreparationEvent;
  const started = next;
  next = null;
  if (!isAppPage(event.to.pathname)) return event.preventDefault();
  const direction = event.direction === "back" ? "back" : "forward";
  const below = event.navigationType === "traverse" ? null : (started?.below ?? here());
  const plan = (): Trip => ({ move: pageMove(event.from, event.to, direction), from: event.from.pathname, below, keep: started?.keep });
  if (plan().move === "tab") chooseTab(event.to.pathname);
  waiting(true);
  const astros = event.loader;
  event.loader = async () => {
    try {
      await load(event, astros);
    } catch {
      if (!event.signal.aborted) event.preventDefault();
    }
    // (A normal page load follows a refusal: the bar stays until that page is here.)
    if (event.signal.aborted || event.defaultPrevented) return;
    waiting(false);
    // A redirect may have led somewhere else than the link said.
    trip = plan();
    trip.move = withCard(trip.move, event.from, event.to, event.newDocument);
    root.dataset.move = trip.move;
  };
});

/**
 * Some parts of a page (`[data-late]`) are only known in the browser and come a moment after it. The next
 * time the page is shown their room is there from the start: nothing under them moves, and Back finds the
 * page where it was left (the router scrolls before those parts are drawn).
 */
const rooms = new Map<string, number>();
const lateParts = (doc: Document) => [...doc.querySelectorAll<HTMLElement>("[data-late]")];
function keepRooms(doc: Document): void {
  for (const part of lateParts(document)) rooms.set(part.dataset.late ?? "", part.getBoundingClientRect().height);
  for (const part of lateParts(doc)) {
    const height = rooms.get(part.dataset.late ?? "");
    if (height) part.style.minHeight = `${height}px`;
  }
}
/** By now they are drawn, or are not coming. */
const ROOM_MS = 1000;
function freeRooms(): void {
  setTimeout(() => lateParts(document).forEach((part) => part.style.removeProperty("min-height")), ROOM_MS);
}

document.addEventListener("astro:before-swap", (e) => {
  const event = e as TransitionBeforeSwapEvent;
  keepRooms(event.newDocument);
  // "Undo" belongs to the page being left: without it there is nothing to undo in. Closing the message settles it.
  if (toastStore.view?.actionLabel) toastStore.dismiss();
  const over = () => {
    if (drawing !== event.viewTransition) return;
    root.removeAttribute("data-move");
    nameCard(null);
  };
  drawing = event.viewTransition;
  settled = event.viewTransition.finished.then(over, over);
});

document.addEventListener("astro:after-swap", () => {
  const done = trip;
  trip = null;
  // The router copies the attributes of the new page's <html>: put ours back.
  applyMotionAttr();
  root.dataset.moved = "";
  if (done) root.dataset.move = done.move;
  layers.reset();
  if (done?.keep) {
    if (done.keep.hash) history.replaceState(history.state, "", here() + done.keep.hash);
    window.scrollTo({ top: done.keep.y, behavior: "instant" });
  }
  if (typeof done?.below === "string") history.replaceState({ ...history.state, motsFrom: done.below }, "");
  noteEntry();
  const bar = document.querySelector<HTMLElement>(".tab-bar");
  if (bar) lightTab(bar, location.pathname);
  // (Now that the page is where it was scrolled to.)
  if (done?.move === "open") nameCard(cardOnTop(document));
  else if (done?.move === "shut") nameCard(cardInList(document, done.from));
});

/** A page is complete: the first one (the router may have been loaded too late to say so) and every next one. */
function arrived(): void {
  freeRooms();
  if (document.querySelector('[data-shell="root"]')) warmTabs();
}
if (document.readyState === "complete") arrived();
else window.addEventListener("load", arrived);
document.addEventListener("astro:page-load", arrived);

// Coming back to an app that was left open: what is kept is old.
let seenAt = Date.now();
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && Date.now() - seenAt > 60_000) pages.forget();
  seenAt = Date.now();
});

applyMotionAttr();
