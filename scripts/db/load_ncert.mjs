// Load NCERT passages, question→passage links, NCERT lines, question→line links, line cards and the line
// reading order into Supabase.
// Reads data/processed/ncert_chunks.jsonl and question_chunks.jsonl (from scripts/data/ncert_chunks.py)
// and the Supabase URL + service-role key from .env.local. Safe to re-run: passages are upserted,
// automatic links are replaced, links set by a human (linked_by = 'human') are kept.
//
// Physics + Chemistry (full NEET, founder decision 2026-10-24): chapters and concepts (curriculum_pc.json), NCERT
// sections, passages and lines (ncert_sections_pc / ncert_chunks_pc / ncert_lines_pc.jsonl), question → line links
// (question_lines_pc.jsonl) and the checked chapter / concept / section tag of every Physics and Chemistry question
// and of the NEET 2026 Biology paper. Run npm run db:load-physics-chemistry first so the questions exist.
// Physics/Chemistry line cards are not loaded yet: every card needs the card check first (line_card_reviews.json),
// and unchecked drafts are removed below.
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

// ── Physics + Chemistry curriculum and NCERT sections (before passages, which refer to them) ─────────────────
const PC = existsSync("data/processed/curriculum_pc.json");
if (PC) {
  const cur = JSON.parse(readFileSync("data/processed/curriculum_pc.json", "utf8"));
  console.log(`Physics + Chemistry chapters ${cur.chapters.length}, concepts ${cur.concepts.length}`);
  await inBatches(cur.chapters, 200, (b) => db.from("chapters").upsert(b, { onConflict: "id" }));
  await inBatches(cur.concepts, 200, (b) => db.from("concepts").upsert(b, { onConflict: "id" }));
  // Same rule as Biology: heading-only sections (< 30 words) are not loaded.
  // + NCERT Exemplar text for the two syllabus chapters missing from the books (scripts/data/exemplar_sections_pc.py)
  const extra = existsSync("data/processed/ncert_sections_extra_pc.jsonl") ? readJsonl("data/processed/ncert_sections_extra_pc.jsonl") : [];
  const secs = [...readJsonl("data/processed/ncert_sections_pc.jsonl"), ...extra]
    .filter((s) => s.words >= 30)
    .map((s) => ({ id: s.id, chapter_id: s.chapter_id, section_no: s.number, title_en: s.title, word_count: s.words }));
  console.log(`Physics + Chemistry NCERT sections: ${secs.length}`);
  await inBatches(secs, 200, (b) => db.from("ncert_sections").upsert(b, { onConflict: "id" }));
}
const pcFile = (name) => (PC && existsSync(`data/processed/${name}`) ? readJsonl(`data/processed/${name}`) : []);

const chunks = [...readJsonl("data/processed/ncert_chunks.jsonl"), ...pcFile("ncert_chunks_pc.jsonl")].map((c) => ({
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
  const lines = [...readJsonl("data/processed/ncert_lines.jsonl"), ...pcFile("ncert_lines_pc.jsonl")].map((l) => ({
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

  // Physics / Chemistry lines are rebuilt from the PDFs; a line id that is no longer in the file is stale text (e.g. the
  // shifted-font lines of Chemistry 11 units 4 and 8 before the fix) and is removed with its forecasts and links.
  if (PC) {
    const want = new Set(lines.map((l) => l.id));
    const stale = [];
    for (const pre of ["phy", "che"]) {
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("ncert_lines").select("id").like("chapter_id", `${pre}%`).order("id").range(from, from + 999);
        if (error) throw new Error(error.message);
        for (const r of data) if (!want.has(r.id)) stale.push(r.id);
        if (data.length < 1000) break;
      }
    }
    console.log(`Stale Physics/Chemistry lines removed: ${stale.length}`);
    await inBatches(stale, 200, (b) => db.from("ncert_lines").delete().in("id", b));
  }

  console.log("Replacing automatic question → line links");
  {
    const { error } = await db.from("question_lines").delete().eq("linked_by", "auto");
    if (error) throw new Error(error.message);
  }
  // Physics / Chemistry / NEET 2026 questions are not in question_chunks, so look them up too.
  const pcLinks = pcFile("question_lines_pc.jsonl");
  {
    const more = [...new Set(pcLinks.map((l) => l.question_id))].filter((id) => !known.has(id));
    for (let i = 0; i < more.length; i += 150) {
      const { data, error } = await db.from("questions").select("id").in("id", more.slice(i, i + 150));
      if (error) throw new Error(error.message);
      for (const r of data) known.add(r.id);
    }
  }
  const qlines = [...readJsonl("data/processed/question_lines.jsonl"), ...pcLinks]
    .filter((l) => known.has(l.question_id))
    .map((l) => ({ question_id: l.question_id, line_id: l.line_id, score: l.score, linked_by: "auto" }));
  await inBatches(qlines, 500, (b) => db.from("question_lines").upsert(b, { onConflict: "question_id,line_id", ignoreDuplicates: true }));

  // New cards are added as drafts; cards already there keep their approve / reject decision (status is never sent).
  // The pre-check (check_ok / checked_by / check_note) is refreshed on every card in the file.
  const cards = [...readJsonl("data/processed/line_cards.jsonl"), ...pcFile("line_cards_pc.jsonl")].map((c) => ({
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
  // ── NCERT Exemplar bank (official NCERT questions and answers; practice only, never used by forecasts) ──────
  // New questions arrive as drafts and are then approved; questions withdrawn after student reports stay withdrawn;
  // questions no longer in the bank (dropped by a later review) are rejected. Status is never sent in the upsert.
  if (existsSync("data/processed/exemplar_bank.jsonl")) {
    const bank = readJsonl("data/processed/exemplar_bank.jsonl");
    const { data: chs, error: ce } = await db.from("chapters").select("id, subject_id");
    if (ce) throw new Error(ce.message);
    const subjectOf = new Map((chs ?? []).map((c) => [c.id, c.subject_id]));
    const qs = bank
      .filter((b) => subjectOf.has(b.chapter_id))
      .map((b) => ({
        id: b.id,
        source: "exemplar",
        q_no: b.q_no,
        subject_id: subjectOf.get(b.chapter_id),
        chapter_id: b.chapter_id,
        stem_en: b.stem,
        style: b.style,
        answer: b.answer,
        answer_source: "NCERT Exemplar official answers",
        key_status: "official",
        ncert_ref: b.ref,
      }));
    console.log(`Exemplar questions: ${qs.length}`);
    await inBatches(qs, 200, (b) => db.from("questions").upsert(b, { onConflict: "id" }));
    const opts = bank
      .filter((b) => subjectOf.has(b.chapter_id))
      .flatMap((b) => Object.entries(b.options).map(([label, text]) => ({ question_id: b.id, label, text_en: text })));
    await inBatches(opts, 500, (b) => db.from("question_options").upsert(b, { onConflict: "question_id,label" }));
    const exLines = bank
      .filter((b) => b.line_id && subjectOf.has(b.chapter_id))
      .map((b) => ({ question_id: b.id, line_id: b.line_id, score: b.score, linked_by: "auto" }));
    await inBatches(exLines, 500, (b) => db.from("question_lines").upsert(b, { onConflict: "question_id,line_id", ignoreDuplicates: true }));
    const ids = qs.map((q) => q.id);
    const { count: approved, error: ae } = await db
      .from("questions")
      .update({ status: "approved", needs_review: false }, { count: "exact" })
      .eq("source", "exemplar")
      .eq("status", "draft")
      .is("withdrawn_at", null)
      .in("id", ids);
    if (ae) throw new Error(ae.message);
    const { data: live, error: le } = await db.from("questions").select("id").eq("source", "exemplar").neq("status", "rejected");
    if (le) throw new Error(le.message);
    const keep = new Set(ids);
    const gone = (live ?? []).map((r) => r.id).filter((id) => !keep.has(id));
    if (gone.length) {
      const { error: re } = await db.from("questions").update({ status: "rejected", review_reason: "dropped from the Exemplar bank" }).in("id", gone);
      if (re) throw new Error(re.message);
    }
    console.log(`Exemplar: ${approved ?? 0} newly approved, ${gone.length} rejected, ${exLines.length} line links`);
  }

  const { count: lc } = await db.from("ncert_lines").select("id", { count: "exact", head: true });
  console.log(`ncert_lines in the database: ${lc}`);
}

// ── Checked tags: Physics + Chemistry questions and the NEET 2026 Biology paper ─────────────────────────────
// questions.chapter_id, the main concept (question_concepts, weight 1) and the NCERT section (question_sections).
if (PC) {
  const tags = [
    ...pcFile("pc_tags.jsonl"),
    ...readJsonl("data/processed/biology_tags_2026.jsonl").filter((t) => t.id.startsWith("2026_NEET_main_EG_")),
  ];
  const secOf = new Map(
    [...pcFile("question_sections_pc.jsonl"), ...readJsonl("data/processed/question_sections.jsonl")]
      .filter((r) => r.section_id)
      .map((r) => [r.id, r.section_id]),
  );
  const exist = new Set();
  const ids = tags.map((t) => t.id);
  for (let i = 0; i < ids.length; i += 150) {
    const { data, error } = await db.from("questions").select("id").in("id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
    for (const r of data) exist.add(r.id);
  }
  const mine = tags.filter((t) => exist.has(t.id));
  const byChapter = new Map();
  for (const t of mine) byChapter.set(t.chapter_id, [...(byChapter.get(t.chapter_id) ?? []), t.id]);
  for (const [chapter, qids] of byChapter) {
    for (let i = 0; i < qids.length; i += 150) {
      const { error } = await db.from("questions").update({ chapter_id: chapter }).in("id", qids.slice(i, i + 150));
      if (error) throw new Error(error.message);
    }
  }
  // A re-tag replaces the question's old automatic concept / section rows.
  for (let i = 0; i < mine.length; i += 150) {
    const part = mine.slice(i, i + 150).map((t) => t.id);
    const { error: e1 } = await db.from("question_concepts").delete().in("question_id", part).eq("tagged_by", "llm");
    if (e1) throw new Error(e1.message);
    const { error: e2 } = await db.from("question_sections").delete().in("question_id", part).eq("mapped_by", "auto");
    if (e2) throw new Error(e2.message);
  }
  const qc = mine.map((t) => ({ question_id: t.id, concept_id: t.concepts[0][0], weight: 1, tagged_by: "llm", verified: false }));
  await inBatches(qc, 500, (b) => db.from("question_concepts").upsert(b, { onConflict: "question_id,concept_id", ignoreDuplicates: true }));
  const { data: secRows } = await db.from("ncert_sections").select("id").like("id", "%-s%").limit(5000);
  const knownSec = new Set((secRows ?? []).map((r) => r.id));
  const qs = mine
    .filter((t) => knownSec.has(secOf.get(t.id)))
    .map((t) => ({ question_id: t.id, section_id: secOf.get(t.id), mapped_by: "auto" }));
  await inBatches(qs, 500, (b) => db.from("question_sections").upsert(b, { onConflict: "question_id,section_id", ignoreDuplicates: true }));
  console.log(`Tags: ${mine.length} questions in ${byChapter.size} chapters, ${qs.length} with an NCERT section`);
}

const { count } = await db.from("ncert_chunks").select("id", { count: "exact", head: true });
console.log(`Done. ncert_chunks in the database: ${count}`);
await db.from("agent_runs").insert({ job: "pipeline-ncert", started_at: startedAt, finished_at: new Date().toISOString(), ok: true, summary: { ncert_chunks: count } });
console.log("Next: npm run db:load-forecasts (reading order and forecasts).");
