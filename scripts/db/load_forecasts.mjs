// Publish the forecasts chosen by the data pipeline (scripts/pipeline/run_pipeline.py) and switch the app to them.
// Reads data/processed/pipeline_report.json and refuses to run unless it says ok. For each kind (concept, section,
// line, paragraph — once for Biology and once each for Physics and Chemistry): replaces that model's rows for its target year,
// then points active_models at it (kinds concept / section / line for Biology, concept_physics … line_chemistry for
// the other subjects, migration 0022), so pages and agents use the new model with no code change. A model whose rows did not change is skipped. Every run is logged in agent_runs.
// Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (.env.local, or the environment in GitHub Actions).
//
// usage:  npm run db:load-forecasts
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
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

/** Minimal CSV reader (quoted fields with commas and "" escapes). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") endCell();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else cell += c;
  }
  if (cell || row.length) endRow();
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0]);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const readJsonl = (p) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
const checksum = (rows) => createHash("sha256").update(JSON.stringify(rows)).digest("hex").slice(0, 16);

async function inBatches(rows, size, fn) {
  for (let i = 0; i < rows.length; i += size) {
    const { error } = await fn(rows.slice(i, i + size));
    if (error) throw new Error(error.message);
  }
}
async function allIds(table, col = "id") {
  const out = new Set();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(col).range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data) out.add(r[col]);
    if (data.length < 1000) return out;
  }
}

const TABLE = { concept: "forecasts", section: "section_forecasts", line: "line_forecasts", paragraph: "paragraph_forecasts" };

async function rowsFor(kind, m) {
  if (kind === "concept") {
    const known = await allIds("concepts");
    return parseCsv(readFileSync(m.file, "utf8"))
      .filter((r) => known.has(r.concept_id))
      .map((r) => ({ model_version: m.version, target_year: m.target_year, concept_id: r.concept_id, probability: Number(r.probability), expected_questions: Number(r.expected_questions) }));
  }
  if (kind === "section") {
    const known = await allIds("ncert_sections");
    const kept = parseCsv(readFileSync(m.file, "utf8")).filter((r) => known.has(r.section_id));
    return kept.map((r, i) => ({
      model_version: m.version,
      target_year: m.target_year,
      section_id: r.section_id,
      probability: Number(r.probability),
      expected_questions: Number(r.expected_questions),
      questions_per_1000_words: Number(r.questions_per_1000_words),
      study_rank: i + 1,
      cumulative_word_share: Number(r.cumulative_word_share),
    }));
  }
  if (kind === "paragraph") {
    const known = await allIds("ncert_chunks");
    return readJsonl(m.file)
      .filter((r) => known.has(r.chunk_id))
      .map((r) => ({
        model_version: m.version, target_year: m.target_year, chunk_id: r.chunk_id, chapter_id: r.chapter_id, rank: r.rank,
        score: r.score, read_pct: r.read_pct, asked: r.asked, last_asked: r.last_asked ?? null, figures: r.figures ?? [],
      }));
  }
  const known = await allIds("ncert_lines");
  return readJsonl(m.file)
    .filter((r) => known.has(r.line_id))
    .map((r) => ({ model_version: m.version, target_year: m.target_year, line_id: r.line_id, rank: r.rank, score: r.score, read_pct: r.read_pct }));
}

/** Report key → [active_models kind, base kind]: "line" → ["line", "line"], "physics_line" → ["line_physics", "line"]. */
export function kindOf(key) {
  const [a, b] = key.split("_");
  return b ? [`${b}_${a}`, b] : [a, a];
}

async function publish(key, m) {
  const [kind, base] = kindOf(key);
  const rows = await rowsFor(base, m);
  if (rows.length === 0) throw new Error(`${kind}: no rows match the database (load NCERT data first)`);
  const sum = checksum(rows);
  const { data: cur } = await db.from("active_models").select("model_version, target_year, metrics").eq("kind", kind).maybeSingle();
  const same = cur && cur.model_version === m.version && cur.target_year === m.target_year && cur.metrics?.checksum === sum;
  if (same) return { kind, version: m.version, rows: rows.length, changed: false };
  const table = TABLE[base];
  const { error: d } = await db.from(table).delete().eq("model_version", m.version).eq("target_year", m.target_year);
  if (d) throw new Error(`${kind}: ${d.message}`);
  await inBatches(rows, 500, (b) => db.from(table).insert(b));
  const switched = !cur || cur.model_version !== m.version || cur.target_year !== m.target_year;
  const update = { kind, model_version: m.version, target_year: m.target_year, metrics: { ...m.metrics, checksum: sum, rows: rows.length } };
  if (switched) Object.assign(update, { promoted_at: new Date().toISOString(), previous_version: cur ? `${cur.model_version} (${cur.target_year})` : null });
  const { error: a } = await db.from("active_models").upsert(update, { onConflict: "kind" });
  if (a) throw new Error(`${kind}: ${a.message}`);
  return { kind, version: m.version, rows: rows.length, changed: true, switched };
}

const started = new Date().toISOString();
const log = (ok, summary, error = null) =>
  db.from("agent_runs").insert({ job: "pipeline-forecasts", started_at: started, finished_at: new Date().toISOString(), ok, summary, error });
try {
  const report = JSON.parse(readFileSync("data/processed/pipeline_report.json", "utf8"));
  if (!report.ok) throw new Error(`pipeline report is not ok: ${report.error ?? "unknown"} — nothing published`);
  const results = [];
  for (const key of Object.keys(report.models)) results.push(await publish(key, report.models[key]));
  for (const r of results) console.log(`${r.kind}: ${r.version} · ${r.rows} rows · ${r.changed ? (r.switched ? "SWITCHED" : "updated") : "unchanged"}`);
  await log(true, { results, generated_at: report.generated_at });
} catch (e) {
  console.error(String(e.message ?? e));
  await log(false, null, String(e.message ?? e).slice(0, 1000));
  process.exit(1);
}
