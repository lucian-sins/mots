/**
 * How the app moves from one page to the next: which addresses belong to the app, how deep each
 * page is, and which of the few movements fits. Pure rules; scripts/pages.ts acts on them and
 * global.css draws them (`html[data-move="…"]`).
 */

export type PageMove =
  /** Between the tabs: the bars stay, the content changes. */
  | "tab"
  /** One page deeper: it comes in from the right. */
  | "push"
  /** Back up: the page leaves to the right. */
  | "pop"
  /** A push from the card of a deck: the card itself goes to the top of the deck's page. */
  | "open"
  /** …and a pop that puts it back in its place in the list. */
  | "shut"
  /** A study session comes up from below, over the page. */
  | "rise"
  /** …and goes down again. */
  | "sink"
  /** The same page again (a filter, a saved change): only a soft change. */
  | "stay";

/** The pages that the app changes in place. Everything else (login, about, files, the API) loads as a normal page. */
export function isAppPage(pathname: string): boolean {
  return pathname === "/app" || pathname.startsWith("/app/");
}

const ROOTS = new Set(["/app", "/app/study", "/app/groups", "/app/classes", "/app/teach", "/app/me"]);

/** The page of an address, without the parts that only change what it shows. */
function pageOf(url: URL): string {
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  // A reading opened from the list (or from its deck) is a page of its own.
  const reading = path === "/app/read" ? url.searchParams.get("id") : null;
  return reading ? `${path}/${reading}` : path;
}

/** A page that is played, not browsed: it has no bars and covers everything. */
export const isSession = (pathname: string): boolean => /^\/app\/(study\/play|test\/[^/]+|live(\/[^/]+)?|teach\/live\/[^/]+)\/*$/.test(pathname);

/** 0 for the tab roots, then one per level below them. */
export function pageDepth(url: URL): number {
  const page = pageOf(url);
  if (ROOTS.has(page)) return 0;
  return page.startsWith("/app/read/") ? 2 : 1;
}

/** (Whether a card can go along, "open" and "shut", is seen on the pages themselves: scripts/pages.ts.) */
export function pageMove(from: URL, to: URL, direction: "forward" | "back"): PageMove {
  if (pageOf(from) === pageOf(to)) return "stay";
  if (isSession(to.pathname)) return "rise";
  if (isSession(from.pathname)) return "sink";
  const before = pageDepth(from);
  const after = pageDepth(to);
  if (before === 0 && after === 0) return "tab";
  if (after !== before) return after > before ? "push" : "pop";
  return direction === "back" ? "pop" : "push";
}
