import Link from "next/link";
import { deleteRealResult, saveRealResult } from "@/app/(student)/predict/actions";
import { inputCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { MAX_SCORE, shownBefore, type ResultExam } from "@/lib/realResults";
import { myResults } from "@/lib/realResultsServer";

const NAME: Record<ResultExam, MsgKey> = { neet: "rrNeet", "jee-main": "rrMain", "jee-advanced": "rrAdvanced" };

/** After the exam: the student's official score next to the range the app had shown. Optional, and can be deleted. */
export async function RealResult({ lang, exams, bad }: { lang: Lang; exams: ResultExam[]; bad?: boolean }) {
  const { results, shown } = await myResults(exams);
  return <RealResultView lang={lang} exams={exams} bad={bad} results={results} shown={shown} />;
}

export function RealResultView({ lang, exams, bad, results, shown }: { lang: Lang; exams: ResultExam[]; bad?: boolean } & Awaited<ReturnType<typeof myResults>>) {
  return (
    <section id="real" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "rrTitle")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t(lang, "rrHelp")}{" "}
        <Link href="/prediction-record" className={linkCls}>{t(lang, "rrRecord")}</Link>
      </p>
      {results.map((r) => {
        const s = shownBefore(shown.filter((x) => x.exam === r.exam), r.exam_date);
        return (
          <div key={`${r.exam}${r.exam_date}`} className="flex flex-col gap-1 rounded-xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800/50">
            <p className="font-semibold tabular-nums">{tf(lang, "rrScore", { e: t(lang, NAME[r.exam]), d: r.exam_date, s: r.score, m: r.max_score })}</p>
            <p>{!s ? t(lang, "rrNoRange") : tf(lang, r.score > s.high ? "rrAbove" : r.score < s.low ? "rrBelow" : "rrInside", { a: s.low, b: s.high })}</p>
            <form action={deleteRealResult}>
              <input type="hidden" name="exam" value={r.exam} />
              <input type="hidden" name="date" value={r.exam_date} />
              <button className={`${linkCls} min-h-11`}>{t(lang, "rrDelete")}</button>
            </form>
          </div>
        );
      })}
      <details>
        <summary className="min-h-11 cursor-pointer content-center font-semibold">{t(lang, "rrAdd")}</summary>
        <form action={saveRealResult} className="grid gap-3 pt-2 sm:grid-cols-3">
          {exams.length === 1 ? <input type="hidden" name="exam" value={exams[0]} /> : (
            <label className="flex flex-col gap-1 text-sm font-medium">
              {t(lang, "rrExam")}
              <select name="exam" className={inputCls}>{exams.map((e) => <option key={e} value={e}>{t(lang, NAME[e])} ({MAX_SCORE[e]})</option>)}</select>
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "rrDate")}
            <input type="date" name="date" required min="2026-01-01" className={inputCls} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t(lang, "rrMarks")}
            <input name="score" required inputMode="numeric" className={inputCls} />
          </label>
          <button className={`${secondaryButtonCls} sm:col-span-3`}>{t(lang, "rrSave")}</button>
        </form>
      </details>
      {bad && <p className="text-sm text-red-600">{t(lang, "rrBad")}</p>}
    </section>
  );
}
