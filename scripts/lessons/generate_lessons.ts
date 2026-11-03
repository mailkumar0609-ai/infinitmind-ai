// Lesson mode generator (CLAUDE.md rule 4: saved as draft, approved automatically only when every check passes).
// All model calls go through src/lib/llm.ts (rule 7): LLM_PROVIDER / LLM_MODEL write, LLM_CHECK_MODEL (else LLM_MODEL) checks.
//
// usage:  npm run lessons:generate -- --chapter bio12-ch12 [--section bio12-ch12-s12.3] [--dry]
//           needs NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (env or .env.local); writes table `lessons`.
//         npm run lessons:generate -- --in inputs.json --out lessons.json
//           file mode: inputs = [{section_id, chapter_id, input: LessonInput}], no database.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { getLLM, withModel } from "../../src/lib/llm";
import { buildLesson, LESSON_PROMPT_VERSION, numberLessonSources, pickDepth, type LessonInput } from "../../src/lib/agents/lesson";
import { groupOf, type SubjectId } from "../../src/config/neetPattern";

for (const line of existsSync(".env.local") ? readFileSync(".env.local", "utf8").split(/\r?\n/) : []) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);

const writer = getLLM();
const checker = withModel(getLLM(), process.env.LLM_CHECK_MODEL || undefined);

type Job = { section_id: string; chapter_id: string; input: LessonInput };

async function run(jobs: Job[]) {
  const out = [];
  for (const j of jobs) {
    process.stdout.write(`${j.section_id} … `);
    try {
      const b = await buildLesson(j.input, { writer, checker });
      console.log(b.approve ? "approved" : `draft (${b.checks.reasons.slice(0, 3).join("; ")})`);
      out.push({ section_id: j.section_id, chapter_id: j.chapter_id, ...b });
    } catch (e) {
      console.log(`failed: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  return out;
}

async function main() {
if (arg("--in")) {
  const jobs = JSON.parse(readFileSync(arg("--in")!, "utf8")) as Job[];
  const outPath = arg("--out") ?? "lessons.json";
  // keep earlier results for sections that failed this time (e.g. the model was busy)
  const before: { section_id: string }[] = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")) : [];
  const now = await run(jobs);
  const merged = [...before.filter((b) => !now.some((n) => n.section_id === b.section_id)), ...now];
  writeFileSync(outPath, JSON.stringify(merged, null, 1));
} else {
  const chapter = arg("--chapter");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!chapter || !url || !key) {
    console.error("usage: --chapter <id> with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY set (or --in/--out)");
    process.exit(1);
  }
  const db = createClient(url, key, { auth: { persistSession: false } });
  const [{ data: ch }, { data: secs }, { data: chunks }, { data: depth }, { data: pyq }] = await Promise.all([
    db.from("chapters").select("id, name_en, ncert_class, ncert_chapter_no, subject_id").eq("id", chapter).single(),
    db.from("ncert_sections").select("id, section_no, title_en, in_current_syllabus").eq("chapter_id", chapter).order("id"),
    db.from("ncert_chunks").select("id, section_id, heading, content, seq").eq("chapter_id", chapter).eq("language", "en").order("seq"),
    db.from("depth_passages").select("id, section, content, credit, url").eq("chapter_id", chapter).limit(400),
    db.from("questions").select("stem_en, papers(year), question_options(label, text_en)").eq("source", "pyq").eq("status", "approved").eq("chapter_id", chapter).eq("has_diagram", false).limit(60),
  ]);
  if (!ch) throw new Error("unknown chapter");
  const examples = (pyq ?? [])
    .map((q) => ({
      year: ((q.papers as unknown as { year: number } | null)?.year ?? null) as number | null,
      stem: String(q.stem_en ?? ""),
      options: Object.fromEntries(((q.question_options ?? []) as { label: string; text_en: string | null }[]).map((o) => [o.label, o.text_en ?? ""])),
    }))
    .filter((q) => q.stem.length > 20 && Object.keys(q.options).length === 4)
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
    .slice(0, 3);
  const only = arg("--section");
  const jobs: Job[] = (secs ?? [])
    .filter((s) => s.in_current_syllabus !== false && (!only || s.id === only))
    .map((s) => {
      const own = (chunks ?? []).filter((c) => c.section_id === s.id);
      const text = own.map((c) => c.content).join(" ");
      const extra = pickDepth(text, (depth ?? []).map((d) => ({ ref: d.id, heading: d.section, text: d.content, credit: d.credit, url: d.url })));
      return {
        section_id: s.id,
        chapter_id: chapter,
        input: {
          subject: groupOf(ch.subject_id as SubjectId),
          chapterName: `Class ${ch.ncert_class}, Chapter ${ch.ncert_chapter_no} (${ch.name_en})`,
          sectionTitle: `${s.section_no} ${s.title_en}`,
          sources: numberLessonSources(own.map((c) => ({ ref: c.id, heading: c.heading, text: c.content })), extra),
          examples,
        },
      };
    })
    .filter((j) => j.input.sources.some((x) => x.kind === "ncert"));
  const built = await run(jobs);
  if (!process.argv.includes("--dry")) {
    for (const b of built) {
      if (!b.content) continue;
      const { error } = await db.from("lessons").upsert(
        {
          section_id: b.section_id, chapter_id: b.chapter_id, lang: "en",
          status: b.approve ? "approved" : "draft", auto_approved: b.approve,
          content: b.content, sources: b.sources, checks: b.checks, model: b.model, prompt_version: LESSON_PROMPT_VERSION,
        },
        { onConflict: "section_id,lang,prompt_version" },
      );
      if (error) console.error(b.section_id, error.message);
    }
  }
}
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
