import { redirect } from "next/navigation";
import { JeeHome } from "./JeeHome";
import { cookies } from "next/headers";
/** AI helpers (photo, coach) can take several model calls. */
export const maxDuration = 60;

import { Suspense } from "react";
import Link from "next/link";
import { todayClass, type TodayClass } from "@/lib/agent/classSessionServer";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlanState } from "@/lib/planServer";
import { daysLeft } from "@/lib/plans";
import { TRIAL_WARN_DAYS } from "@/config/plans";
import { getToday } from "@/lib/agent/today";
import { getDashboardStats } from "@/lib/agent/dashboard";
import { DashboardTiles } from "@/app/DashboardTiles";
import { READ_FOR_NINETY } from "@/lib/lines";
import { t, tf, type Lang } from "@/lib/i18n";
import { Shell, Loading, linkCls, secondaryButtonCls } from "@/app/ui";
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
import { predictionSections } from "@/lib/goalTest";
import { PathCard } from "./PathCard";
import { MissionCard, WeekDays } from "./MissionCard";
import { CoordinatorCard } from "./CoordinatorCard";
import { Reminders } from "./Reminders";
import { coordinatorView } from "@/lib/agent/coordinatorServer";
import { recentNotices } from "@/lib/agent/ntaServer";
import { NtaCard } from "./NtaCard";
import { ExamRulesCard, WeekCard } from "./AgentCards";
import { getWellbeingNudge } from "@/lib/wellbeingServer";
import { getPracticeState } from "@/lib/practiceServer";
import { JourneyCard } from "@/app/(student)/journey/JourneyCard";
import { getJourney, nextStep } from "@/lib/journeyServer";

export default function TodayPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Today />
    </Suspense>
  );
}

async function Today() {
  const { user, profile } = await requireStudent("/today");
  const lang = profile.preferredLanguage;
  if (profile.exam === "jee-main") return <JeeHome studentId={user.id} profile={profile} />;
  // first visit: the welcome walkthrough explains the app and the first days (shown once; /welcome marks it seen)
  const { data: seen } = await (await getSupabaseServer()).from("profiles").select("welcome_seen_at").eq("id", user.id).maybeSingle();
  if (seen && !seen.welcome_seen_at) redirect("/welcome");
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
  const journey = consent.tracking ? await getJourney(user.id, lang, "neet").then((j) => nextStep(j, practice?.weak.map((w) => w.chapterId) ?? [])).catch(() => null) : null;
  const nudge = consent.tracking ? await getWellbeingNudge(user.id, now) : "none";
  const goal = consent.tracking ? await goalFor(user.id, now).catch(() => null) : null;
  const [review, rules, path] = consent.tracking
    ? await Promise.all([weeklyReviewFor(user.id, now).catch(() => null), mockRulesFor(user.id).catch(() => []), learningPathFor(user.id).catch(() => null)])
    : [null, [], null];
  const started = consent.tracking ? await startStatus(user.id).catch(() => null) : null;
  const coordinator = consent.tracking ? await coordinatorView(user.id, now).catch(() => null) : null;
  const nta = await recentNotices().catch(() => []);
  const klass = consent.tracking ? await todayClass(user.id).catch(() => null) : null;
  const start = started
    ? { target: profile.targetScore, targetSkipped: (await cookies()).get("goal_skip")?.value === "1", examYear, predicted: !!stats?.prediction, needed: predictionSections(stats?.neededBy ?? {}).reduce((a, x) => a + x.questions, 0), ...started }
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

      {/* Official NTA notices first: dates students must not miss */}
      <NtaCard lang={lang} notices={nta} />

      {/* 1. The plan to the target, first: where they stand, the next checkpoint, and any change the coordinator made */}
      {goal && !(showStart && ((goal.status === "no_goal" && !start?.targetSkipped) || goal.status === "no_data")) && (
        <>
          <h2 className="mt-3 text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "todayPlan")}</h2>
          <GoalCard lang={lang} goal={goal} neededBy={stats?.neededBy ?? {}} />
        </>
      )}
      {coordinator && !showStart && <CoordinatorCard lang={lang} view={coordinator} />}

      {/* 2. One thing to do now */}
      <h2 className="mt-3 text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "todayDoNow")}</h2>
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
        <MissionCard lang={lang} m={m} openAttemptId={v.openAttemptId ?? null} />
      )}
      {journey && (
        <>
          <h2 className="mt-3 text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "joToday")}</h2>
          <JourneyCard lang={lang} next={journey} />
        </>
      )}
      {klass && <TodayClassCard lang={lang} c={klass} />}
      {consent.tracking && profile.missionReminders !== false && <Reminders lang={lang} vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} />}
      {consent.tracking && <ToolsRow lang={lang} mistakesDue={practice?.due.length ?? 0} hasWeak={(practice?.weak.length ?? 0) > 0} />}

      {stats && stats.prediction === null && !m && <DiagnosticCard lang={lang} />}
      {nudge !== "none" && <WellbeingCard lang={lang} nudge={nudge} />}

      {/* 3. The next step the teacher wants */}
      {path && (
        <>
          <h2 className="mt-3 text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "todayNext")}</h2>
          <PathCard lang={lang} path={path} />
        </>
      )}

      {/* 4. Progress */}
      {consent.tracking && <h2 className="mt-3 text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "todayProgressOnly")}</h2>}
      <DashboardTiles lang={lang} streak={v.streak} stats={stats} />

      <WeekDays lang={lang} week={v.week} />

      {review && <WeekCard lang={lang} review={review} />}
      <ExamRulesCard lang={lang} rules={rules} />

      {/* 5. Everything else, folded away */}
      <details id="more-tools" className="group scroll-mt-20 rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <summary className="flex min-h-14 cursor-pointer items-center justify-between px-5 font-semibold text-brand-950 dark:text-white">
          {t(lang, "todayMore")}
          <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="flex flex-col gap-6 px-4 pb-5">
          <Link href="/welcome" className={`${linkCls} text-sm`}>
            {t(lang, "wlAgain")}
          </Link>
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
          appUrl="https://www.infinitemindai.live"
        />
      )}

        </div>
      </details>
    </Shell>
  );
}

/** Today's AI-teacher class, picked from the plan (classSessionServer.todayClass). */
function TodayClassCard({ lang, c }: { lang: Lang; c: TodayClass }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-brand-200 bg-brand-50 p-4 dark:border-brand-800 dark:bg-brand-950/40">
      <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">{t(lang, "todayClassTitle")}</p>
      <p className="text-base font-semibold">{c.title}</p>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, c.doneToday ? "todayClassDone" : "todayClassHelp")}</p>
      <Link href={`/teach/${c.sectionId}`} className="inline-flex min-h-11 items-center justify-center self-start rounded-md bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700">
        ▶ {t(lang, "todayClassStart")}
      </Link>
      <Link href="/teach" className={linkCls}>
        {t(lang, "schedTitle")}
      </Link>
    </section>
  );
}

