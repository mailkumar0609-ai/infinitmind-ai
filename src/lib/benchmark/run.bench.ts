/**
 * Runs the benchmark against real models. Not part of `npm test` (the file is not named *.test.ts).
 *   BENCH=1 BENCH_MODELS=claude-sonnet-5-5,claude-haiku-5-5 BENCH_SIZE=100 npm run bench
 * Needs data/private/benchmark_items.jsonl (node scripts/benchmark/export_items.mjs) and ANTHROPIC_API_KEY.
 * Writes data/private/benchmark_report.json. It calls the paid API: BENCH_SIZE defaults to 50.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { getLLM } from "@/lib/llm";
import { compare, parseItems, runBenchmark, sampleItems, type BenchReport } from "./benchmark";

const ITEMS = "data/private/benchmark_items.jsonl";

describe.skipIf(!process.env.BENCH)("benchmark run", () => {
  it("scores each model on the same sample", { timeout: 3_600_000 }, async () => {
    if (!existsSync(ITEMS)) throw new Error(`Missing ${ITEMS}. Run: node scripts/benchmark/export_items.mjs`);
    const { items, skipped } = parseItems(readFileSync(ITEMS, "utf8"));
    const sample = sampleItems(items, Number(process.env.BENCH_SIZE ?? 50), Number(process.env.BENCH_SEED ?? 1));
    const models = (process.env.BENCH_MODELS ?? "").split(",").map((m) => m.trim()).filter(Boolean);
    const reports: BenchReport[] = [];
    for (const model of models.length ? models : [undefined as unknown as string]) {
      const r = await runBenchmark(getLLM(), sample, { model: model || undefined, concurrency: 4 });
      reports.push(r);
      const by = Object.entries(r.bySubject).map(([s, g]) => `${s} ${(g.accuracy * 100).toFixed(0)}%`).join(", ");
      console.log(`${r.model}: ${r.correct}/${r.n} = ${(r.accuracy * 100).toFixed(1)}% (${by}); unparsed ${r.unparsed}, errors ${r.errors}, tokens ${r.inputTokens}+${r.outputTokens}`);
    }
    if (reports.length === 2) console.log("compare", compare(reports[0], reports[1]));
    writeFileSync("data/private/benchmark_report.json", JSON.stringify({ at: new Date().toISOString(), sampleSize: sample.length, skippedLines: skipped, reports }, null, 1));
  });
});
