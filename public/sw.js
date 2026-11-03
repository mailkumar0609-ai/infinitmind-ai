/* InfiniteMind service worker. Deliberately small:
 * - static files (/_next/static, icons, diagrams) are cached after first use, so the app opens faster on weak internet;
 * - a page request goes to the network first; if there is no connection the student sees /offline;
 * - ONE kind of page is also kept for offline use: a test that is open (/attempts/<id>), so a reload without internet
 *   still opens the test. It is replaced on every online load and removed when the test is submitted (the page tells
 *   this worker with a "forget-attempts" message) or the student signs out;
 * - every other page, API calls, sign-in and anything with a student's data are NEVER stored on the phone. */
const VERSION = "im-v2";
const STATIC = `${VERSION}-static`;
const SHELL = `${VERSION}-shell`;
const ATTEMPT = `${VERSION}-attempt`;
const ATTEMPT_PATH = /^\/attempts\/[0-9a-f-]{36}$/i;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.add(new Request(OFFLINE_URL, { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

function isStaticPath(path) {
  return path.startsWith("/_next/static/") || path.startsWith("/icons/") || path.startsWith("/diagrams/");
}

// The page asks this worker to forget a finished test (or all tests, on sign-out).
self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type !== "forget-attempts") return;
  event.waitUntil(
    caches.open(ATTEMPT).then(async (cache) => {
      if (typeof d.id === "string" && /^[0-9a-f-]{36}$/i.test(d.id)) return cache.delete(`/attempts/${d.id}`);
      for (const req of await cache.keys()) await cache.delete(req);
    }),
  );
});

async function openTest(req, path) {
  const cache = await caches.open(ATTEMPT);
  try {
    const res = await fetch(req);
    const isPage = res.ok && !res.redirected && (res.headers.get("Content-Type") || "").includes("text/html");
    if (isPage) await cache.put(path, res.clone());
    else await cache.delete(path); // submitted (redirects to the report) or no longer allowed: stop keeping it
    return res;
  } catch {
    return (await cache.match(path)) || (await caches.match(OFFLINE_URL)) || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (path.startsWith("/api/") || path.startsWith("/auth/")) return;

  if (isStaticPath(path)) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate" && ATTEMPT_PATH.test(path)) {
    event.respondWith(openTest(req, path));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } })),
    );
  }
});
