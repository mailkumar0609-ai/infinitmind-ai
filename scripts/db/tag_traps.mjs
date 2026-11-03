// Trap tags for every question in the database (new imports included): 'negative' (NOT / except / incorrect …) and
// 'combination' (correct or incorrect combination of statements). Same patterns as src/lib/questionTags.ts and
// migration 0034: keep them in step (src/lib/questionTags.test.ts checks that they match).
// Run after any question load: npm run db:tag-traps. Adds tags only; never removes one.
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
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });

export const NEGATIVE =
  /\b(except|incorrect|false|wrong)\b|\b(is|are|was|were|does|do|did)\s+not\b|\bnot\s+(correct|true|applicable|involved|a\s+feature)\b/i;
export const COMBINATION = /\b(correct|incorrect)\s+(combination|answer\s+pair)\b|\bmatch(ing)?\s+(correctly|the\s+following)\b/i;

export function trapTagsFor(stem) {
  const out = [];
  if (NEGATIVE.test(stem)) out.push("negative");
  if (COMBINATION.test(stem)) out.push("combination");
  return out;
}

async function main() {
  let from = 0;
  const rows = [];
  for (;;) {
    const { data, error } = await db.from("questions").select("id, stem_en").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
    from += 1000;
  }
  const tags = rows.flatMap((r) => trapTagsFor(r.stem_en ?? "").map((tag) => ({ question_id: r.id, tag })));
  for (let i = 0; i < tags.length; i += 500) {
    const { error } = await db.from("question_tags").upsert(tags.slice(i, i + 500), { onConflict: "question_id,tag", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  }
  const neg = tags.filter((t) => t.tag === "negative").length;
  const comb = tags.filter((t) => t.tag === "combination").length;
  console.log(`Questions checked: ${rows.length}. Tags: ${neg} negative, ${comb} combination.`);
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
