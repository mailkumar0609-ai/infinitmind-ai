import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

type Handler = (e: Record<string, unknown>) => void;

/** Runs public/sw.js against a fake browser and returns what it did for each request. */
function load(opts: { online: boolean; redirect?: boolean }) {
  const handlers: Record<string, Handler> = {};
  const store = new Map<string, Map<string, unknown>>();
  const log = { fetched: [] as string[], put: [] as string[] };
  const cacheFor = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name)!;
    return {
      match: async (r: { url?: string } | string) => m.get(typeof r === "string" ? r : r.url!),
      put: async (r: { url: string } | string, res: unknown) => { const k = typeof r === "string" ? r : r.url; log.put.push(k); m.set(k, res); },
      delete: async (r: { url: string } | string) => m.delete(typeof r === "string" ? r : r.url),
      keys: async () => [...m.keys()],
      add: async (r: { url: string }) => void m.set(new URL(r.url).pathname, { body: "offline page" }),
    };
  };
  const ctx: Record<string, unknown> = {
    self: { location: { origin: "https://app.test" }, addEventListener: (t: string, h: Handler) => (handlers[t] = h), skipWaiting: () => {}, clients: { claim: async () => {} } },
    caches: {
      open: async (n: string) => cacheFor(n),
      match: async (u: string) => [...store.values()].map((m) => m.get(u)).find(Boolean),
      keys: async () => [...store.keys()],
      delete: async () => true,
    },
    Request: class { url: string; constructor(u: string) { this.url = "https://app.test" + u; } },
    Response: class { status: number; body: string; ok = true; redirected = false; headers = { get: () => "text/html; charset=utf-8" }; constructor(b: string, i?: { status?: number }) { this.body = b; this.status = i?.status ?? 200; } clone() { return this; } },
    URL,
    fetch: async (r: { url: string }) => {
      log.fetched.push(r.url);
      if (!opts.online) throw new TypeError("offline");
      if (opts.redirect) return { ok: true, redirected: true, headers: { get: () => "text/html" }, url: r.url, clone() { return this; } };
      return { ok: true, redirected: false, headers: { get: () => "text/html" }, body: "page " + r.url, url: r.url, clone() { return this; } };
    },
  };
  vm.runInNewContext(readFileSync("public/sw.js", "utf8"), ctx);
  const request = (url: string, init: { method?: string; mode?: string } = {}) => {
    let responded: Promise<unknown> | undefined;
    handlers.fetch({ request: { url: "https://app.test" + url.replace("https://app.test", ""), method: init.method ?? "GET", mode: init.mode ?? "no-cors" }, respondWith: (p: Promise<unknown>) => (responded = p) });
    return responded;
  };
  const message = async (data: unknown) => {
    let p: Promise<unknown> | undefined;
    handlers.message({ data, waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  const install = async () => {
    let p: Promise<unknown> | undefined;
    handlers.install({ waitUntil: (x: Promise<unknown>) => (p = x) });
    await p;
  };
  return { request, install, message, log, opts };
}

describe("public/sw.js", () => {
  const ID = "123e4567-e89b-12d3-a456-426614174000";

  it("keeps an open test for offline reloads, and only that page", async () => {
    const sw = load({ online: true });
    await sw.request(`/attempts/${ID}`, { mode: "navigate" });
    expect(sw.log.put).toEqual([`/attempts/${ID}`]);
    await sw.request(`/attempts/${ID}/report`, { mode: "navigate" });
    expect(sw.log.put).toHaveLength(1);
  });

  it("opens the kept test with no connection, and shows the offline page for a test it never kept", async () => {
    const sw = load({ online: true });
    await sw.install();
    await sw.request(`/attempts/${ID}`, { mode: "navigate" });
    sw.opts.online = false;
    expect(await sw.request(`/attempts/${ID}`, { mode: "navigate" })).toMatchObject({ body: `page https://app.test/attempts/${ID}` });
    const other = "223e4567-e89b-12d3-a456-426614174000";
    expect(await sw.request(`/attempts/${other}`, { mode: "navigate" })).toEqual({ body: "offline page" });
  });

  it("forgets a submitted test, and does not keep a redirect", async () => {
    const sw = load({ online: true });
    await sw.request(`/attempts/${ID}`, { mode: "navigate" });
    await sw.message({ type: "forget-attempts", id: ID });
    sw.opts.online = false;
    expect(await sw.request(`/attempts/${ID}`, { mode: "navigate" })).toMatchObject({ status: 503 });
    const again = load({ online: true, redirect: true });
    await again.request(`/attempts/${ID}`, { mode: "navigate" });
    expect(again.log.put).toEqual([]);
  });

  it("caches static files after the first use and never stores pages or data", async () => {
    const sw = load({ online: true });
    await sw.request("/_next/static/chunk.js");
    expect(sw.log.put).toEqual(["https://app.test/_next/static/chunk.js"]);
    await sw.request("/today", { mode: "navigate" });
    await sw.request("/ncert/ch1");
    expect(sw.log.put).toHaveLength(1);
  });

  it("leaves other requests to the network", () => {
    const sw = load({ online: true });
    expect(sw.request("/api/ask")).toBeUndefined();
    expect(sw.request("/auth/confirm")).toBeUndefined();
    expect(sw.request("/tests/x", { method: "POST" })).toBeUndefined();
    expect(sw.request("https://other.example/x.js")).toBeUndefined();
  });

  it("shows the offline page for a page request with no connection", async () => {
    const sw = load({ online: false });
    await sw.install();
    expect(await sw.request("/today", { mode: "navigate" })).toEqual({ body: "offline page" });
  });

  it("answers 503 text if the offline page was never cached", async () => {
    const sw = load({ online: false });
    expect(await sw.request("/today", { mode: "navigate" })).toMatchObject({ status: 503 });
  });

  it("keeps a lesson only after the student saves it, uses it offline, and drops it on sign-out", async () => {
    const sw = load({ online: true });
    await sw.install();
    await sw.request("/ncert/read/phy-ray-optics", { mode: "navigate" });
    expect(sw.log.put).toEqual([]); // just reading does not store anything
    await sw.message({ type: "save-lesson", path: "/ncert/read/phy-ray-optics" });
    expect(sw.log.put).toEqual(["/ncert/read/phy-ray-optics"]);
    sw.opts.online = false;
    expect(await sw.request("/ncert/read/phy-ray-optics", { mode: "navigate" })).toBeTruthy();
    expect(await sw.request("/ncert/read/bio-cell", { mode: "navigate" })).toEqual({ body: "offline page" });
    await sw.message({ type: "forget-attempts", id: null });
    expect(await sw.request("/ncert/read/phy-ray-optics", { mode: "navigate" })).toEqual({ body: "offline page" });
  });

  it("ignores a save-lesson message for any other page", async () => {
    const sw = load({ online: true });
    await sw.message({ type: "save-lesson", path: "/profile" });
    await sw.message({ type: "save-lesson", path: "/ncert/read/../../profile" });
    expect(sw.log.put).toEqual([]);
  });
});
