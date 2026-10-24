// Load past-paper questions that must stay hidden into Supabase, as DRAFTS only:
//   physics_2007_2025.jsonl, chemistry_2007_2025.jsonl   (scripts/extract/physics_chemistry.py)
//   physics_chemistry_examgoal.jsonl                     AIPMT 1988–2006 + NEET 2026 + 2026 re-exam (examgoal_papers.py)
//   biology_2026_main.jsonl                              NEET 2026 Biology, waiting for topic tags and a key check
// Reads the Supabase URL + service-role key from the environment or .env.local.
//
// CLAUDE.md rule 1: there are no Physics/Chemistry screens yet, and the text of many questions is damaged
// (formulas lost in extraction; see review_reason). So new questions are inserted as 'draft' and the status of a
// question that is already in the database is never sent, so a later approval is never undone by a re-run.
// Safe to re-run.
//
// usage:  npm run db:load-physics-chemistry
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

const FILES = [
  "data/processed/physics_2007_2025.jsonl",
  "data/processed/chemistry_2007_2025.jsonl",
  "data/processed/physics_chemistry_examgoal.jsonl",
  "data/processed/biology_2026_main.jsonl",
];
const rows = FILES.filter(existsSync).flatMap((p) =>
  readFileSync(p, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l)),
);
for (const r of rows) {
  if (!["physics", "chemistry", "botany", "zoology"].includes(r.subject)) throw new Error(`${r.id}: unknown subject ${r.subject}`);
  if (r.status !== "draft") throw new Error(`${r.id}: this loader only adds drafts`);
  if (r.source !== "pyq") throw new Error(`${r.id}: only past-paper questions are loaded here`);
}
console.log(`Draft past-paper questions in the files: ${rows.length}`);

async function inBatches(list, size, fn) {
  for (let i = 0; i < list.length; i += size) {
    const { error } = await fn(list.slice(i, i + size));
    if (error) throw new Error(error.message);
  }
}

const paperId = (r) => r.id.replace(/_q\d+$/, "");
const papers = [...new Map(rows.map((r) => [paperId(r), r])).values()].map((r) => ({
  id: paperId(r),
  year: r.year,
  exam: r.exam,
  paper: r.paper,
  set_code: r.set_code ?? null,
  languages: ["en"],
  source_file: r.source_file,
}));
await inBatches(papers, 100, (b) => db.from("papers").upsert(b, { onConflict: "id", ignoreDuplicates: true }));

const existing = new Set();
const ids = rows.map((r) => r.id);
for (let i = 0; i < ids.length; i += 200) {
  const { data, error } = await db.from("questions").select("id").in("id", ids.slice(i, i + 200));
  if (error) throw new Error(error.message);
  for (const q of data) existing.add(q.id);
}
const toQuestion = (r) => ({
  id: r.id,
  source: "pyq",
  paper_id: paperId(r),
  q_no: r.q_no,
  section: r.section,
  subject_id: r.subject,
  stem_en: r.stem_en,
  style: r.style,
  answer: r.answer,
  answer_source: r.answer_source,
  has_diagram: r.has_diagram,
  needs_review: r.needs_review,
  review_reason: r.review_reason,
  extraction_confidence: r.extraction_confidence,
});
const fresh = rows.filter((r) => !existing.has(r.id)).map((r) => ({ ...toQuestion(r), status: "draft" }));
const known = rows.filter((r) => existing.has(r.id)).map(toQuestion);
await inBatches(fresh, 200, (b) => db.from("questions").insert(b));
await inBatches(known, 200, (b) => db.from("questions").upsert(b, { onConflict: "id" }));
const options = rows.flatMap((r) => ["A", "B", "C", "D"].map((label) => ({ question_id: r.id, label, text_en: r.options_en[label] })));
await inBatches(options, 500, (b) => db.from("question_options").upsert(b, { onConflict: "question_id,label" }));

const { count } = await db.from("questions").select("id", { count: "exact", head: true }).in("subject_id", ["physics", "chemistry"]);
const { count: live } = await db.from("questions").select("id", { count: "exact", head: true }).in("subject_id", ["physics", "chemistry"]).eq("status", "approved");
console.log(`Added ${fresh.length}, updated ${known.length}. Physics + Chemistry in the database: ${count} (live: ${live ?? 0}).`);
