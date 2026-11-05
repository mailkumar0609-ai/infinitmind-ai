// Tags every wrong option of every approved question with the slip it catches (src/lib/misconception.ts: flipped
// sign, power of ten, factor of 2, reciprocal, missed π, square, NOT / combination trap) into option_misconceptions.
// Deterministic; re-run weekly (pipeline workflow). Needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.
// usage: npx tsx scripts/learning/tag_distractors.ts [--dry-run]
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { detectMisconception } from "../../src/lib/misconception";

for (const line of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

export interface Q {
  id: string;
  stem_en: string;
  answer: string | null;
  question_options: { label: string; text_en: string }[];
}

export function tagsFor(q: Q): { question_id: string; label: string; misconception: string }[] {
  const key = q.question_options.find((o) => o.label === q.answer);
  if (!key) return [];
  return q.question_options
    .filter((o) => o.label !== q.answer)
    .map((o) => ({ o, m: detectMisconception({ stem: q.stem_en, chosenText: o.text_en, answerText: key.text_en }) }))
    .filter((x) => x.m !== null)
    .map((x) => ({ question_id: q.id, label: x.o.label, misconception: x.m! }));
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return console.log("skip: no database credentials");
  const db = createClient(url, key, { auth: { persistSession: false } });
  const rows: ReturnType<typeof tagsFor> = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("questions")
      .select("id, stem_en, answer, question_options(label, text_en)")
      .eq("status", "approved")
      .in("answer", ["A", "B", "C", "D"])
      .order("id")
      .range(from, from + 999);
    if (error) throw error;
    for (const q of (data ?? []) as Q[]) rows.push(...tagsFor(q));
    if (!data || data.length < 1000) break;
  }
  const counts = rows.reduce<Record<string, number>>((m, r) => ((m[r.misconception] = (m[r.misconception] ?? 0) + 1), m), {});
  console.log(JSON.stringify({ tagged: rows.length, counts }));
  if (process.argv.includes("--dry-run")) return;
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await db.from("option_misconceptions").upsert(rows.slice(i, i + 1000));
    if (error) throw error;
  }
}

if (process.argv[1]?.endsWith("tag_distractors.ts")) main().catch((e) => (console.error(e), process.exit(1)));
