/**
 * App navigation: the four tab roots, the static parent map for depth-2
 * screens, and the small pure rules the shell scripts use (`?auto=1`, "is the
 * previous history entry the parent?"). Framework-free so it is unit-testable.
 */

export type TabKey = "decks" | "study" | "groups" | "me";

/** The four root screens, in tab order. */
export const TABS: readonly { key: TabKey; href: string }[] = [
  { key: "decks", href: "/app" },
  { key: "study", href: "/app/study" },
  { key: "groups", href: "/app/groups" },
  { key: "me", href: "/app/me" },
];

export const TAB_ROOTS: Record<TabKey, string> = {
  decks: "/app",
  study: "/app/study",
  groups: "/app/groups",
  me: "/app/me",
};

export interface Parent {
  /** The tab the parent screen is the root of (its label names the back link). */
  tab: TabKey | "classes" | "teach" | "kiosk";
  /** Where `‹ Parent` goes. */
  href: string;
}

const ROOT_PARENT = (tab: TabKey): Parent => ({ tab, href: TAB_ROOTS[tab] });

/** Pages that hang under "Tú". */
const ME_CHILDREN = new Set(["/app/stats", "/app/read", "/app/profile", "/app/admin", "/about"]);

function trimSlash(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}

/**
 * The parent of a depth-2 screen, or null for a root / unknown page.
 *  deck, somebody's profile, kiosk → Decks · a deck of the kiosk → the kiosk · group → Grupos · stats/read/profile/about → Tú ·
 *  session → Estudiar (a challenge session → its group, when `groupId` is known).
 */
export function parentOf(pathname: string, opts: { challengeGroupId?: string } = {}): Parent | null {
  const path = trimSlash(pathname);
  if (/^\/app\/(decks|people)\/[^/]+$/.test(path) || path === "/app/kiosk") return ROOT_PARENT("decks");
  if (/^\/app\/kiosk\/[^/]+$/.test(path)) return { tab: "kiosk", href: "/app/kiosk" };
  if (/^\/app\/groups\/[^/]+$/.test(path)) return ROOT_PARENT("groups");
  if (ME_CHILDREN.has(path)) return ROOT_PARENT("me");
  if (path === "/app/study/play") {
    if (opts.challengeGroupId) return { tab: "groups", href: `/app/groups/${opts.challengeGroupId}` };
    return ROOT_PARENT("study");
  }
  return null;
}

/** The tab a path belongs to (a root, or the parent's tab for a depth-2 page); null for the bare steps. */
export function tabFor(pathname: string, opts: { challengeGroupId?: string } = {}): TabKey | null {
  const path = trimSlash(pathname);
  for (const tab of TABS) if (tab.href === path) return tab.key;
  const above = parentOf(path, opts);
  return above?.tab === "kiosk" ? "decks" : ((above?.tab as TabKey | undefined) ?? null);
}

// -- the study entry points -------------------------------------------------------

export const STUDY_SIZES = [5, 10, 20] as const;
export const DEFAULT_STUDY_SIZE = 10;

export function isStudySize(value: unknown): value is (typeof STUDY_SIZES)[number] {
  return typeof value === "number" && (STUDY_SIZES as readonly number[]).includes(value);
}

/** The session URL for a choice made in the picker. Empty deck = all decks. */
export function playHref(opts: { deck?: string; mode?: string; size?: number }): string {
  const params = new URLSearchParams();
  params.set("mode", opts.mode || "mix");
  if (opts.deck) params.set("deck", opts.deck);
  params.set("size", String(isStudySize(opts.size) ? opts.size : DEFAULT_STUDY_SIZE));
  return `/app/study/play?${params}`;
}

/** The picker URL, optionally with a deck preselected. */
export function pickerHref(deckId = ""): string {
  return deckId ? `/app/study?deck=${encodeURIComponent(deckId)}` : TAB_ROOTS.study;
}

/**
 * `/app/study?auto=1` skips the picker and starts the smart mix over all decks.
 * Returns the session URL, or null when the request is a normal picker visit.
 * A `size` (5, 10, 20) is honoured; a `deck` is ignored on purpose ("auto" means all).
 */
export function autoStudyTarget(params: URLSearchParams): string | null {
  if (params.get("auto") !== "1") return null;
  const size = Number(params.get("size"));
  return playHref({ mode: "mix", size: isStudySize(size) ? size : DEFAULT_STUDY_SIZE });
}

/**
 * Where ✕ and the end-of-round buttons of a session go: the picker with the
 * same deck preselected, or the group for a challenge. One answer, one place.
 */
export function sessionExitHref(opts: { deckId?: string; challengeGroupId?: string }): string {
  if (opts.challengeGroupId) return `/app/groups/${opts.challengeGroupId}`;
  return pickerHref(opts.deckId);
}

// -- back link enhancement ---------------------------------------------------------

function pathOf(url: string, origin: string): string | null {
  try {
    const parsed = new URL(url, origin);
    return parsed.origin === origin ? trimSlash(parsed.pathname) : null;
  } catch {
    return null;
  }
}

/**
 * The `‹ Parent` link is a real link. Only when the page we came from *is* that
 * parent do we call `history.back()` instead, so scroll position and state come
 * back and the history stack does not grow. `referrer` is the page below this one
 * (lib/go.ts `cameFrom`): inside the app `document.referrer` never changes.
 */
export function shouldUseHistoryBack(opts: {
  referrer: string;
  origin: string;
  parentHref: string;
  historyLength: number;
}): boolean {
  if (opts.historyLength <= 1 || !opts.referrer) return false;
  const referrerPath = pathOf(opts.referrer, opts.origin);
  const parentPath = pathOf(opts.parentHref, opts.origin);
  return referrerPath !== null && parentPath !== null && referrerPath === parentPath;
}
