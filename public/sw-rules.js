/*
 * Pure rules of the service worker (no browser APIs), so tests can run them.
 * Loaded by sw.js with importScripts (it sets self.MotsRules); tests run it in a vm context.
 *
 * Private data (cached /app pages, study queue, audio, queued answers) belongs to ONE account at a
 * time. The server names that account on every signed-in response (X-Mots-Uid); the worker keeps
 * the id it last saw as the "owner" and wipes the private caches when a different account appears.
 */
(function (root) {
  /** Paths whose POSTs are kept and replayed when the network is back. */
  const QUEUED_PATHS = ["/api/study/review", "/api/rounds"];

  /**
   * What to do with the private caches when a response names account `seen` and the worker holds
   * data of `stored` ("" = nobody known). "none": the response names nobody, change nothing.
   * "same": same account. "purge": a different (or first) account: wipe, then adopt `seen`.
   */
  function ownerAction(stored, seen) {
    if (!seen) return "none";
    return stored === seen ? "same" : "purge";
  }

  /** Cached private data may only be served while we know whose it is. */
  function mayServePrivate(stored) {
    return typeof stored === "string" && stored !== "";
  }

  /** A response may be stored in the private caches only for the current owner. */
  function mayStore(stored, seen) {
    return Boolean(seen) && stored === seen;
  }

  /** A queued request: what to send again, for whom, and the key that makes the replay safe. */
  function makeQueueItem(path, body, userId, idem, now) {
    return { url: path, body: body, userId: userId || "", idem: idem, at: now };
  }

  /**
   * Items of the queue that may be sent now: recorded for `userId` (never someone else's, never
   * items of unknown origin), for a known path. `items` are `{ key, value }` as read from the store.
   */
  function flushableItems(items, userId) {
    if (!userId) return [];
    return items.filter(function (item) {
      const v = item && item.value;
      return Boolean(v) && v.userId === userId && QUEUED_PATHS.indexOf(v.url) !== -1 && typeof v.body === "string";
    });
  }

  /**
   * What a replay answer means for the queue:
   *  "done" stored (2xx);  "drop" can never succeed (bad request, gone, too big);
   *  "stop" keep it and stop for now (session expired, other account, rate limit, server or network trouble).
   * 401/403/409 never delete: the answer stays for its own account.
   */
  function flushDecision(status) {
    if (status >= 200 && status < 300) return "done";
    if (status === 400 || status === 404 || status === 410 || status === 413 || status === 422) return "drop";
    return "stop";
  }

  /** Run `fn` once at a time: calls made while it runs share its result. */
  function singleFlight(fn) {
    let running = null;
    return function () {
      if (running) return running;
      running = Promise.resolve()
        .then(fn)
        .finally(function () {
          running = null;
        });
      return running;
    };
  }

  /** Most /app pages kept for offline use, and how long one is kept. */
  const PAGES_MAX = 60;
  const PAGE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

  /**
   * Which cached pages to drop: those older than PAGE_MAX_AGE_MS, then the oldest beyond PAGES_MAX.
   * `entries` are `{ url, at }` (at = when the server sent the page, ms; 0 = unknown, kept as new as now);
   * the paths in `keep` (the tab roots) are never dropped.
   */
  function pagesToEvict(entries, now, keep) {
    const kept = new Set(keep || []);
    const dropped = [];
    const live = [];
    entries.forEach(function (entry) {
      if (kept.has(entry.url)) return;
      const at = entry.at > 0 ? entry.at : now;
      if (now - at > PAGE_MAX_AGE_MS) dropped.push(entry.url);
      else live.push({ url: entry.url, at: at });
    });
    live.sort(function (a, b) {
      return a.at - b.at;
    });
    const over = live.length - PAGES_MAX;
    for (let i = 0; i < over; i++) dropped.push(live[i].url);
    return dropped;
  }

  /** Is this a page: a load by the browser, or a fetch of the app that puts the page in place itself? */
  function isPageRequest(mode, header) {
    return mode === "navigate" || header === "1";
  }

  /** The app's illustrations (icons, deck covers with what moves in them, their badges and papers): the same for everybody, at an address that never changes. */
  function isArt(pathname) {
    return /^\/((icons\/set|decks\/covers|decks\/badges)\/[\w-]+\.webp|decks\/(papers|life)\/[\w-]+\.svg)$/.test(pathname);
  }

  /** Warming the tab roots costs five page renders: not on data-saver or a slow connection. */
  function mayWarm(connection) {
    if (!connection) return true;
    if (connection.saveData) return false;
    return !/(^|-)2g$/.test(String(connection.effectiveType || ""));
  }

  /** What a notification shows and where a tap on it goes: only ever a page of the app. */
  function noteOf(raw) {
    const data = raw && typeof raw === "object" ? raw : {};
    const text = function (value) {
      return typeof value === "string" ? value : "";
    };
    return {
      title: text(data.title) || "Mots",
      body: text(data.body),
      tag: text(data.tag),
      url: /^\/app(\/[\w\-/]*)?$/.test(text(data.url)) ? data.url : "/app",
    };
  }

  root.MotsRules = {
    noteOf: noteOf,
    PAGES_MAX: PAGES_MAX,
    PAGE_MAX_AGE_MS: PAGE_MAX_AGE_MS,
    pagesToEvict: pagesToEvict,
    mayWarm: mayWarm,
    isPageRequest: isPageRequest,
    isArt: isArt,
    QUEUED_PATHS: QUEUED_PATHS,
    ownerAction: ownerAction,
    mayServePrivate: mayServePrivate,
    mayStore: mayStore,
    makeQueueItem: makeQueueItem,
    flushableItems: flushableItems,
    flushDecision: flushDecision,
    singleFlight: singleFlight,
  };
})(typeof self !== "undefined" ? self : globalThis);
