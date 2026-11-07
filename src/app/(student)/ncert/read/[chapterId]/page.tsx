import { Suspense } from "react";
import { isChapterId } from "@/config/neetPattern";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { chapterLines } from "@/lib/lines/server";
import { t, tf } from "@/lib/i18n";
import { SaveLesson } from "@/app/SaveLesson";
import { Shell, Loading, StatusLegend, linkCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { buildNotes } from "@/lib/notes";
import { hindiChapterPdf } from "@/lib/ncertHindi";
import furnitureByChapter from "../../../../../../data/processed/ncert_furniture.json";
import equationsByChapter from "../../../../../../data/processed/ncert_equations.json";
import figuresByChapter from "../../../../../../data/processed/ncert_figures.json";
import type { EqInfo } from "@/lib/ncertEquations";
import { Contents, FullText, KeyNotes, type FigMap } from "./Notes";
import { NcertSource } from "../../NcertSource";
import type { Lang } from "@/lib/i18n";

type DepthRow = { id: string; book: string; section: string; content: string; url: string; credit: string };

/** OpenStax passages mapped to this chapter (CLAUDE.md rule 6): grouped by book section, each with its credit line. */
function Depth({ passages, lang }: { passages: DepthRow[]; lang: Lang }) {
  const groups: { section: string; rows: DepthRow[] }[] = [];
  for (const p of passages) {
    const last = groups.at(-1);
    if (last && last.section === p.section) last.rows.push(p);
    else groups.push({ section: p.section, rows: [p] });
  }
  return (
    <details className="rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-4">
      <summary className="cursor-pointer font-semibold">{t(lang, "depthTitle")}</summary>
      <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "depthHelp")}</p>
      {groups.map((g) => (
        <section key={g.rows[0].id} className="mt-3 flex flex-col gap-1" lang="en">
          <h3 className="font-medium">{g.section}</h3>
          {g.rows.map((r) => (
            <p key={r.id} className="whitespace-pre-line text-sm leading-relaxed">
              {r.content}
            </p>
          ))}
          <p className="text-xs text-zinc-500">
            {g.rows[0].credit.replace(/https:\/\/openstax\.org$/, "")}
            <a href="https://openstax.org" className={linkCls} target="_blank" rel="noopener noreferrer">
              https://openstax.org
            </a>
          </p>
        </section>
      ))}
    </details>
  );
}

type Params = Promise<{ chapterId: string }>;
type Search = Promise<{ view?: string; marks?: string }>;

export default function ReadPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  return (
    <Suspense fallback={<Loading />}>
      <Read params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Read({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { chapterId } = await params;
  const q = await searchParams;
  const full = q.view === "full";
  const marks = full && q.marks === "1";
  if (!isChapterId(chapterId)) notFound();
  const { profile } = await requireStudent(`/ncert/read/${chapterId}`);
  const lang = profile.preferredLanguage;
  const supabase = await getSupabaseServer();
  const [{ data: chapter }, sections, { data: depth }, { data: lessonRows }, { data: titles }] = await Promise.all([
    supabase.from("chapters").select("name_en, name_hi, ncert_class, ncert_chapter_no").eq("id", chapterId).maybeSingle(),
    chapterLines(chapterId),
    supabase.from("depth_passages").select("id, book, section, content, url, credit").eq("chapter_id", chapterId).order("seq").limit(60),
    // approved lessons only (RLS)
    supabase.from("lessons").select("section_id").eq("chapter_id", chapterId).eq("lang", "en"),
    supabase.from("chapters").select("name_en"),
  ]);
  const withLesson = new Set((lessonRows ?? []).map((r) => r.section_id as string));
  if (!chapter) notFound();
  // Extract mode (copyright switch, src/config/content.ts): only the exam-relevant lines, each a short extract.
  const mode = ncertTextMode();
  const shown = sections
    .map((s) => ({ ...s, lines: mode === "extract" ? s.lines.filter((l) => l.tier === "gold" || l.tier === "high") : s.lines }))
    .filter((s) => s.lines.length > 0);
  const title = `${chapter.ncert_class}.${chapter.ncert_chapter_no} ${(lang === "hi" && chapter.name_hi) || chapter.name_en}`;

  const figs: FigMap = (figuresByChapter as Record<string, FigMap>)[chapterId] ?? {};
  const notes = buildNotes(shown, {
    subject: chapterId.startsWith("phy") ? "physics" : chapterId.startsWith("che") ? "chemistry" : "biology",
    chapterTitles: (titles ?? []).map((c) => c.name_en as string),
  }, (furnitureByChapter as Record<string, string[]>)[chapterId] ?? [], { chapter: chapterId, eqs: (equationsByChapter as Record<string, Record<string, EqInfo>>)[chapterId] ?? {} }, new Set(Object.keys(figs)), (f) => figs[f]?.labels);
  const keyCount = notes.reduce((n, s) => n + s.key.length, 0);
  const askedCount = notes.reduce((n, s) => n + s.asked, 0);
  const base = `/ncert/read/${chapterId}`;
  const seg = (on: boolean) =>
    `flex min-h-11 flex-1 items-center justify-center rounded-full px-4 text-sm font-semibold transition-colors ${on ? "bg-white text-brand-950 shadow-sm dark:bg-zinc-800 dark:text-white" : "text-zinc-600 hover:text-brand-950 dark:text-zinc-400"}`;

  return (
    <Shell nav title={title} lang={lang} wide>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "notesSummary", { s: notes.length, k: keyCount, a: askedCount })}</p>
        <nav aria-label={t(lang, "notesKey")} className="flex gap-1 rounded-full bg-zinc-100 p-1 dark:bg-zinc-900">
          <Link href={base} className={seg(!full)} aria-current={!full ? "page" : undefined}>
            {t(lang, "notesKey")}
          </Link>
          <Link href={`${base}?view=full`} className={seg(full)} aria-current={full ? "page" : undefined}>
            {t(lang, "notesFull")}
          </Link>
        </nav>
        <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{t(lang, full ? "notesFullHelp" : "notesKeyHelp")}</p>
        <Link href={`/ncert/sheet/${chapterId}`} className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-brand-300 bg-brand-50 px-4 text-sm font-semibold text-brand-900 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-100">
          <span>{t(lang, "sheetOpen")}</span>
          <span aria-hidden>→</span>
        </Link>
        {hindiChapterPdf(chapterId) && (
          <a
            href={hindiChapterPdf(chapterId)!}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex min-h-11 items-center justify-between gap-3 rounded-2xl border px-4 text-sm font-semibold ${lang === "hi" ? "border-brand-300 bg-brand-50 text-brand-900 dark:border-brand-800 dark:bg-brand-950/40 dark:text-brand-100" : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"}`}
          >
            <span lang="hi">हिंदी में यह अध्याय पढ़ें (NCERT की आधिकारिक PDF)</span>
            <span aria-hidden>↗</span>
          </a>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <SaveLesson chapterId={chapterId} title={title} lang={lang} />
          {full && (
            <Link href={marks ? `${base}?view=full` : `${base}?view=full&marks=1`} className={`${linkCls} min-h-11 inline-flex items-center text-sm`}>
              {t(lang, marks ? "notesMarksOff" : "notesMarksOn")}
            </Link>
          )}
        </div>
        {marks && <StatusLegend lang={lang} />}
        <Contents sections={notes} lang={lang} keyView={!full} />
        {full ? <FullText sections={notes} lang={lang} mode={mode} marks={marks} lessons={withLesson} chapter={chapterId} figs={figs} /> : <KeyNotes sections={notes} lang={lang} mode={mode} lessons={withLesson} chapter={chapterId} figs={figs} />}
        <NcertSource chapterId={chapterId} lang={lang} />
      {depth && depth.length > 0 && <Depth passages={depth} lang={lang} />}
      <p className="flex gap-4">
        <Link href="/coverage" className={linkCls}>
          {t(lang, "coverageLink")}
        </Link>
        <Link href="/cards" className={linkCls}>
          {t(lang, "cardsTitle")}
        </Link>
      </p>
      </div>
    </Shell>
  );
}
