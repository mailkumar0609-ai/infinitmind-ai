// Load NCERT passages, question→passage links, NCERT lines, question→line links, line cards and the line
// reading order into Supabase.
// Reads data/processed/ncert_chunks.jsonl and question_chunks.jsonl (from scripts/data/ncert_chunks.py)
// and the Supabase URL + service-role key from .env.local. Safe to re-run: passages are upserted,
// automatic links are replaced, links set by a human (linked_by = 'human') are kept.
//
// usage:  npm run db:load-ncert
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

// Never publish data from a pipeline run that failed its checks (scripts/pipeline/run_pipeline.py).
if (existsSync("data/processed/pipeline_report.json")) {
  const report = JSON.parse(readFileSync("data/processed/pipeline_report.json", "utf8"));
  if (!report.ok) {
    console.error(`Pipeline report is not ok (${report.error ?? "unknown"}). Nothing loaded.`);
    await db.from("agent_runs").insert({ job: "pipeline-ncert", ok: false, finished_at: new Date().toISOString(), error: `refused: ${report.error ?? "report not ok"}` });
    process.exit(1);
  }
}
const startedAt = new Date().toISOString();

const readJsonl = (p) =>
  readFileSync(p, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));

async function inBatches(rows, size, fn) {
  for (let i = 0; i < rows.length; i += size) {
    const { error } = await fn(rows.slice(i, i + size));
    if (error) throw new Error(error.message);
    process.stdout.write(`\r  ${Math.min(i + size, rows.length)} / ${rows.length}`);
  }
  process.stdout.write("\n");
}

const chunks = readJsonl("data/processed/ncert_chunks.jsonl").map((c) => ({
  id: c.id,
  chapter_id: c.chapter_id,
  language: "en",
  section_id: c.section_id,
  seq: c.seq,
  heading: c.heading,
  content: c.content,
  word_count: c.words,
}));
const links = readJsonl("data/processed/question_chunks.jsonl");

console.log(`NCERT passages: ${chunks.length}`);
await inBatches(chunks, 200, (b) => db.from("ncert_chunks").upsert(b, { onConflict: "id" }));

console.log("Removing old automatic links");
{
  const { error } = await db.from("question_chunks").delete().eq("linked_by", "auto");
  if (error) throw new Error(error.message);
}

// Only link questions that exist in the database (approved or not).
const ids = [...new Set(links.map((l) => l.question_id))];
const known = new Set();
for (let i = 0; i < ids.length; i += 150) {
  const { data, error } = await db.from("questions").select("id").in("id", ids.slice(i, i + 150));
  if (error) throw new Error(error.message);
  for (const r of data) known.add(r.id);
}
const rows = links
  .filter((l) => known.has(l.question_id))
  .map((l) => ({ question_id: l.question_id, chunk_id: l.chunk_id, rank: l.rank, score: l.score, linked_by: "auto" }));
console.log(`Question → passage links: ${rows.length} (skipped ${links.length - rows.length} for unknown questions)`);
await inBatches(rows, 500, (b) => db.from("question_chunks").upsert(b, { onConflict: "question_id,chunk_id", ignoreDuplicates: true }));

// ── NCERT lines (S: line-level mastery) ─────────────────────────────────────
if (existsSync("data/processed/ncert_lines.jsonl")) {
  const lines = readJsonl("data/processed/ncert_lines.jsonl").map((l) => ({
    id: l.id,
    chunk_id: l.chunk_id,
    section_id: l.section_id,
    chapter_id: l.chapter_id,
    seq: l.seq,
    text: l.text,
    tier: l.tier,
    asked: l.asked,
    last_asked: l.last_asked ?? null,
  }));
  console.log(`NCERT lines: ${lines.length}`);
  await inBatches(lines, 500, (b) => db.from("ncert_lines").upsert(b, { onConflict: "id" }));

  console.log("Replacing automatic question → line links");
  {
    const { error } = await db.from("question_lines").delete().eq("linked_by", "auto");
    if (error) throw new Error(error.message);
  }
  const qlines = readJsonl("data/processed/question_lines.jsonl")
    .filter((l) => known.has(l.question_id))
    .map((l) => ({ question_id: l.question_id, line_id: l.line_id, score: l.score, linked_by: "auto" }));
  await inBatches(qlines, 500, (b) => db.from("question_lines").upsert(b, { onConflict: "question_id,line_id", ignoreDuplicates: true }));

  // New cards are added as drafts; cards already there keep their approve / reject decision (status is never sent).
  // The pre-check (check_ok / checked_by / check_note) is refreshed on every card in the file.
  const cards = readJsonl("data/processed/line_cards.jsonl").map((c) => ({
    line_id: c.line_id,
    prompt: c.prompt,
    answer: c.answer,
    source: "auto",
    check_ok: c.check_ok ?? null,
    checked_by: c.checked_by ?? null,
    check_note: c.check_note ?? null,
  }));
  console.log(`Line cards (drafts for review): ${cards.length}`);
  await inBatches(cards, 500, (b) => db.from("line_cards").upsert(b, { onConflict: "line_id,prompt" }));

  // Approved / rejected cards not in the file: copy the check result from line_card_reviews.json (advice only;
  // a human decides). Then remove old automatic drafts that nobody reviewed and that the check did not pass.
  if (existsSync("data/processed/line_card_reviews.json")) {
    const rev = JSON.parse(readFileSync("data/processed/line_card_reviews.json", "utf8"));
    const { data: reviewed, error } = await db.from("line_cards").select("id, line_id, answer").neq("status", "draft");
    if (error) throw new Error(error.message);
    let flagged = 0;
    for (const c of reviewed ?? []) {
      const r = rev.cards?.[c.line_id];
      if (!r || r.for_answer !== c.answer) continue;
      const ok = r.verdict === "ok";
      if (!ok) flagged++;
      const { error: e } = await db
        .from("line_cards")
        .update({ check_ok: ok, checked_by: rev.by, check_note: ok ? null : r.verdict === "fix" ? `weak blank; a better card uses "${r.answer}"` : r.note })
        .eq("id", c.id);
      if (e) throw new Error(e.message);
    }
    console.log(`Reviewed cards flagged by the check: ${flagged}`);
    // Automatic approval (CLAUDE.md rule 4, founder decision 2026-10-22): flagged live cards are withdrawn, checked
    // drafts go live. Cards withdrawn after student reports (withdrawn_at set) are never re-approved here.
    const now = new Date().toISOString();
    {
      const { count, error: w } = await db
        .from("line_cards")
        .update({ status: "draft", withdrawn_reason: "failed the card check", withdrawn_at: now }, { count: "exact" })
        .eq("status", "approved")
        .eq("check_ok", false);
      if (w) throw new Error(w.message);
      console.log(`Live cards withdrawn (failed the check): ${count ?? 0}`);
    }
    {
      const { count, error: a } = await db
        .from("line_cards")
        .update({ status: "approved", auto_approved: true, reviewed_by: null, reviewed_at: now }, { count: "exact" })
        .eq("status", "draft")
        .eq("check_ok", true)
        .is("withdrawn_at", null);
      if (a) throw new Error(a.message);
      console.log(`Checked cards approved automatically: ${count ?? 0}`);
    }
    const { count, error: d } = await db
      .from("line_cards")
      .delete({ count: "exact" })
      .eq("status", "draft")
      .eq("source", "auto")
      .is("withdrawn_at", null) // withdrawn cards stay, as a record of what was taken back and why
      .or("check_ok.is.null,check_ok.eq.false");
    if (d) throw new Error(d.message);
    console.log(`Old unchecked drafts removed: ${count ?? 0}`);
  }
  const { count: lc } = await db.from("ncert_lines").select("id", { count: "exact", head: true });
  console.log(`ncert_lines in the database: ${lc}`);
}

const { count } = await db.from("ncert_chunks").select("id", { count: "exact", head: true });
console.log(`Done. ncert_chunks in the database: ${count}`);
await db.from("agent_runs").insert({ job: "pipeline-ncert", started_at: startedAt, finished_at: new Date().toISOString(), ok: true, summary: { ncert_chunks: count } });
console.log("Next: npm run db:load-forecasts (reading order and forecasts).");
