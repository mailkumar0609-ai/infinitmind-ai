import { Suspense } from "react";
import Link from "next/link";
import { JeeProgress } from "@/app/jee/JeeProgress";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getDashboardStats } from "@/lib/agent/dashboard";
import { getPlan } from "@/lib/tests/plan";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";
import { DashboardTiles } from "@/app/DashboardTiles";

/** One place for "how am I doing": score range, NCERT coverage, mock, where the marks are, weakest topics, next days. */
export default function ProgressPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Progress />
    </Suspense>
  );
}

const sectionCls = "flex flex-col gap-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900";

async function Progress() {
  const { user, profile } = await requireStudent("/progress");
  const lang = profile.preferredLanguage;
  if (profile.exam === "jee-main") return <JeeProgress studentId={user.id} profile={profile} />;
  const consent = await getConsentState(profile);
  if (!consent.tracking) {
    return (
      <Shell nav title={t(lang, "progressTitle")} lang={lang}>
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      </Shell>
    );
  }
  const [stats, plan] = await Promise.all([getDashboardStats(user.id, true), getPlan(lang)]);
  const pct = (x: number) => Math.round(x * 100);
  const nextDays = plan.days.slice(0, 3);

  return (
    <Shell nav title={t(lang, "progressTitle")} lang={lang} wide>
      <DashboardTiles lang={lang} stats={stats} />

      {stats.gains.length > 0 && (
        <section className={sectionCls}>
          <h2 className="text-base font-semibold">{t(lang, "predictGains")}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {stats.gains.map((g) => (
              <li key={g.chapterId}>
                {tf(lang, "predictGainRow", { name: g.name, m: g.marks, a: pct(g.accuracy) })}{" "}
                <Link href={`/tests/new?chapter=${g.chapterId}`} className={linkCls}>
                  {t(lang, "planPractice")}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/predict" className={`${linkCls} self-start text-sm`}>
            {t(lang, "seeDetails")}
          </Link>
        </section>
      )}

      <section className={sectionCls}>
        <h2 className="text-base font-semibold">{t(lang, "strengthTitle")}</h2>
        {plan.weakest.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "noStrengthYet")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {plan.weakest.slice(0, 5).map((w) => (
              <li key={w.conceptId} className="flex flex-col gap-1 text-sm">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{w.name}</span>
                  <span className="shrink-0 tabular-nums text-zinc-500">{pct(w.mastery)}%</span>
                </div>
                <div className="h-1.5 rounded bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                  <div className="h-1.5 rounded bg-emerald-600" style={{ width: `${pct(w.mastery)}%` }} />
                </div>
                <span className="text-xs text-zinc-500">{w.chapterName}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={sectionCls}>
        <h2 className="text-base font-semibold">{t(lang, "planTitle")}</h2>
        <ol className="flex flex-col gap-2 text-sm">
          {nextDays.map((d) => (
            <li key={d.day}>
              <span className="font-medium">{tf(lang, "planDay", { n: d.day })}: </span>
              {d.kind === "mock" ? t(lang, "planMock") : d.items.map((i) => i.name).join(", ")}
            </li>
          ))}
        </ol>
        <Link href="/plan" className={`${linkCls} self-start text-sm`}>
          {t(lang, "seeDetails")}
        </Link>
      </section>

      <p className="flex flex-wrap gap-4 text-sm">
        <Link href="/coverage" className={linkCls}>
          {t(lang, "coverageLink")}
        </Link>
      </p>
    </Shell>
  );
}
