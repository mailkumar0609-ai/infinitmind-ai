import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getToday } from "@/lib/agent/today";
import { getDashboardStats } from "@/lib/agent/dashboard";
import { DashboardTiles } from "@/app/DashboardTiles";
import { t, tf, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { startTest } from "@/app/(student)/tests/actions";
import { AgentBox } from "@/app/(student)/ask/AgentBox";

export default function TodayPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Today />
    </Suspense>
  );
}

const DOT: Record<string, string> = {
  done: "bg-emerald-600",
  ready: "bg-zinc-300 dark:bg-zinc-600",
  started: "bg-amber-500",
  expired: "bg-red-400",
  none: "bg-zinc-100 dark:bg-zinc-800",
};

async function Today() {
  const { user, profile } = await requireStudent("/today");
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  const v = await getToday(user.id, consent.tracking);
  const m = v.mission;
  const stats = consent.tracking ? await getDashboardStats(user.id, true) : null;

  return (
    <Shell nav title={t(lang, "todayTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "todayHelp")}</p>

      {!consent.tracking ? (
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      ) : !m ? (
        <p className="text-sm">
          {t(lang, "missionNone")}{" "}
          <Link href="/tests/new" className={linkCls}>
            {t(lang, "buildYourOwn")}
          </Link>
        </p>
      ) : (
        <section className="flex flex-col gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
          <p className="text-xs font-semibold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">{t(lang, `mk_${m.kind}` as MsgKey)}</p>
          {m.focus.length > 0 && <p className="text-lg font-semibold">{m.focus.map((f) => f.name).join(" · ")}</p>}
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "missionQuestions", { q: m.questions, t: m.minutes })}</p>

          <div>
            <p className="text-sm font-medium">{t(lang, "whyThis")}</p>
            <ul className="list-disc pl-5 text-sm">
              {m.reasons.map((r, i) => (
                <li key={i}>{tf(lang, r.key as MsgKey, r.vars ?? {})}</li>
              ))}
            </ul>
          </div>

          {m.status === "done" ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-medium">{tf(lang, "missionDone", { s: m.score ?? 0, m: m.maxScore ?? 0 })}</p>
              {m.attemptId && (
                <Link href={`/attempts/${m.attemptId}/report`} className={secondaryButtonCls}>
                  {t(lang, "viewSubmission")}
                </Link>
              )}
            </div>
          ) : v.openAttemptId ? (
            <Link href={`/attempts/${v.openAttemptId}`} className={`${buttonCls} self-start`}>
              {t(lang, "missionResume")}
            </Link>
          ) : (
            m.testId && (
              <form action={startTest}>
                <input type="hidden" name="testId" value={m.testId} />
                <button type="submit" className={buttonCls}>
                  {t(lang, "missionStart")}
                </button>
              </form>
            )
          )}
        </section>
      )}

      <DashboardTiles lang={lang} streak={v.streak} stats={stats} />

      <section className="flex flex-col gap-2" aria-label={t(lang, "tileStreak")}>
        <div className="flex gap-2" aria-hidden>
          {v.week.map((d) => (
            <span key={d.date} title={`${d.date}: ${d.status}`} className={`h-3 flex-1 rounded ${DOT[d.status]}`} />
          ))}
        </div>
      </section>

      {consent.tracking && (
        <section className="flex flex-col gap-2 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <h2 className="text-lg font-semibold">{t(lang, "agentTitle")}</h2>
          <AgentBox lang={lang} />
          <Link href="/ask" className={linkCls}>
            {t(lang, "askTitle")} →
          </Link>
        </section>
      )}
    </Shell>
  );
}
