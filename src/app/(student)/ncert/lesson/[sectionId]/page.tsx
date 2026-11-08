import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { SECTION_ID_RE } from "@/lib/lessonMark";
import type { LessonContent, LessonSource } from "@/lib/agents/lesson";
import { citationParts } from "@/lib/agents/grounded";
import { ncertTextMode } from "@/config/content";
import { ncertExcerpt } from "@/lib/ncertText";
import { t, type Lang } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { LessonCheck, ReportLesson } from "../LessonCheck";

type Params = Promise<{ sectionId: string }>;

export default function LessonPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Lesson params={params} />
    </Suspense>
  );
}

function Cited({ text, lang }: { text: string; lang: Lang }) {
  return (
    <>
      {citationParts(text).map((p, i) =>
        typeof p === "number" ? (
          <a key={i} href={`#lsrc-${p}`} aria-label={`${t(lang, "askSources")} ${p}`} className="mx-0.5 align-super text-xs font-semibold text-brand-700 dark:text-brand-400">
            [{p}]
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}
/** Points whose citations are only in the cite list get them appended, so every fact shows its source. */
const withCites = (p: { text: string; cite: number[] }) => (/\[\d{1,2}\]/.test(p.text) ? p.text : `${p.text} ${p.cite.map((n) => `[${n}]`).join("")}`);

async function Lesson({ params }: { params: Params }) {
  const { sectionId } = await params;
  if (!SECTION_ID_RE.test(sectionId)) notFound();
  const { profile } = await requireStudent(`/ncert/lesson/${sectionId}`);
  const lang = profile.preferredLanguage;
  const supabase = await getSupabaseServer();
  // RLS shows approved, not withdrawn lessons only (rule 4)
  const [{ data: rows }, { data: section }] = await Promise.all([
    supabase.from("lessons").select("id, chapter_id, content, sources, created_at").eq("section_id", sectionId).eq("lang", "en").order("created_at", { ascending: false }).limit(1),
    supabase.from("ncert_sections").select("section_no, title_en, chapter_id").eq("id", sectionId).maybeSingle(),
  ]);
  const lesson = rows?.[0];
  if (!section) notFound();
  const back = `/ncert/read/${section.chapter_id}`;
  const title = `${section.section_no} ${section.title_en}`;
  if (!lesson) {
    return (
      <Shell nav title={title} lang={lang}>
        <p className="text-sm">{t(lang, "lessonNone")}</p>
        <Link href={back} className={linkCls}>{t(lang, "lessonBack")}</Link>
      </Shell>
    );
  }
  const c = lesson.content as LessonContent;
  const sources = lesson.sources as LessonSource[];
  const mode = ncertTextMode();
  return (
    <Shell nav title={title} lang={lang}>
      <Link href={`/teach/${sectionId}`} className="inline-flex min-h-11 items-center justify-center self-start rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
        {t(lang, "classStart")}
      </Link>
      {lang === "hi" && <p className="text-xs text-zinc-500">{t(lang, "lessonEnglishOnly")}</p>}
      <section className="flex flex-col gap-2" lang="en">
        <h2 className="font-semibold">{t(lang, "lessonIdea")}</h2>
        <ul className="flex list-disc flex-col gap-1 pl-5 leading-relaxed">
          {c.idea.map((p, i) => (
            <li key={i}><Cited text={withCites(p)} lang={lang} /></li>
          ))}
        </ul>
      </section>
      {c.example && (
        <section className="flex flex-col gap-2 rounded-md bg-brand-50 p-3 text-sm dark:bg-brand-950/30" lang="en">
          <h2 className="font-semibold">{t(lang, "lessonExample")}</h2>
          <p className="whitespace-pre-line">{c.example.problem}</p>
          <ol className="list-decimal pl-5">
            {c.example.steps.map((s, i) => <li key={i}>{s}</li>)}
          </ol>
          <p>
            <strong>{t(lang, "lessonAnswer")}:</strong> {c.example.answer} <Cited text={c.example.cite.map((n) => `[${n}]`).join("")} lang={lang} />
          </p>
          {c.example.calc && <p className="text-xs text-zinc-500">{t(lang, "lessonCalcNote")}</p>}
        </section>
      )}
      <section className="flex flex-col gap-1 rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40" lang="en">
        <h2 className="font-semibold">{t(lang, "lessonTrap")}</h2>
        <p><Cited text={withCites(c.trap)} lang={lang} /></p>
      </section>
      <LessonCheck check={c.check} lang={lang} />
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold">{t(lang, "askSources")}</h2>
        <ol className="flex flex-col gap-2">
          {sources.map((s) => (
            <li key={s.n} id={`lsrc-${s.n}`} className="rounded-md bg-zinc-50 p-2 text-sm dark:bg-zinc-900" lang="en">
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                [{s.n}] {s.kind === "ncert" ? "NCERT" : s.kind === "slips" ? "Mistake map" : t(lang, "lessonBeyond")}{s.heading ? ` · ${s.heading}` : ""}
              </p>
              <p className="mt-1 leading-relaxed">{s.kind === "ncert" ? ncertExcerpt(s.text, mode) : `${s.text.slice(0, 400)}${s.text.length > 400 ? "…" : ""}`}</p>
              {s.kind === "depth" && s.credit && (
                <p className="mt-1 text-xs text-zinc-500">
                  {s.credit}
                  {s.url && <> · <a href={s.url} className={linkCls} rel="noopener noreferrer" target="_blank">openstax.org</a></>}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>
      <p className="text-xs text-zinc-500">{t(lang, "lessonNote")}</p>
      <ReportLesson id={lesson.id} lang={lang} />
      <Link href={back} className={linkCls}>{t(lang, "lessonBack")}</Link>
    </Shell>
  );
}
