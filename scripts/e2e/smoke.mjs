// End-to-end smoke test: starts the built app (npm run build first) and checks, in a real browser, that the public
// pages render and every student page sends a signed-out visitor to the login page. Needs only the PUBLIC Supabase
// settings (NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY); never the service-role key.
//
// usage: npm run build && npm run test:e2e
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

// playwright is not a project dependency: CI installs it for this step (npm i --no-save playwright); locally a global
// install is found through NODE_PATH.
const { chromium } = createRequire(import.meta.url)("playwright");

const PORT = 3123;
const BASE = `http://127.0.0.1:${PORT}`;
const PUBLIC = [
  ["/", /NEET/i],
  ["/login", /log ?in|sign ?in|email/i],
  ["/privacy", /privacy/i],
];
const STUDENT = ["/today", "/tests", "/cards", "/ncert", "/ncert/first", "/ncert/paragraphs", "/predict", "/progress", "/plan"];

if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  console.log("skip: NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY not set");
  process.exit(0);
}
const server = spawn("npx", ["next", "start", "-p", String(PORT)], { stdio: ["ignore", "pipe", "pipe"], env: process.env, detached: true });
let log = "";
server.stdout.on("data", (d) => (log += d));
server.stderr.on("data", (d) => (log += d));
const stop = () => {
  try {
    process.kill(-server.pid, "SIGTERM"); // npx and the next server it started
  } catch {}
};

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`${BASE}/login`)).status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error("server did not start:\n" + log.slice(-2000));
}

const failures = [];
try {
  await waitUp();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const consoleErrors = [];
  page.on("pageerror", (e) => consoleErrors.push(e.message));
  for (const [path, text] of PUBLIC) {
    const res = await page.goto(BASE + path, { waitUntil: "networkidle" });
    const body = await page.textContent("body");
    if (!res || res.status() >= 400) failures.push(`${path}: HTTP ${res?.status()}`);
    else if (!text.test(body ?? "")) failures.push(`${path}: expected text ${text} not found`);
  }
  for (const path of STUDENT) {
    await page.goto(BASE + path, { waitUntil: "networkidle" });
    const url = new URL(page.url());
    if (url.pathname !== "/login") failures.push(`${path}: signed-out visitor ended on ${url.pathname}, not /login`);
  }
  const health = await fetch(`${BASE}/api/health`);
  const h = await health.json();
  if (typeof h.ok !== "boolean" || "data" in h) failures.push(`/api/health: unexpected body ${JSON.stringify(h)}`);
  if (consoleErrors.length) failures.push(`browser errors: ${consoleErrors.slice(0, 3).join(" | ")}`);
  await browser.close();
} catch (e) {
  failures.push(String(e.message ?? e));
} finally {
  stop();
}
if (failures.length) {
  console.error("E2E smoke test FAILED:\n- " + failures.join("\n- "));
  process.exit(1);
}
console.log(`E2E smoke test passed: ${PUBLIC.length} public pages, ${STUDENT.length} student pages redirect to /login, health ok`);
process.exit(0);
