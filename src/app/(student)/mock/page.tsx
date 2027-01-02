import { Suspense } from "react";
import { JeeMock } from "@/app/jee/JeeMock";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getMockView } from "@/lib/agent/weeklyMock";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { startTest, startYearMock } from "@/app/(student)/tests/actions";
import { yearMockOptions, yearMockScores } from "@/lib/agent/yearMockServer";
import { RANK_YEAR } from "@/config/neetRank";

export default function MockPage({ searchParams }: { searchParams: Promise<{ ym?: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Mock searchParams={searchParams} />
    </Suspense>
  );
}

async function Mock({ searchParams }: { searchParams: Promise<{ ym?: string; adv?: string }> }) {
  const { user, profile } = await requireStudent("/mock");
  const { ym, adv } = await searchParams;
  if (profile.exam === "jee-main") return <JeeMock profile={profile} userId={user.id} error={adv} />;
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  const [v, years, scores] = await Promise.all([getMockView(), yearMockOptions().catch(() => []), consent.tracking ? yearMockScores(user.id).catch(() => new Map()) : Promise.resolve(new Map())]);
  const closes = v.closesAt
    ? new Date(Date.parse(v.closesAt) - 1000).toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", { weekday: "long", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })
    : "";
  const maxCount = Math.max(1, ...v.histogram.map((h) => h.students));

  return (
    <Shell nav title={t(lang, "mockTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "mockHelp")}</p>
      <section className="flex flex-col gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
        <p className="font-semibold">{v.title}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">90 · 90 min · +4 / −1 · {tf(lang, "mockCloses", { d: closes })}</p>
        {v.rank && (
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-lg font-semibold tabular-nums">
            <span>{tf(lang, "mockRank", { r: v.rank.rank, n: v.rank.participants })}</span>
            <span>{tf(lang, "mockPercentile", { p: v.rank.percentile.toFixed(1) })}</span>
            <span>{tf(lang, "mockScore", { s: v.rank.score, m: v.rank.maxScore })}</span>
          </div>
        )}
        {v.rank && v.rank.participants < 20 && <p className="text-xs text-zinc-500">{t(lang, "mockEarly")}</p>}
        {!consent.tracking ? (
          <p className="text-sm">
            {t(lang, "needConsentForTests")}{" "}
            <Link href="/profile" className={linkCls}>
              {t(lang, "openProfile")}
            </Link>
          </p>
        ) : v.state === "in_progress" && v.attemptId ? (
          <Link href={`/attempts/${v.attemptId}`} className={`${buttonCls} self-start`}>
            {t(lang, "mockResume")}
          </Link>
        ) : v.state === "submitted" && v.attemptId ? (
          <Link href={`/attempts/${v.attemptId}/report`} className={`${secondaryButtonCls} self-start`}>
            {t(lang, "mockSeeReport")}
          </Link>
        ) : (
          <form action={startTest}>
            <input type="hidden" name="testId" value={v.testId} />
            <button type="submit" className={buttonCls}>
              {t(lang, "mockStart")}
            </button>
          </form>
        )}
      </section>


      {years.length > 0 && (
        <section id="papers" className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "ymTitle")}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "ymHelp", { year: RANK_YEAR })}</p>
          {ym && <p className="text-sm text-red-700 dark:text-red-400">{t(lang, ym === "errBuildLimit" ? "errBuildLimit" : "ymNone")}</p>}
          <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
            {years.map((y) => {
              const done = scores.get(y.title);
              return (
                <li key={y.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="flex flex-col">
                    <span className="font-semibold">{y.name}</span>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">{y.filled === 0 ? t(lang, "ymAllOriginal") : tf(lang, "ymFilled", { o: y.original, f: y.filled })}</span>
                    {done && (
                      <Link href={`/attempts/${done.attemptId}/report`} className={`${linkCls} text-xs`}>
                        {tf(lang, "ymBest", { s: done.score })}
                      </Link>
                    )}
                  </div>
                  {consent.tracking && (
                    <form action={startYearMock}>
                      <input type="hidden" name="source" value={y.key} />
                      <button type="submit" className={done ? secondaryButtonCls : buttonCls}>
                        {t(lang, done ? "ymRetake" : "ymStart")}
                      </button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {v.histogram.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "mockDistribution")}</h2>
          <ul className="flex flex-col gap-1 text-xs">
            {v.histogram.map((h) => (
              <li key={h.from} className="flex items-center gap-2">
                <span className="w-20 tabular-nums">
                  {h.from}–{h.to}
                </span>
                <span className="h-3 rounded bg-brand-600" style={{ width: `${(h.students / maxCount) * 70}%` }} />
                <span className="tabular-nums text-zinc-500">{tf(lang, "mockStudents", { n: h.students })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {v.past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "mockPast")}</h2>
          <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {v.past.map((p) => (
              <li key={p.title} className="flex justify-between gap-2 py-2">
                <span>{p.title}</span>
                <span className="tabular-nums text-zinc-600 dark:text-zinc-400">
                  {p.rank !== null ? (
                    <>
                      {tf(lang, "mockRank", { r: p.rank, n: p.participants ?? 0 })} · {p.score}/{p.maxScore}
                      {p.attemptId && (
                        <>
                          {" · "}
                          <Link href={`/attempts/${p.attemptId}/report`} className={linkCls}>
                            {t(lang, "viewSubmission")}
                          </Link>
                        </>
                      )}
                    </>
                  ) : (
                    t(lang, "mockNotTaken")
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link href="/predict" className={linkCls}>
        {t(lang, "predictTitle")} →
      </Link>
    </Shell>
  );
}
