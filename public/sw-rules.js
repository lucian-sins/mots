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

  root.MotsRules = {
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
