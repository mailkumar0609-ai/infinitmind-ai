/* InfiniteMind service worker. Deliberately small:
 * - static files (/_next/static, icons, diagrams) are cached after first use, so the app opens faster on weak internet;
 * - a page request goes to the network first; if there is no connection the student sees /offline;
 * - pages, API calls, sign-in and anything with a student's data are NEVER stored on the phone. */
const VERSION = "im-v1";
const STATIC = `${VERSION}-static`;
const SHELL = `${VERSION}-shell`;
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

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } })),
    );
  }
});
