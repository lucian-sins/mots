/* Mots service worker: offline shell, cached study queue and queued answers. */
const VERSION = "mots-v3";
// The four tab roots. They need a session, so they are not precached at install (that would
// store the login redirect); they are warmed after the first signed-in page load instead.
const TAB_ROOTS = ["/app", "/app/study", "/app/groups", "/app/me"];
let warmed = false;

async function warmTabRoots() {
  if (warmed) return;
  warmed = true;
  const cache = await caches.open(PAGES);
  for (const path of TAB_ROOTS) {
    try {
      if (await cache.match(path)) continue;
      const response = await fetch(path, { credentials: "same-origin" });
      if (response.ok && !response.redirected) await cache.put(path, response);
    } catch {
      warmed = false; // offline: try again after the next page load
      return;
    }
  }
}
const STATIC = `${VERSION}-static`;
const PAGES = `${VERSION}-pages`;
const DATA = `${VERSION}-data`;
const AUDIO = `${VERSION}-audio`;
const AUDIO_MAX_ENTRIES = 400;
const DB = "mots-offline";
const STORE = "reviews";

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

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { autoIncrement: true });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function queueReview(body) {
  const db = await openDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).add({ body, at: Date.now() });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function flushReviews() {
  const db = await openDb();
  const items = await new Promise((resolve, reject) => {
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
  for (const item of items) {
    try {
      const response = await fetch("/api/study/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: item.value.body,
        credentials: "same-origin",
      });
      if (!response.ok && response.status >= 500) break;
      await new Promise((resolve) => {
        const tx = db.transaction(STORE, "readwrite");
        tx.objectStore(STORE).delete(item.key);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch {
      break; // still offline
    }
  }
}

/** Keep the clip cache bounded: drop the oldest entries first. */
async function trimAudio(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - AUDIO_MAX_ENTRIES))) await cache.delete(key);
}

self.addEventListener("message", (event) => {
  if (event.data === "flush") event.waitUntil(flushReviews());
});
self.addEventListener("sync", (event) => {
  if (event.tag === "mots-reviews") event.waitUntil(flushReviews());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Answers: send now, or keep them until the connection is back.
  if (request.method === "POST" && url.pathname === "/api/study/review") {
    event.respondWith(
      (async () => {
        const body = await request.clone().text();
        try {
          const response = await fetch(request);
          void flushReviews();
          return response;
        } catch {
          await queueReview(body);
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
      })(),
    );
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

  // Neural voice clips (same origin, immutable per text): cache first, only real audio (200).
  if (url.pathname === "/api/audio" && !url.searchParams.has("probe")) {
    event.respondWith(
      caches.open(AUDIO).then((cache) =>
        cache.match(request).then(
          (hit) =>
            hit ||
            fetch(request).then((response) => {
              if (response.status === 200 && (response.headers.get("content-type") || "").startsWith("audio/")) {
                void cache.put(request, response.clone()).then(() => trimAudio(cache));
              }
              return response;
            }),
        ),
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
            const copy = response.clone();
            void caches.open(DATA).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || Response.error())),
    );
    return;
  }

  // App pages: network first, cached copy or the offline page when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok && url.pathname.startsWith("/app")) {
            const copy = response.clone();
            void caches.open(PAGES).then((cache) => cache.put(request, copy));
            event.waitUntil(warmTabRoots());
          }
          return response;
        })
        .catch(() => caches.match(request).then((hit) => hit || caches.match("/offline.html"))),
    );
  }
});
