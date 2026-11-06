/* InfiniteMind service worker. Deliberately small:
 * - static files (/_next/static, icons, diagrams) are cached after first use, so the app opens faster on weak internet;
 * - a page request goes to the network first; if there is no connection the student sees /offline;
 * - ONE kind of page is also kept for offline use: a test that is open (/attempts/<id>), so a reload without internet
 *   still opens the test. It is replaced on every online load and removed when the test is submitted (the page tells
 *   this worker with a "forget-attempts" message) or the student signs out;
 * - a lesson (the NCERT reader, /ncert/read/<chapter>) is kept ONLY when the student taps "Save for offline" on it
 *   (a "save-lesson" message). A saved lesson is refreshed on every online visit and removed with the same sign-out wipe;
 * - every other page, API calls, sign-in and anything with a student's data are NEVER stored on the phone. */
const VERSION = "im-v2";
const STATIC = `${VERSION}-static`;
const SHELL = `${VERSION}-shell`;
const ATTEMPT = `${VERSION}-attempt`;
const LESSON = `${VERSION}-lesson`;
const LESSON_PATH = /^\/ncert\/read\/[A-Za-z0-9_-]{1,60}$/;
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

// The page asks this worker to forget a finished test (or everything kept, on sign-out), or to keep one lesson.
self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.type === "save-lesson" && typeof d.path === "string" && LESSON_PATH.test(d.path)) {
    event.waitUntil(
      caches.open(LESSON).then(async (cache) => {
        const res = await fetch(new Request(d.path, { cache: "reload" }));
        if (res.ok && !res.redirected && (res.headers.get("Content-Type") || "").includes("text/html")) await cache.put(d.path, res.clone());
      }),
    );
    return;
  }
  if (d.type === "forget-lessons") {
    event.waitUntil(caches.open(LESSON).then(async (cache) => { for (const req of await cache.keys()) await cache.delete(req); }));
    return;
  }
  if (d.type !== "forget-attempts") return;
  const everything = !(typeof d.id === "string" && /^[0-9a-f-]{36}$/i.test(d.id));
  event.waitUntil(
    Promise.all([
      caches.open(ATTEMPT).then(async (cache) => {
        if (!everything) return cache.delete(`/attempts/${d.id}`);
        for (const req of await cache.keys()) await cache.delete(req);
      }),
      // signing out wipes saved lessons too
      everything ? caches.open(LESSON).then(async (cache) => { for (const req of await cache.keys()) await cache.delete(req); }) : Promise.resolve(),
    ]),
  );
});

// A lesson page: network first. When it was saved, the saved copy is refreshed online and used offline.
async function openLesson(req, path) {
  const cache = await caches.open(LESSON);
  try {
    const res = await fetch(req);
    if (await cache.match(path)) {
      const isPage = res.ok && !res.redirected && (res.headers.get("Content-Type") || "").includes("text/html");
      if (isPage) await cache.put(path, res.clone());
      else await cache.delete(path);
    }
    return res;
  } catch {
    return (await cache.match(path)) || (await caches.match(OFFLINE_URL)) || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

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

  if (req.mode === "navigate" && LESSON_PATH.test(path)) {
    event.respondWith(openLesson(req, path));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } })),
    );
  }
});

/* Reminders from the outreach agent (src/lib/agents/outreach.ts). A push carries {title, body, url, tag}; the url holds
 * the reminder id (?n=…) so opening it is recorded (the agent backs off when reminders are ignored). */
self.addEventListener("push", (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = {};
  }
  event.waitUntil(
    self.registration.showNotification(d.title || "InfiniteMind AI", {
      body: d.body || "",
      tag: d.tag || "reminder",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: d.url || "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/today", self.location.origin);
  const id = url.searchParams.get("n");
  event.waitUntil(
    (async () => {
      if (id) await fetch("/api/nudge/open", { method: "POST", body: id }).catch(() => {});
      url.searchParams.delete("n");
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const open = all.find((c) => new URL(c.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        return open.navigate(url.href).catch(() => self.clients.openWindow(url.href));
      }
      return self.clients.openWindow(url.href);
    })(),
  );
});
