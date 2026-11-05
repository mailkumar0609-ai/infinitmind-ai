// Model bake-off for lesson writing: the SAME sections go through each writer model, and the SAME checker model
// (and the same code checks, rule 4) judges every lesson. Nothing is written to the database.
//
// usage:  npm run lessons:compare -- --chapters bio12-ch12,phy11-ch05 --per-chapter 3 \
//           --writers MODEL_A,MODEL_B,MODEL_C --checker MODEL_X [--price MODEL_A=3:15,MODEL_B=1:5] [--out compare.json]
//   --writers  model ids to try (for LLM_PROVIDER=bedrock: Bedrock model or inference-profile ids)
//   --checker  one model that checks every lesson (default LLM_CHECK_MODEL, else LLM_MODEL); keep it the same for fairness
//   --price    optional USD per million tokens as in:out for each model, to turn tokens into cost
//   needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY and the LLM provider env (.env.local).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { getLLM, withModel, type LLMProvider } from "../../src/lib/llm";
import { buildLesson } from "../../src/lib/agents/lesson";
import { loadJobs, type Job } from "./jobs";

for (const line of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);

/** Counts tokens and time of every call that goes through `inner`. */
function metered(inner: LLMProvider) {
  const m = { calls: 0, inTok: 0, outTok: 0, ms: 0 };
  const p: LLMProvider = {
    async complete(req) {
      const t0 = Date.now();
      try {
        const r = await inner.complete(req);
        m.inTok += r.inputTokens;
        m.outTok += r.outputTokens;
        return r;
      } finally {
        m.calls++;
        m.ms += Date.now() - t0;
      }
    },
  };
  return { p, m };
}

export function parsePrices(spec: string | undefined): Record<string, { in: number; out: number }> {
  const out: Record<string, { in: number; out: number }> = {};
  for (const part of (spec ?? "").split(",").filter(Boolean)) {
    const [model, pr] = part.split("=");
    const [i, o] = (pr ?? "").split(":").map(Number);
    if (model && Number.isFinite(i) && Number.isFinite(o)) out[model] = { in: i, out: o };
  }
  return out;
}

async function main() {
  const chapters = (arg("--chapters") ?? "").split(",").filter(Boolean);
  const writers = (arg("--writers") ?? "").split(",").filter(Boolean);
  const perChapter = Number(arg("--per-chapter") ?? 3);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chapters.length || writers.length < 2 || !url || !key) {
    console.error("usage: --chapters a,b --writers modelA,modelB[,modelC] [--checker M] [--per-chapter 3] [--price M=in:out] [--out file]");
    process.exit(1);
  }
  const checkerModel = arg("--checker") || process.env.LLM_CHECK_MODEL || process.env.LLM_MODEL;
  const prices = parsePrices(arg("--price"));
  const db = createClient(url, key, { auth: { persistSession: false } });

  // The same sections for every model: the first N sections of each chapter that have NCERT text.
  const jobs: Job[] = [];
  for (const c of chapters) jobs.push(...(await loadJobs(db, c)).slice(0, perChapter));
  console.log(`${jobs.length} sections × ${writers.length} writer models; checker: ${checkerModel}\n`);

  const report: Record<string, unknown>[] = [];
  const lessons: Record<string, unknown>[] = [];
  for (const model of writers) {
    const w = metered(withModel(getLLM(), model));
    const c = metered(withModel(getLLM(), checkerModel));
    let approved = 0;
    let failed = 0;
    const why = new Map<string, number>();
    for (const j of jobs) {
      process.stdout.write(`[${model}] ${j.section_id} … `);
      try {
        const b = await buildLesson(j.input, { writer: w.p, checker: c.p });
        if (b.approve) approved++;
        for (const r of b.checks.reasons) {
          const k = r.replace(/\d+/g, "#").slice(0, 90);
          why.set(k, (why.get(k) ?? 0) + 1);
        }
        lessons.push({ model, section_id: j.section_id, approve: b.approve, reasons: b.checks.reasons, content: b.content });
        console.log(b.approve ? "approved" : `draft (${b.checks.reasons.length} reasons)`);
      } catch (e) {
        failed++;
        console.log(`failed: ${(e as Error).message.slice(0, 120)}`);
      }
    }
    const price = prices[model];
    const writeCost = price ? (w.m.inTok * price.in + w.m.outTok * price.out) / 1e6 : null;
    const done = jobs.length - failed;
    report.push({
      model,
      sections: jobs.length,
      approved,
      approvedPct: done ? Math.round((100 * approved) / done) : 0,
      failedCalls: failed,
      writerTokensIn: w.m.inTok,
      writerTokensOut: w.m.outTok,
      writerSecPerLesson: done ? Math.round(w.m.ms / 1000 / done) : 0,
      costPerApprovedLessonUSD: writeCost !== null && approved ? Number((writeCost / approved).toFixed(4)) : null,
      topReasons: [...why.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    });
  }

  console.log("\n=== result ===");
  for (const r of report) console.log(JSON.stringify(r));
  writeFileSync(arg("--out") ?? "compare.json", JSON.stringify({ checker: checkerModel, report, lessons }, null, 1));
  console.log(`\nLessons and reasons saved to ${arg("--out") ?? "compare.json"} (read a few yourself before deciding).`);
}

if (process.argv[1]?.endsWith("compare_models.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
