/* Mots service worker: offline shell, cached study queue and queued answers.
 *
 * Everything private (cached /app pages, the study queue, audio clips, queued answers) belongs to
 * ONE account at a time. The server names the account on every signed-in response (X-Mots-Uid);
 * the worker remembers the account it holds data for and wipes the private caches the moment a
 * different one shows up, or when the user logs out. See sw-rules.js for the pure rules. */
importScripts("/sw-rules.js");
const rules = self.MotsRules;

// Bumping the version drops every cache of older workers (they may hold another account's pages).
const VERSION = "mots-v6";
// The tab roots. They need a session, so they are not precached at install (that would
// store the login redirect); they are warmed after the first signed-in page load instead.
const TAB_ROOTS = ["/app", "/app/study", "/app/groups", "/app/classes", "/app/me"];
let warmed = false;

const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const DATA = `${VERSION}-data`;
const AUDIO = `${VERSION}-audio`;
const PRIVATE_CACHES = [PAGES, DATA, AUDIO];
const OWNER = `${VERSION}-owner`;
const OWNER_KEY = "/__owner";
const UID_HEADER = "X-Mots-Uid";
const AUDIO_MAX_ENTRIES = 400;
const DB = "mots-offline";
const STORE = "reviews";

// -- whose data is this --------------------------------------------------------------------

async function getOwner() {
  const cache = await caches.open(OWNER);
  const hit = await cache.match(OWNER_KEY);
  return hit ? await hit.text() : "";
}

async function setOwner(id) {
  const cache = await caches.open(OWNER);
  await cache.put(OWNER_KEY, new Response(id));
}

/** Drop everything private that is cached (not the queue, not the app shell). */
async function purgePrivate() {
  warmed = false;
  await Promise.all(PRIVATE_CACHES.map((name) => caches.delete(name)));
}

/** A response names account `seen`: if the worker holds another account's data, wipe it first. */
async function adoptOwner(seen) {
  const action = rules.ownerAction(await getOwner(), seen);
  if (action !== "purge") return;
  // Purge first, record the new owner after: if we are stopped half-way the old owner is still
  // recorded and the next response purges again.
  await purgePrivate();
  await setOwner(seen);
}

/** Cached private data is only handed out while the worker knows whose it is. */
async function privateMatch(cacheName, request) {
  if (!rules.mayServePrivate(await getOwner())) return undefined;
  const cache = await caches.open(cacheName);
  return cache.match(request);
}

/** Store a signed-in response for the account that the server says it belongs to. */
async function storePrivate(cacheName, request, response, seen) {
  if (!seen) return false;
  await adoptOwner(seen);
  if (!rules.mayStore(await getOwner(), seen)) return false;
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
  // Another account may have taken over while we were writing: leave nothing behind.
  if ((await getOwner()) !== seen) {
    await cache.delete(request);
    return false;
  }
  return true;
}

/** Keep the page cache small: expired pages and the oldest beyond the limit go (the tab roots stay). */
async function trimPages(cache) {
  const entries = [];
  for (const request of await cache.keys()) {
    const hit = await cache.match(request);
    const sent = hit ? Date.parse(hit.headers.get("date") || "") : NaN;
    entries.push({ url: request.url, at: Number.isNaN(sent) ? 0 : sent });
  }
  const roots = TAB_ROOTS.map((path) => new URL(path, self.location.origin).href);
  for (const url of rules.pagesToEvict(entries, Date.now(), roots)) await cache.delete(url);
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function warmTabRoots() {
  if (warmed) return;
  if (!rules.mayWarm(self.navigator && self.navigator.connection)) return;
  warmed = true;
  const cache = await caches.open(PAGES);
  for (const path of TAB_ROOTS) {
    try {
      if (await cache.match(path)) continue;
      // One at a time and not at once with the page the person is looking at: a few seconds apart, low priority.
      await pause(3000);
      const response = await fetch(path, { credentials: "same-origin", priority: "low" });
      if (response.ok && !response.redirected) await storePrivate(PAGES, path, response, response.headers.get(UID_HEADER) || "");
    } catch {
      warmed = false; // offline: try again after the next page load
      return;
    }
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC).then((cache) => cache.addAll(["/offline.html", "/favicon.svg", "/icon-192.png"])),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

// -- the offline queue (IndexedDB) -----------------------------------------------------------

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withDb(fn) {
  const db = await openDb();
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}

function queueItem(item) {
  return withDb(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).add(item);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      }),
  );
}

function readQueue(db) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).openCursor();
    const out = [];
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        out.push({ key: cursor.key, value: cursor.value });
        cursor.continue();
      } else resolve(out);
    };
    request.onerror = () => reject(request.error);
  });
}

function deleteQueued(db, key) {
  return new Promise((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = resolve;
    tx.onerror = resolve;
  });
}

function clearQueue() {
  return withDb(
    (db) =>
      new Promise((resolve) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).clear();
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      }),
  );
}

/**
 * Send the queued answers of the current account. One flush at a time (messages, sync and
 * "online" can all ask at once). Items of other accounts stay untouched; an answer is only
 * removed when the server stored it or can never accept it (never on 401/403).
 */
const flushReviews = rules.singleFlight(async () => {
  const owner = await getOwner();
  if (!owner) return;
  await withDb(async (db) => {
    for (const item of rules.flushableItems(await readQueue(db), owner)) {
      let response;
      try {
        response = await fetch(item.value.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": item.value.idem || "",
            "X-Mots-Expect-Uid": owner,
          },
          body: item.value.body,
          credentials: "same-origin",
        });
      } catch {
        return; // still offline
      }
      const seen = response.headers.get(UID_HEADER);
      if (seen && seen !== owner) return; // somebody else is signed in now: keep it for its owner
      const decision = rules.flushDecision(response.status);
      if (decision === "stop") return;
      await deleteQueued(db, item.key);
    }
  });
});

/** Logout: send what can still be sent, then wipe every private cache, the queue and the owner. */
async function wipeEverything() {
  await Promise.race([flushReviews().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 3000))]);
  await purgePrivate();
  await caches.delete(OWNER);
  await clearQueue().catch(() => undefined);
}

/** Illustrations already compared with the server since the worker started. */
const checkedArt = new Set();

/**
 * An illustration: the kept copy at once, so that covers are there when the app opens (and offline),
 * and a look at the server behind it, for a redrawn one next time.
 */
async function serveArt(event) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(event.request);
  if (hit && checkedArt.has(event.request.url)) return hit;
  const fresh = fetch(event.request).then(async (response) => {
    if (response.status === 200) {
      checkedArt.add(event.request.url);
      const copy = response.clone();
      event.waitUntil(cache.put(event.request, copy));
    }
    return response;
  });
  if (!hit) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  return hit;
}

/** Keep the clip cache bounded: drop the oldest entries first. */
async function trimAudio(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - AUDIO_MAX_ENTRIES))) await cache.delete(key);
}

self.addEventListener("message", (event) => {
  const data = event.data;
  if (data === "flush") {
    event.waitUntil(flushReviews());
  } else if (data && data.type === "user" && typeof data.id === "string" && data.id) {
    // The page says whose account it shows (covers the first page, which the worker never saw).
    event.waitUntil(adoptOwner(data.id).then(() => flushReviews()));
  } else if (data && data.type === "logout") {
    const port = event.ports && event.ports[0];
    event.waitUntil(
      wipeEverything()
        .catch(() => undefined)
        .then(() => port && port.postMessage("done")),
    );
  }
});
// -- notifications (lib/notify.ts writes them) --------------------------------------------------

self.addEventListener("push", (event) => {
  let raw = null;
  try {
    raw = event.data ? event.data.json() : null;
  } catch {
    // shown as an empty one: browsers want every push to be seen
  }
  const note = rules.noteOf(raw);
  event.waitUntil(self.registration.showNotification(note.title, { body: note.body, tag: note.tag, renotify: note.tag !== "", icon: "/icon-192.png", data: { url: note.url } }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(rules.noteOf(event.notification.data).url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (windows) => {
      const open = windows.find((w) => new URL(w.url).pathname.startsWith("/app"));
      if (!open) return self.clients.openWindow(url);
      try {
        await open.focus();
        if (open.url !== url) await open.navigate(url);
      } catch {
        await self.clients.openWindow(url);
      }
    }),
  );
});

self.addEventListener("sync", (event) => {
  if (event.tag === "mots-reviews") event.waitUntil(flushReviews());
});

/** Send an answer or a finished round now, or keep it (for this account) until the connection is back. */
async function sendOrQueue(request, path) {
  const body = await request.clone().text();
  // A key chosen by the page is kept (a retry of the same answer); otherwise the worker makes one.
  const sent = request.headers.get("Idempotency-Key") || "";
  const idem = /^[0-9a-f-]{16,64}$/i.test(sent) ? sent : crypto.randomUUID();
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": request.headers.get("content-type") || "application/json", "Idempotency-Key": idem },
      body,
      credentials: "same-origin",
    });
    void flushReviews();
    return response;
  } catch {
    await queueItem(rules.makeQueueItem(path, body, await getOwner(), idem, Date.now()));
    if (self.registration.sync) {
      try {
        await self.registration.sync.register("mots-reviews");
      } catch {
        // Background Sync is optional
      }
    }
    return new Response(JSON.stringify({ ok: true, queued: true }), {
      status: 202,
      headers: { "Content-Type": "application/json" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Answers and finished rounds: send now, or keep them until the connection is back.
  if (request.method === "POST" && rules.QUEUED_PATHS.indexOf(url.pathname) !== -1) {
    event.respondWith(sendOrQueue(request, url.pathname));
    return;
  }
  if (request.method !== "GET") return;

  // Hashed build assets and fonts: cache first.
  if (url.pathname.startsWith("/_astro/") || /\.(woff2?|png|svg|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              void caches.open(STATIC).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
    return;
  }

  if (rules.isArt(url.pathname)) {
    event.respondWith(serveArt(event));
    return;
  }

  // Neural voice clips (same origin, immutable per text): cache first, only real audio (200).
  // Private like everything else here: only served to the account the cache was filled for.
  if (url.pathname === "/api/audio" && !url.searchParams.has("probe")) {
    event.respondWith(
      privateMatch(AUDIO, request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.status === 200 && (response.headers.get("content-type") || "").startsWith("audio/")) {
              const seen = response.headers.get(UID_HEADER) || "";
              event.waitUntil(
                storePrivate(AUDIO, request, response.clone(), seen).then(async (stored) => {
                  if (stored) await trimAudio(await caches.open(AUDIO));
                }),
              );
            }
            return response;
          }),
      ),
    );
    return;
  }

  // Study queues: network first, last copy when offline.
  if (url.pathname === "/api/study/queue") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            event.waitUntil(storePrivate(DATA, request, response.clone(), response.headers.get(UID_HEADER) || ""));
          }
          return response;
        })
        .catch(() => privateMatch(DATA, request).then((hit) => hit || Response.error())),
    );
    return;
  }

  // App pages: network first, cached copy or the offline page when offline. A page is either loaded by
  // the browser or fetched by the app to be put in the place of the current one (scripts/pages.ts).
  const loaded = request.mode === "navigate";
  if (rules.isPageRequest(request.mode, request.headers.get("X-Mots-Nav"))) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // Kept under its address, so that both ways of asking find it. A redirect belongs to another address.
          if (response.ok && !response.redirected && url.pathname.startsWith("/app")) {
            event.waitUntil(
              storePrivate(PAGES, url.href, response.clone(), response.headers.get(UID_HEADER) || "")
                .then(() => caches.open(PAGES).then(trimPages))
                .then(() => warmTabRoots()),
            );
          }
          return response;
        })
        .catch(() =>
          privateMatch(PAGES, url.href).then((hit) => hit || (loaded ? caches.match("/offline.html") : Response.error())),
        ),
    );
  }
});
