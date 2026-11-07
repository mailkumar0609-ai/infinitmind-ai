// Exports the AI-chosen question -> NCERT line links (app night job, linked_by 'ai') to
// data/processed/question_lines_ai.jsonl, so the weekly pipeline's line tiers and forecasts count them
// (scripts/data/ai_links.py). Without database keys the file is left as it is.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

for (const f of [".env.local"]) {
  if (!existsSync(f)) continue;
  for (const line of readFileSync(f, "utf8").split("\n")) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.log("export_ai_links: no database keys, keeping the existing file");
  process.exit(0);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const rows = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db.from("question_lines").select("question_id, line_id").eq("linked_by", "ai").order("question_id").order("line_id").range(from, from + 999);
  if (error) throw new Error(error.message);
  rows.push(...data);
  if (data.length < 1000) break;
}
writeFileSync("data/processed/question_lines_ai.jsonl", rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""));
console.log(`export_ai_links: ${rows.length} links`);
