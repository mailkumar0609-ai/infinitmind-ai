// Edge Function `embed`: text → 384-number vectors with Supabase's built-in gte-small model (no outside API key).
//
// POST {"texts": ["…", …]}           query embeddings (≤ 4 texts, ≤ 2,000 characters each). Service role only:
//                                    the Next.js server calls it (src/lib/llm.ts → embedTexts); browsers never do. The
//                                    database may too, with the Vault backfill secret (search calibration).
// POST {"mode":"backfill","limit":n,"part":k,"parts":m}  embed up to n (≤ 6) NCERT passages of slice k of m that have
//                                    no (or an outdated) embedding. Called by pg_cron (migrations 0026, 0027) with the Vault secret in the x-backfill-secret header.
// Deployed with verify_jwt on, so every call needs a valid project JWT; the checks below decide what it may do.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// provided by the Supabase Edge Runtime
declare const Supabase: {
  ai: { Session: new (model: string) => { run(input: string, opts: { mean_pool: boolean; normalize: boolean }): Promise<unknown> } };
};
const session = new Supabase.ai.Session("gte-small");
const MAX_CHARS = 2000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function bearer(req: Request): string {
  return (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
}

function roleOf(token: string): string | null {
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const pad = part.length % 4 ? "=".repeat(4 - (part.length % 4)) : "";
    return JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/") + pad)).role ?? null;
  } catch {
    return null;
  }
}

async function embed(text: string): Promise<number[]> {
  const out = await session.run(text.slice(0, MAX_CHARS), { mean_pool: true, normalize: true });
  return Array.from(out as ArrayLike<number>);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: { texts?: unknown; mode?: string; limit?: number; part?: number; parts?: number };
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", serviceKey, { auth: { persistSession: false } });

  if (body.mode === "backfill") {
    const { data: ok } = await db.rpc("embed_backfill_secret_ok", { p: req.headers.get("x-backfill-secret") ?? "" });
    if (ok !== true) return json({ error: "forbidden" }, 403);
    // ~7 passages fit in one call's compute limit; pg_cron runs 10 slices in parallel instead (migration 0027)
    const limit = Math.min(Math.max(Math.trunc(Number(body.limit) || 5), 1), 6);
    const parts = Math.min(Math.max(Math.trunc(Number(body.parts) || 1), 1), 50);
    const part = Math.min(Math.max(Math.trunc(Number(body.part) || 0), 0), parts - 1);
    const { data: rows, error } = await db.rpc("chunks_to_embed", { p_limit: limit, p_part: part, p_parts: parts });
    if (error) return json({ error: error.message }, 500);
    let done = 0;
    for (const r of (rows ?? []) as { id: string; heading: string | null; content: string; hash: string }[]) {
      const vector = await embed(`${r.heading ?? ""}\n${r.content}`);
      const { error: e } = await db.from("ncert_chunks").update({ embedding: JSON.stringify(vector), embedded_hash: r.hash }).eq("id", r.id);
      if (e) return json({ error: e.message, done }, 500);
      done++;
    }
    return json({ done });
  }

  const token = bearer(req);
  const service = Boolean(token) && (token === serviceKey || roleOf(token) === "service_role");
  // the database itself (holder of the Vault backfill secret) may also embed queries, e.g. to calibrate search
  const secret = req.headers.get("x-backfill-secret");
  const dbOk = !service && secret ? (await db.rpc("embed_backfill_secret_ok", { p: secret })).data === true : false;
  if (!service && !dbOk) return json({ error: "forbidden" }, 403);
  const texts = Array.isArray(body.texts) ? body.texts.filter((t): t is string => typeof t === "string" && t.trim() !== "").slice(0, 4) : [];
  if (texts.length === 0) return json({ error: "texts required" }, 400);
  const embeddings: number[][] = [];
  for (const t of texts) embeddings.push(await embed(t));
  return json({ embeddings });
});
