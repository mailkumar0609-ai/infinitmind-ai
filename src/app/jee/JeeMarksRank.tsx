import Link from "next/link";
import { rankFromMarks, showPercentile } from "@/lib/admissions/jeeRank";
import { t, tf, type Lang } from "@/lib/i18n";
import { linkCls } from "@/app/ui";

const fmt = (n: number) => n.toLocaleString("en-IN");

/** JEE Main marks (or a likely range) → percentile and rank as a range, with a way to the college page. Always an estimate. */
export function JeeMarksRank({ lang, low, high = low }: { lang: Lang; low: number; high?: number }) {
  const r = rankFromMarks(low, high);
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "jcoMarksTitle")}</h2>
      {r ? (
        <>
          <p className="text-sm">{tf(lang, "jcoMarksLine", { a: showPercentile(r.pLow), b: showPercentile(r.pHigh), x: fmt(r.best), y: fmt(r.worst) })}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "jcoMarksNote")}</p>
          <Link href={`/colleges?marks=${Math.round((low + Math.min(300, high)) / 2)}`} className={`self-start text-sm ${linkCls}`}>
            {t(lang, "jcoMarksLink")}
          </Link>
        </>
      ) : (
        <p className="text-sm">{t(lang, "jcoMarksLow")}</p>
      )}
    </section>
  );
}
