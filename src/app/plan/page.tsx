import { Suspense } from "react";
import Link from "next/link";
import { requireStudent } from "@/lib/auth/dal";
import { getPlan } from "@/lib/tests/plan";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";

/** Probability above which a concept is labelled a high-probability topic (CLAUDE.md rule 9 wording). */
const HIGH = 0.7;

export default function PlanPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Plan />
    </Suspense>
  );
}

async function Plan() {
  const { profile } = await requireStudent("/plan");
  const lang = profile.preferredLanguage;
  const plan = await getPlan(lang);
  const pct = (x: number) => Math.round(x * 100);

  return (
    <Shell title={t(lang, "planTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "planHelp")}</p>
      {!plan.hasHistory && <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">{t(lang, "noStrengthYet")}</p>}

      <ol className="flex flex-col gap-3">
        {plan.days.map((d) => (
          <li key={d.day} className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <p className="text-sm font-semibold">{tf(lang, "planDay", { n: d.day })}</p>
            {d.kind === "mock" ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span>{t(lang, "planMock")}</span>
                <Link href="/tests/new" className={linkCls}>
                  {t(lang, "planBuildMock")}
                </Link>
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {d.items.map((i) => (
                  <li key={i.conceptId} className="text-sm">
                    <p className="font-medium">
                      {i.name}{" "}
                      {i.probability >= HIGH && (
                        <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-normal dark:bg-amber-900/50">
                          {t(lang, "highProbability")}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {i.chapterName} · {tf(lang, "strengthLabel", { p: pct(i.mastery) })}
                    </p>
                    <p className="flex flex-wrap gap-3">
                      <Link href={`/ncert?q=${encodeURIComponent(i.name)}&chapter=${i.chapterId}`} className={linkCls}>
                        {t(lang, "planRead")}
                      </Link>
                      <Link href={`/tests/new?chapter=${i.chapterId}`} className={linkCls}>
                        {t(lang, "planPractice")}
                      </Link>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>

      {plan.weakest.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold">{t(lang, "strengthTitle")}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "strengthHelp")}</p>
          <ul className="flex flex-col gap-2">
            {plan.weakest.map((w) => (
              <li key={w.conceptId} className="text-sm">
                <div className="flex justify-between gap-2">
                  <span>
                    {w.name} <span className="text-xs text-zinc-500">· {w.chapterName}</span>
                  </span>
                  <span className="tabular-nums">{pct(w.mastery)}%</span>
                </div>
                <div className="h-2 rounded bg-zinc-200 dark:bg-zinc-800" aria-hidden>
                  <div className="h-2 rounded bg-emerald-600" style={{ width: `${pct(w.mastery)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link href="/tests" className={`${buttonCls} self-start`}>
        {t(lang, "backToTests")}
      </Link>
    </Shell>
  );
}
