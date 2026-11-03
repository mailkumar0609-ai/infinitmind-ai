import { Suspense } from "react";
import { isChapterId } from "@/config/neetPattern";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { chapterLines } from "@/lib/lines/server";
import { t, tf } from "@/lib/i18n";
import { SaveLesson } from "@/app/SaveLesson";
import { Shell, Loading, STATUS_CLS, StatusLegend, linkCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { ncertExcerpt } from "@/lib/ncertText";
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

export default function ReadPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Read params={params} />
    </Suspense>
  );
}

async function Read({ params }: { params: Params }) {
  const { chapterId } = await params;
  if (!isChapterId(chapterId)) notFound();
  const { profile } = await requireStudent(`/ncert/read/${chapterId}`);
  const lang = profile.preferredLanguage;
  const supabase = await getSupabaseServer();
  const [{ data: chapter }, sections, { data: depth }, { data: lessonRows }] = await Promise.all([
    supabase.from("chapters").select("name_en, name_hi, ncert_class, ncert_chapter_no").eq("id", chapterId).maybeSingle(),
    chapterLines(chapterId),
    supabase.from("depth_passages").select("id, book, section, content, url, credit").eq("chapter_id", chapterId).order("seq").limit(60),
    // approved lessons only (RLS)
    supabase.from("lessons").select("section_id").eq("chapter_id", chapterId).eq("lang", "en"),
  ]);
  const withLesson = new Set((lessonRows ?? []).map((r) => r.section_id as string));
  if (!chapter) notFound();
  // Extract mode (copyright switch, src/config/content.ts): only the exam-relevant lines, each a short extract.
  const mode = ncertTextMode();
  const shown = sections
    .map((s) => ({ ...s, lines: mode === "extract" ? s.lines.filter((l) => l.tier === "gold" || l.tier === "high") : s.lines }))
    .filter((s) => s.lines.length > 0);
  const title = `${chapter.ncert_class}.${chapter.ncert_chapter_no} ${(lang === "hi" && chapter.name_hi) || chapter.name_en}`;

  return (
    <Shell nav title={title} lang={lang} wide>
      <SaveLesson chapterId={chapterId} title={title} lang={lang} />
      <StatusLegend lang={lang}>
        <li>★ = {t(lang, "tier_gold")}</li>
        <li>
          <span className="rounded bg-amber-200 px-1 text-[11px] font-semibold text-amber-900">2×</span> {t(lang, "askedLegend")}
        </li>
      </StatusLegend>
      <NcertSource chapterId={chapterId} lang={lang} />
      {shown.map((s) => (
        <section key={s.sectionId} className="flex flex-col gap-1">
          <h2 className="font-semibold">
            {s.heading}
            {s.lines.some((l) => l.asked > 0) && (
              <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                {tf(lang, "askedSection", { n: s.lines.filter((l) => l.asked > 0).length })}
              </span>
            )}
            {withLesson.has(s.sectionId) && (
              <Link href={`/ncert/lesson/${s.sectionId}`} className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 align-middle text-xs font-semibold text-brand-800 dark:bg-brand-950 dark:text-brand-200">
                {t(lang, "lessonLink")}
              </Link>
            )}
          </h2>
          <p className="leading-relaxed">
            {s.lines.map((l) => (
              <span
                key={l.id}
                className={`rounded px-0.5 ${STATUS_CLS[l.status]} ${l.tier === "rest" ? "text-zinc-500 dark:text-zinc-400" : ""}`}
                title={l.asked > 0 ? tf(lang, "goldMark", { n: l.asked }) : undefined}
              >
                {l.tier === "gold" && <span className="text-amber-600">★ </span>}
                {ncertExcerpt(l.text, mode)}
                {l.asked > 0 && (
                  <span className="ml-1 rounded bg-amber-200 px-1 text-[11px] font-semibold text-amber-900 dark:bg-amber-900 dark:text-amber-100">
                    {tf(lang, "askedBadge", { n: l.asked })}
                  </span>
                )}{" "}
              </span>
            ))}
          </p>
        </section>
      ))}
      {depth && depth.length > 0 && <Depth passages={depth} lang={lang} />}
      <p className="flex gap-4">
        <Link href="/coverage" className={linkCls}>
          {t(lang, "coverageLink")}
        </Link>
        <Link href="/cards" className={linkCls}>
          {t(lang, "cardsTitle")}
        </Link>
      </p>
    </Shell>
  );
}
