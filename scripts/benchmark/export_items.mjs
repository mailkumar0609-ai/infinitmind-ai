// Writes the benchmark items to data/private/benchmark_items.jsonl (never committed).
// Items: approved past-paper and exemplar questions with a key, four text options, no figure, one correct answer.
// Run: node scripts/benchmark/export_items.mjs   (needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

if (existsSync(".env.local")) {
  for (const line of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

const qs = [];
for (let from = 0; ; from += 1000) {
  const { data, error } = await db
    .from("questions")
    .select("id, subject_id, stem_en, answer")
    .eq("status", "approved")
    .in("source", ["pyq", "exemplar"])
    .in("answer", ["A", "B", "C", "D"])
    .eq("has_diagram", false)
    .order("id")
    .range(from, from + 999);
  if (error) throw new Error(error.message);
  qs.push(...data);
  if (data.length < 1000) break;
}
const opts = new Map();
for (let i = 0; i < qs.length; i += 200) {
  const ids = qs.slice(i, i + 200).map((q) => q.id);
  const { data, error } = await db.from("question_options").select("question_id, label, text_en").in("question_id", ids);
  if (error) throw new Error(error.message);
  for (const o of data) {
    if (!opts.has(o.question_id)) opts.set(o.question_id, {});
    opts.get(o.question_id)[o.label] = o.text_en;
  }
}
const lines = [];
for (const q of qs) {
  const o = opts.get(q.id);
  if (!o || !["A", "B", "C", "D"].every((l) => o[l] && o[l].trim())) continue;
  lines.push(JSON.stringify({ id: q.id, subject: q.subject_id, stem: q.stem_en, options: o, answer: q.answer }));
}
mkdirSync("data/private", { recursive: true });
writeFileSync("data/private/benchmark_items.jsonl", lines.join("\n") + "\n");
console.log(`Wrote ${lines.length} items (of ${qs.length} questions) to data/private/benchmark_items.jsonl`);
