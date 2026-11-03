// Load the Physics + Chemistry past-paper questions and the NEET 2026 Biology paper into Supabase:
//   physics_2007_2025.jsonl, chemistry_2007_2025.jsonl   (scripts/extract/physics_chemistry.py)
//   physics_chemistry_examgoal.jsonl                     AIPMT 1988–2006 + NEET 2026 + 2026 re-exam (examgoal_papers.py)
//   biology_2026_main.jsonl                              NEET 2026 Biology (examgoal_papers.py)
// Reads the Supabase URL + service-role key from the environment or .env.local.
//
// CLAUDE.md rule 1 (founder decision 2026-10-24, full NEET): every question is inserted as 'draft'. Then the clean
// ones go live: an answer, and no flag in review_reason apart from the ExamGOAL numbering note and the note that the
// text was checked twice against the page image (scripts/data/apply_pc_checks.py, founder decision 2026-10-25): no
// damaged formula, no missing figure (a stored figure is fine), no typed formula still to be checked. A live question whose file
// row is no longer clean (a later check flagged it) goes back to draft. Questions withdrawn by hand
// (withdrawn_at set) are never re-approved. The NEET 2026 key is the ExamGOAL key (founder decision 2026-10-24).
// Topic tags and NCERT links are loaded by npm run db:load-ncert (run it after this). Safe to re-run.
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
  diagram_path: r.diagram_path ?? null,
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

// ── Go live: clean imports only (rule 1) ────────────────────────────────────────────────────────────────────
const flagsOf = (r) =>
  (r.review_reason ?? "")
    .split(";")
    .map((x) => x.trim())
    .filter((x) => x && !x.startsWith("numbered as in the ExamGOAL") && !x.startsWith("text checked twice against the page image"));
// A figure question is clean once its figure is stored (diagram_path, an image under public/).
const isClean = (r) => Boolean(r.answer) && (!r.has_diagram || Boolean(r.diagram_path)) && flagsOf(r).length === 0;
const clean = rows.filter(isClean).map((r) => r.id);
const flagged = rows.filter((r) => !isClean(r)).map((r) => r.id);
let approvedNow = 0;
let unpublished = 0;
for (let i = 0; i < clean.length; i += 200) {
  const { count: c, error } = await db
    .from("questions")
    .update({ status: "approved", needs_review: false, auto_approved: true }, { count: "exact" })
    .in("id", clean.slice(i, i + 200))
    .eq("status", "draft")
    .is("withdrawn_at", null);
  if (error) throw new Error(error.message);
  approvedNow += c ?? 0;
}
for (let i = 0; i < flagged.length; i += 200) {
  const { count: c, error } = await db
    .from("questions")
    .update({ status: "draft", needs_review: true }, { count: "exact" })
    .in("id", flagged.slice(i, i + 200))
    .eq("status", "approved");
  if (error) throw new Error(error.message);
  unpublished += c ?? 0;
}
console.log(`Clean in the files: ${clean.length} (newly live ${approvedNow}); flagged, kept draft: ${flagged.length} (taken back ${unpublished}).`);

const { count } = await db.from("questions").select("id", { count: "exact", head: true }).in("subject_id", ["physics", "chemistry"]);
const { count: live } = await db.from("questions").select("id", { count: "exact", head: true }).in("subject_id", ["physics", "chemistry"]).eq("status", "approved");
console.log(`Added ${fresh.length}, updated ${known.length}. Physics + Chemistry in the database: ${count} (live: ${live ?? 0}).`);

// Trap tags for the new rows (same rules as the app): run the tagger after the load.
await import("./tag_traps.mjs").catch((e) => console.error("Trap tagging skipped:", e.message));
