import { Suspense } from "react";
import { GROUPS, groupOfChapter, isChapterId } from "@/config/neetPattern";
import Link from "next/link";
import { requireNeetStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { readFirstLines, readFirstSummary } from "@/lib/lines/server";
import {
  READ_BUDGETS,
  READ_FIRST_BACKTEST,
  READ_FOR_NINETY,
  parseBudget,
  type ReadBudget,
} from "@/lib/lines";
import { activeModels } from "@/lib/models";
import { t, tf, type Lang } from "@/lib/i18n";
import { Shell, Loading, STATUS_CLS, StatusLegend, linkCls } from "@/app/ui";
import { ncertTextMode } from "@/config/content";
import { ncertExcerpt } from "@/lib/ncertText";
import { NcertSource } from "../NcertSource";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default function ReadFirstPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <ReadFirst searchParams={searchParams} />
    </Suspense>
  );
}

const href = (b: ReadBudget, chapter?: string) =>
  `/ncert/first?b=${b}${chapter ? `&chapter=${chapter}` : ""}`;

function Bar({
  done,
  fading,
  total,
}: {
  done: number;
  fading: number;
  total: number;
}) {
  const w = (n: number) => `${total ? Math.round((100 * n) / total) : 0}%`;
  return (
    <div
      className="flex h-2 overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800"
      aria-hidden
    >
      <div className="bg-emerald-600" style={{ width: w(done) }} />
      <div className="bg-orange-400" style={{ width: w(fading) }} />
    </div>
  );
}

function BudgetSwitch({
  lang,
  budget,
  chapter,
}: {
  lang: Lang;
  budget: ReadBudget;
  chapter?: string;
}) {
  return (
    <nav
      aria-label={t(lang, "readFirstBudgetLabel")}
      className="flex flex-col gap-1"
    >
      <span className="text-xs text-zinc-500">
        {t(lang, "readFirstBudgetLabel")}
      </span>
      <div className="flex w-fit overflow-hidden rounded-md border border-zinc-300 text-sm dark:border-zinc-700">
        {READ_BUDGETS.map((b) => (
          <Link
            key={b}
            href={href(b, chapter)}
            aria-current={b === budget ? "page" : undefined}
            className={`px-3 py-1.5 tabular-nums ${b === budget ? "bg-brand-700 text-white dark:bg-brand-600" : "hover:bg-zinc-100 dark:hover:bg-zinc-800"}`}
          >
            {tf(lang, "readFirstBudget", { b })}
          </Link>
        ))}
      </div>
    </nav>
  );
}

async function ReadFirst({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { profile } = await requireNeetStudent("/ncert/first", "/ncert");
  const lang = profile.preferredLanguage;
  const budget = parseBudget(sp.b);
  const rawChapter = Array.isArray(sp.chapter) ? sp.chapter[0] : sp.chapter;
  const chapter =
    rawChapter && isChapterId(rawChapter) ? rawChapter : undefined;

  const supabase = await getSupabaseServer();
  const [{ data: chapters }, summary, models] = await Promise.all([
    supabase
      .from("chapters")
      .select("id, name_en, name_hi, ncert_class, ncert_chapter_no"),
    readFirstSummary(budget),
    activeModels(supabase),
  ]);
  const title = new Map(
    (chapters ?? []).map((c) => [
      c.id as string,
      `${c.ncert_class}.${c.ncert_chapter_no} ${(lang === "hi" && c.name_hi) || c.name_en}`,
    ]),
  );

  return (
    <Shell nav title={t(lang, "readFirstTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {tf(lang, "readFirstHelp", { y: models.line.targetYear })}
      </p>
      <div className="text-sm">
        <p>{t(lang, "readFirstTrackIntro")}</p>
        <ul className="list-disc pl-5">
          {GROUPS.map((g) => (
            <li key={g}>
              {tf(lang, "readFirstTrack", {
                s: t(lang, g),
                b: budget,
                h: READ_FIRST_BACKTEST[g][budget],
              })}
            </li>
          ))}
        </ul>
        <p className="mt-2">
          {tf(lang, "readFirstNinety", {
            b: READ_FOR_NINETY.budget,
            p: READ_FOR_NINETY.held.physics,
            c: READ_FOR_NINETY.held.chemistry,
            z: READ_FOR_NINETY.held.biology,
          })}
        </p>
      </div>
      <BudgetSwitch lang={lang} budget={budget} chapter={chapter} />
      {summary.length === 0 ? (
        <p className="text-sm">{t(lang, "readFirstEmpty")}</p>
      ) : chapter ? (
        <ChapterList
          lang={lang}
          budget={budget}
          chapter={chapter}
          title={title.get(chapter) ?? chapter}
        />
      ) : (
        <Overview lang={lang} budget={budget} summary={summary} title={title} />
      )}
    </Shell>
  );
}

function Overview(props: {
  lang: Lang;
  budget: ReadBudget;
  summary: Awaited<ReturnType<typeof readFirstSummary>>;
  title: Map<string, string>;
}) {
  const { lang, budget, summary, title } = props;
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
          <span className="text-sm">
            {tf(lang, "readFirstMeter", { b: budget })}
          </span>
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
                  <Link
                    href={href(budget, c.chapterId)}
                    className="flex flex-col gap-1 rounded-md p-1 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                  >
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">
                        {title.get(c.chapterId) ?? c.chapterId}
                      </span>
                      <span className="shrink-0 tabular-nums text-zinc-600 dark:text-zinc-400">
                        {tf(lang, "readFirstChapterRow", {
                          m: c.mastered,
                          t: c.total,
                        })}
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

async function ChapterList({
  lang,
  budget,
  chapter,
  title,
}: {
  lang: Lang;
  budget: ReadBudget;
  chapter: string;
  title: string;
}) {
  const lines = await readFirstLines(budget, chapter);
  const mode = ncertTextMode();
  return (
    <section className="flex flex-col gap-3">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-lg font-semibold">{title}</span>
        <Link href={href(budget)} className={linkCls}>
          {t(lang, "readFirstAll")}
        </Link>
      </p>
      <StatusLegend lang={lang} />
      <NcertSource chapterId={chapter} lang={lang} />
      {lines.length === 0 ? (
        <p className="text-sm">{t(lang, "readFirstChapterNone")}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {lines.map((l) => (
            <li
              key={l.id}
              className={`rounded-md border border-zinc-200 px-3 py-2 dark:border-zinc-800 ${STATUS_CLS[l.status]}`}
            >
              <p className="leading-relaxed">{ncertExcerpt(l.text, mode)}</p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                {l.asked > 0
                  ? tf(lang, "readFirstAsked", {
                      n: l.asked,
                      y: l.lastAsked ?? "",
                    })
                  : t(lang, "readFirstNotAsked")}
              </p>
            </li>
          ))}
        </ol>
      )}
      <p className="flex gap-4">
        <Link href={`/ncert/read/${chapter}`} className={linkCls}>
          {t(lang, "readFirstFullChapter")}
        </Link>
        <Link href="/cards?pack=repeat" className={linkCls}>
          {t(lang, "cardsPackRepeat")}
        </Link>
      </p>
    </section>
  );
}
