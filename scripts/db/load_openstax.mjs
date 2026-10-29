// Load the OpenStax depth passages (data/processed/openstax_passages.jsonl, from scripts/data/openstax.py) into
// depth_passages (migration 0029). Founder decision 2026-10-29 (CLAUDE.md rule 6): every row keeps its credit line.
// Replaces all OpenStax rows each run. Reads the Supabase URL + service-role key from the environment or .env.local.
//
// usage:  npm run db:load-openstax
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnv(".env.local");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const rows = readFileSync("data/processed/openstax_passages.jsonl", "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const { data: chapters, error: ce } = await db.from("chapters").select("id");
if (ce) throw ce;
const known = new Set(chapters.map((c) => c.id));
const seq = new Map();
const out = rows
  .filter((r) => r.chapter_id && known.has(r.chapter_id) && r.credit)
  .map((r) => {
    const n = (seq.get(r.chapter_id) ?? 0) + 1;
    seq.set(r.chapter_id, n);
    return {
      id: r.id, source: "openstax", subject_group: r.subject, chapter_id: r.chapter_id, book: r.book, section: r.section,
      seq: n, content: r.text, url: r.url, credit: r.credit, match_score: r.sim,
    };
  });

const { error: de } = await db.from("depth_passages").delete().eq("source", "openstax");
if (de) throw de;
for (let i = 0; i < out.length; i += 500) {
  const { error } = await db.from("depth_passages").insert(out.slice(i, i + 500));
  if (error) throw error;
}
console.log(JSON.stringify({ loaded: out.length, chapters: seq.size, skipped: rows.length - out.length }));
