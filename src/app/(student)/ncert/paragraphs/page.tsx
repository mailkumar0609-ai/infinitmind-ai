import { Suspense } from "react";
import Link from "next/link";
import { GROUPS, groupOfChapter, isChapterId } from "@/config/neetPattern";
import { requireNeetStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { hotParagraphs, hotParagraphSummary } from "@/lib/lines/server";
import { HOT_PARAGRAPH_BACKTEST } from "@/lib/lines";
import { t, tf, type Lang } from "@/lib/i18n";
import { Shell, Loading, STATUS_CLS, StatusLegend, linkCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { ncertExcerpt } from "@/lib/ncertText";
import { NcertSource } from "../NcertSource";

type SP = Promise<Record<string, string | string[] | undefined>>;

/**
 * Hot paragraphs: every NCERT paragraph NEET has asked before (paragraph_forecasts, migration 0023), to be studied
 * whole — every line and its figure — because NEET often asks a new line of an already-asked paragraph.
 */
export default function HotParagraphsPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Hot searchParams={searchParams} />
    </Suspense>
  );
}

const href = (chapter?: string) => `/ncert/paragraphs${chapter ? `?chapter=${chapter}` : ""}`;

function Bar({ done, fading, total }: { done: number; fading: number; total: number }) {
  const w = (n: number) => `${total ? Math.round((100 * n) / total) : 0}%`;
  return (
    <div className="flex h-2 overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800" aria-hidden>
      <div className="bg-emerald-600" style={{ width: w(done) }} />
      <div className="bg-orange-400" style={{ width: w(fading) }} />
    </div>
  );
}

async function Hot({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { profile } = await requireNeetStudent("/ncert/paragraphs", "/ncert");
  const lang = profile.preferredLanguage;
  const raw = Array.isArray(sp.chapter) ? sp.chapter[0] : sp.chapter;
  const chapter = raw && isChapterId(raw) ? raw : undefined;
  const supabase = await getSupabaseServer();
  const [{ data: chapters }, summary] = await Promise.all([
    supabase.from("chapters").select("id, name_en, name_hi, ncert_class, ncert_chapter_no"),
    hotParagraphSummary(),
  ]);
  const title = new Map(
    (chapters ?? []).map((c) => [
      c.id as string,
      `${c.ncert_class}.${c.ncert_chapter_no} ${(lang === "hi" && c.name_hi) || c.name_en}`,
    ]),
  );
  return (
    <Shell nav title={t(lang, "hotTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "hotHelp")}</p>
      <div className="text-sm">
        <p>{t(lang, "hotTrackIntro")}</p>
        <ul className="list-disc pl-5">
          {GROUPS.map((g) => (
            <li key={g}>
              {tf(lang, "hotTrack", { s: t(lang, g), w: HOT_PARAGRAPH_BACKTEST[g].ncert, h: HOT_PARAGRAPH_BACKTEST[g].held })}
            </li>
          ))}
        </ul>
      </div>
      {summary.length === 0 ? (
        <p className="text-sm">{t(lang, "hotEmpty")}</p>
      ) : chapter ? (
        <Chapter lang={lang} chapter={chapter} title={title.get(chapter) ?? chapter} />
      ) : (
        <Overview lang={lang} summary={summary} title={title} />
      )}
    </Shell>
  );
}

function Overview({
  lang,
  summary,
  title,
}: {
  lang: Lang;
  summary: Awaited<ReturnType<typeof hotParagraphSummary>>;
  title: Map<string, string>;
}) {
  const total = summary.reduce((a, c) => a + c.total, 0);
  const mastered = summary.reduce((a, c) => a + c.mastered, 0);
  const fading = summary.reduce((a, c) => a + c.fading, 0);
  return (
    <>
      <section className="flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">
            {mastered}/{total}
          </span>
          <span className="text-sm">{t(lang, "hotMeter")}</span>
        </p>
        <Bar done={mastered} fading={fading} total={total} />
      </section>
      {GROUPS.map((g) => {
        const rows = summary.filter((c) => groupOfChapter(c.chapterId) === g);
        return rows.length === 0 ? null : (
          <section key={g} className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, g)}</h2>
            <ul className="flex flex-col gap-3">
              {rows.map((c) => (
                <li key={c.chapterId} className="text-sm">
                  <Link href={href(c.chapterId)} className="flex flex-col gap-1 rounded-md p-1 hover:bg-zinc-100 dark:hover:bg-zinc-900">
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">{title.get(c.chapterId) ?? c.chapterId}</span>
                      <span className="shrink-0 tabular-nums text-zinc-600 dark:text-zinc-400">
                        {tf(lang, "hotChapterRow", { p: c.paragraphs, m: c.mastered, t: c.total })}
                      </span>
                    </span>
                    <Bar done={c.mastered} fading={c.fading} total={c.total} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

async function Chapter({ lang, chapter, title }: { lang: Lang; chapter: string; title: string }) {
  const paras = await hotParagraphs(chapter);
  const mode = ncertTextMode();
  return (
    <section className="flex flex-col gap-3">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-lg font-semibold">{title}</span>
        <Link href={href()} className={linkCls}>
          {t(lang, "readFirstAll")}
        </Link>
      </p>
      <StatusLegend lang={lang} />
      <NcertSource chapterId={chapter} lang={lang} />
      {paras.length === 0 ? (
        <p className="text-sm">{t(lang, "hotChapterNone")}</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {paras.map((p) => (
            <li key={p.chunkId} className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-4">
              <p className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span>{tf(lang, "hotAsked", { n: p.asked, y: p.lastAsked ?? "" })}</span>
                {p.hasCards ? (
                  <Link href={`/cards?pack=paragraph&p=${encodeURIComponent(p.chunkId)}`} className={linkCls}>
                    {t(lang, "hotPractise")}
                  </Link>
                ) : (
                  <span>{t(lang, "hotNoCards")}</span>
                )}
              </p>
              <ul className="flex flex-col gap-1">
                {p.lines.map((l) => (
                  <li key={l.id} className={`rounded px-2 py-1 leading-relaxed ${STATUS_CLS[l.status]}`}>
                    {ncertExcerpt(l.text, mode)}
                  </li>
                ))}
              </ul>
              {p.figures.map((f) => (
                <div key={f.figure} className="rounded-md bg-zinc-50 p-2 text-sm dark:bg-zinc-900">
                  <p>
                    <span className="font-medium">{tf(lang, "hotFigure", { f: f.figure })}</span> {f.caption}
                  </p>
                  {f.labels.length > 0 ? (
                    <p className="mt-1 text-zinc-600 dark:text-zinc-400">
                      {t(lang, "hotLabels")}: {f.labels.join(" · ")}{" "}
                      <span className="text-xs text-zinc-500">({t(lang, "hotLabelsNote")})</span>
                    </p>
                  ) : null}
                </div>
              ))}
            </li>
          ))}
        </ol>
      )}
      <p>
        <Link href={`/ncert/read/${chapter}`} className={linkCls}>
          {t(lang, "readFirstFullChapter")}
        </Link>
      </p>
    </section>
  );
}
