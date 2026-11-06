import { cookies } from "next/headers";
/** AI helpers (photo, coach) can take several model calls. */
export const maxDuration = 60;

import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlanState } from "@/lib/planServer";
import { daysLeft } from "@/lib/plans";
import { TRIAL_WARN_DAYS } from "@/config/plans";
import { getToday } from "@/lib/agent/today";
import { getDashboardStats } from "@/lib/agent/dashboard";
import { DashboardTiles } from "@/app/DashboardTiles";
import { READ_FOR_NINETY } from "@/lib/lines";
import { t, tf, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { startTest } from "@/app/(student)/tests/actions";
import { AgentBox } from "@/app/(student)/ask/AgentBox";
import { CoachBox } from "@/app/(student)/ask/CoachBox";
import { examDate, examYearFor } from "@/config/tracks";
import { DiagnosticCard, MarksToGain, QuickActions, TodayHero } from "./Hero";
import { ShareWeek } from "./ShareWeek";
import { PracticeForYou } from "./PracticeForYou";
import { WellbeingCard } from "./WellbeingCard";
import { GoalCard } from "./GoalCard";
import { goalFor, learningPathFor, mockRulesFor, startStatus, weeklyReviewFor } from "@/lib/agent/goal";
import { StartCard, startDone } from "./StartCard";
import { ToolsRow } from "./ToolsRow";
import { PathCard } from "./PathCard";
import { ExamRulesCard, WeekCard } from "./AgentCards";
import { getWellbeingNudge } from "@/lib/wellbeingServer";
import { getPracticeState } from "@/lib/practiceServer";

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
  const now = new Date();
  const plan = await getPlanState(await getSupabaseServer(), user.id, now);
  const trialLeft = plan.source === "trial" && plan.until ? daysLeft(plan.until, now) : null;
  const examYear = examYearFor(profile.studyStage ?? "class12", profile.targetYear, now);
  const daysToExam = daysLeft(examDate(examYear), now);
  const practice = consent.tracking ? await getPracticeState(user.id, lang, now) : null;
  const nudge = consent.tracking ? await getWellbeingNudge(user.id, now) : "none";
  const goal = consent.tracking ? await goalFor(user.id, now).catch(() => null) : null;
  const [review, rules, path] = consent.tracking
    ? await Promise.all([weeklyReviewFor(user.id, now).catch(() => null), mockRulesFor(user.id).catch(() => []), learningPathFor(user.id).catch(() => null)])
    : [null, [], null];
  const started = consent.tracking ? await startStatus(user.id).catch(() => null) : null;
  const start = started
    ? { target: profile.targetScore, targetSkipped: (await cookies()).get("goal_skip")?.value === "1", examYear, predicted: !!stats?.prediction, needed: stats?.questionsToPrediction ?? 0, ...started }
    : null;
  const showStart = !!start && startDone(start).includes(false);

  return (
    <Shell nav title={t(lang, "todayTitle")} lang={lang}>
      <TodayHero lang={lang} name={profile.displayName ?? ""} daysToExam={daysToExam} examYear={examYear} stats={stats} now={now} quiet={showStart} />

      {trialLeft !== null && trialLeft <= TRIAL_WARN_DAYS && (
        <p className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm dark:border-brand-800 dark:bg-brand-950/40">
          {tf(lang, "trialEnding", { n: trialLeft })}{" "}
          <Link href="/plans" className={linkCls}>
            {t(lang, "seePlans")}
          </Link>
        </p>
      )}

      {showStart && start && <StartCard lang={lang} s={start} />}

      {consent.tracking && <ToolsRow lang={lang} mistakesDue={practice?.due.length ?? 0} hasWeak={(practice?.weak.length ?? 0) > 0} />}

      {/* 1. One thing to do now */}
      <h2 className="mt-2 text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{t(lang, "todayDoNow")}</h2>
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
        <section id="mission" className="scroll-mt-20 flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] md:p-6 dark:border-zinc-800 dark:bg-zinc-900">
          <p className="self-start rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">{t(lang, `mk_${m.kind}` as MsgKey)}</p>
          {m.focus.length > 0 && <p className="text-lg font-semibold leading-snug text-brand-950 md:text-xl dark:text-white">{m.focus.map((f) => f.name).join(" · ")}</p>}
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "missionQuestions", { q: m.questions, t: m.minutes })}</p>

          <details>
            <summary className="cursor-pointer text-sm font-semibold text-brand-700 dark:text-brand-300">{t(lang, "whyThis")}</summary>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {m.reasons.map((r, i) => (
                <li key={i}>{tf(lang, r.key as MsgKey, r.vars ?? {})}</li>
              ))}
            </ul>
          </details>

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
                <button type="submit" className={`${buttonCls} min-h-11`}>
                  {t(lang, "missionStart")}
                </button>
              </form>
            )
          )}
        </section>
      )}


      {stats && stats.prediction === null && !m && <DiagnosticCard lang={lang} />}
      {nudge !== "none" && <WellbeingCard lang={lang} nudge={nudge} />}

      {/* 2. The next step the teacher wants */}
      {path && (
        <>
          <h2 className="mt-2 text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{t(lang, "todayNext")}</h2>
          <PathCard lang={lang} path={path} />
        </>
      )}

      {/* 3. Goal and progress */}
      {consent.tracking && <h2 className="mt-2 text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{t(lang, "todayProgress")}</h2>}
      {goal && !(showStart && ((goal.status === "no_goal" && !start?.targetSkipped) || goal.status === "no_data")) && (
        <GoalCard
          lang={lang}
          goal={goal}
          neededBy={stats?.neededBy ?? {}}
        />
      )}
      <DashboardTiles lang={lang} streak={v.streak} stats={stats} />

      <section className="flex flex-col gap-2" aria-label={t(lang, "tileStreak")}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
          <p>{tf(lang, "weekStrip", { n: v.week.filter((d) => d.status === "done").length })}</p>
          <p className="flex items-center gap-3 text-xs">
            <span className="flex items-center gap-1">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              {t(lang, "weekDone")}
            </span>
            <span className="flex items-center gap-1">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-red-400" />
              {t(lang, "weekMissed")}
            </span>
          </p>
        </div>
        <div className="flex gap-2" aria-hidden>
          {v.week.map((d) => (
            <span key={d.date} title={`${d.date}: ${d.status}`} className={`h-3 flex-1 rounded ${DOT[d.status]}`} />
          ))}
        </div>
      </section>

      {review && <WeekCard lang={lang} review={review} />}
      <ExamRulesCard lang={lang} rules={rules} />

      {/* 4. Everything else, folded away */}
      <details id="more-tools" className="group scroll-mt-20 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <summary className="flex min-h-14 cursor-pointer items-center justify-between px-5 font-semibold text-brand-950 dark:text-white">
          {t(lang, "todayMore")}
          <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="flex flex-col gap-6 px-4 pb-5">
          {stats && stats.prediction === null && m && <DiagnosticCard lang={lang} />}
          {practice && <PracticeForYou lang={lang} state={practice} />}
      {consent.tracking && (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand-300 bg-brand-50 p-5 shadow-[0_2px_8px_rgba(14,20,64,0.10)] dark:border-brand-700 dark:bg-brand-950/40">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "agentTitle")}</h2>
          <AgentBox lang={lang} />
          <div className="border-t border-brand-200 pt-3 dark:border-brand-800">
            <CoachBox lang={lang} />
          </div>
          <Link href="/ask" className={`${secondaryButtonCls} self-start`}>
            {t(lang, "askTitle")} →
          </Link>
        </section>
      )}

      <Link
        href="/ncert/first"
        className="flex flex-col gap-1 rounded-2xl bg-brand-950 p-5 text-white shadow-[0_2px_8px_rgba(14,20,64,0.18)] hover:bg-brand-900"
      >
        <span className="font-semibold">{t(lang, "ourWayTitle")}</span>
        <span className="text-sm leading-relaxed text-brand-100">
          {tf(lang, "ourWayText", { p: READ_FOR_NINETY.held.physics, c: READ_FOR_NINETY.held.chemistry, z: READ_FOR_NINETY.held.biology })}
        </span>
        <span className="mt-1 text-sm font-semibold text-brand-200 underline underline-offset-2">{t(lang, "ourWayCta")}</span>
        <span className="text-xs text-brand-200">{t(lang, "ourWayNote")}</span>
      </Link>

          <QuickActions lang={lang} />
          {stats && <MarksToGain lang={lang} gains={stats.gains} />}
      {consent.tracking && (
        <ShareWeek
          lang={lang}
          daysDone={v.week.filter((d) => d.status === "done").length}
          streak={v.streak}
          low={stats?.prediction?.low ?? null}
          high={stats?.prediction?.high ?? null}
          appUrl="https://www.infinitmindai.co.in"
        />
      )}

        </div>
      </details>
    </Shell>
  );
}
