import { t, tf, type Lang } from "@/lib/i18n";
import { buttonCls, secondaryButtonCls } from "@/app/ui";
import { MAX_REVISION } from "@/lib/practiceInsights";
import type { PracticeState } from "@/lib/practiceServer";
import { startMistakeRevision, startWeakPractice } from "@/app/(student)/tests/actions";

const cardCls = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";

function shortDate(iso: string, lang: Lang): string {
  return new Date(iso).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short" });
}

/** Spaced mistake revision, plus (optionally) a weak-chapter test. Built from the student's own marked tests. */
export function PracticeForYou({ lang, state, showWeak = true }: { lang: Lang; state: PracticeState; showWeak?: boolean }) {
  const due = state.due.length;
  const n = Math.min(due, MAX_REVISION);
  return (
    <section className="flex flex-col gap-3">
      {showWeak && <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "pfTitle")}</h2>}
      <div className={`grid gap-3 ${showWeak ? "sm:grid-cols-2" : ""}`}>
        <div className={cardCls}>
          <h3 className="flex items-center gap-2 font-semibold text-brand-950 dark:text-white">
            {t(lang, "pfRevTitle")}
            {due > 0 && <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white tabular-nums">{due}</span>}
          </h3>
          {due > 0 ? (
            <>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "pfRevDue", { n: due })}</p>
              <form action={startMistakeRevision}>
                <button type="submit" className={buttonCls}>
                  {tf(lang, "pfRevButton", { n })}
                </button>
              </form>
            </>
          ) : (
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {state.tracked > 0 ? t(lang, "pfRevNone") : t(lang, "pfRevEmpty")}
              {state.nextDue && <> {tf(lang, "pfRevNext", { date: shortDate(state.nextDue, lang) })}</>}
            </p>
          )}
        </div>

        {showWeak && (
          <div className={cardCls}>
            <h3 className="font-semibold text-brand-950 dark:text-white">{t(lang, "pfWeakTitle")}</h3>
            {state.weak.length > 0 ? (
              <>
                <ul className="flex flex-col gap-1.5 text-sm">
                  {state.weak.map((w) => (
                    <li key={w.chapterId} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate">{w.name}</span>
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-900 dark:bg-amber-950 dark:text-amber-200">
                        {tf(lang, "pfAccuracy", { p: Math.round(w.accuracy * 100) })}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-zinc-500">{t(lang, "pfWeakHelp")}</p>
                <form action={startWeakPractice}>
                  <button type="submit" className={secondaryButtonCls}>
                    {t(lang, "pfWeakButton")}
                  </button>
                </form>
              </>
            ) : (
              <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "pfWeakEmpty")}</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
