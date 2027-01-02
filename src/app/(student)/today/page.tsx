import { redirect } from "next/navigation";
import { JeeHome } from "./JeeHome";
import { cookies } from "next/headers";
/** AI helpers (photo, coach) can take several model calls. */
export const maxDuration = 60;

import { Suspense } from "react";
import Link from "next/link";
import { todayClass, type TodayClass } from "@/lib/agent/classSessionServer";
import { getConsentState, requireStudent, type StudentProfile } from "@/lib/auth/dal";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlanState } from "@/lib/planServer";
import { daysLeft } from "@/lib/plans";
import { TRIAL_WARN_DAYS } from "@/config/plans";
import { getToday, type TodayView } from "@/lib/agent/today";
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
import { predictionSections } from "@/lib/goalTest";
import { PathCard } from "./PathCard";
import { MissionCard, WeekDays } from "./MissionCard";
import { CoordinatorCard } from "./CoordinatorCard";
import { Reminders } from "./Reminders";
import { coordinatorView, type CoordinatorView } from "@/lib/agent/coordinatorServer";
import { recentNotices } from "@/lib/agent/ntaServer";
import { NtaCard } from "./NtaCard";
import { Doors } from "./MainCard";
import { More, TodayTop } from "./TodayTop";
import { ExamRulesCard, WeekCard } from "./AgentCards";
import { getWellbeingNudge } from "@/lib/wellbeingServer";
import { getPracticeState, type PracticeState } from "@/lib/practiceServer";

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
  const { tracking } = await getConsentState(profile);
  const now = new Date();
  const [v, practice, plan, coordinator, nta] = await Promise.all([
    getToday(user.id, tracking),
    tracking ? getPracticeState(user.id, lang, now) : null,
    getPlanState(await getSupabaseServer(), user.id, now),
    tracking ? coordinatorView(user.id, now).catch(() => null) : null,
    recentNotices().catch(() => []),
  ]);
  const trialLeft = plan.source === "trial" && plan.until ? daysLeft(plan.until, now) : null;
  const examYear = examYearFor(profile.studyStage ?? "class12", profile.targetYear, now);
  const asks = coordinator?.adjustments.some((a) => a.status === "pending") ?? false;

  return (
    <Shell nav title={t(lang, "todayTitle")} lang={lang}>
      <TodayHero lang={lang} name={profile.displayName ?? ""} daysToExam={daysLeft(examDate(examYear), now)} examYear={examYear} stats={null} now={now} quiet />

      {trialLeft !== null && trialLeft <= TRIAL_WARN_DAYS && (
        <p className="rounded-xl border border-brand-200 bg-brand-50 p-3 text-sm dark:border-brand-800 dark:bg-brand-950/40">
          {tf(lang, "trialEnding", { n: trialLeft })}{" "}
          <Link href="/plans" className={linkCls}>
            {t(lang, "seePlans")}
          </Link>
        </p>
      )}
      {/* Official NTA notices: dates students must not miss */}
      <NtaCard lang={lang} notices={nta} />

      {tracking ? (
        <TodayTop lang={lang} studentId={user.id} exam="neet" view={v} practice={practice} />
      ) : (
        <>
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
            {t(lang, "needConsentForTests")}{" "}
            <Link href="/profile" className={linkCls}>
              {t(lang, "openProfile")}
            </Link>
          </p>
          <Doors lang={lang} />
        </>
      )}
      {/* only when a plan change waits for the student's yes or no */}
      {asks && coordinator && <CoordinatorCard lang={lang} view={coordinator} />}

      <More lang={lang}>
        <Rest studentId={user.id} profile={profile} tracking={tracking} v={v} practice={practice} coordinator={asks ? null : coordinator} examYear={examYear} />
      </More>
    </Shell>
  );
}

interface RestProps {
  studentId: string;
  profile: StudentProfile;
  tracking: boolean;
  v: TodayView;
  practice: PracticeState | null;
  coordinator: CoordinatorView | null;
  examYear: number;
}

/** The plan, the class, progress and every other tool: folded away, loaded after the main button. */
async function Rest({ studentId, profile, tracking, v, practice, coordinator, examYear }: RestProps) {
  const lang = profile.preferredLanguage;
  const now = new Date();
  const m = v.mission;
  const [stats, nudge, goal, review, rules, path, started, klass] = await Promise.all([
    tracking ? getDashboardStats(studentId, true) : null,
    tracking ? getWellbeingNudge(studentId, now) : ("none" as const),
    tracking ? goalFor(studentId, now).catch(() => null) : null,
    tracking ? weeklyReviewFor(studentId, now).catch(() => null) : null,
    tracking ? mockRulesFor(studentId).catch(() => []) : [],
    tracking ? learningPathFor(studentId).catch(() => null) : null,
    tracking ? startStatus(studentId).catch(() => null) : null,
    tracking ? todayClass(studentId).catch(() => null) : null,
  ]);
  const start = started
    ? { target: profile.targetScore, targetSkipped: (await cookies()).get("goal_skip")?.value === "1", examYear, predicted: !!stats?.prediction, needed: predictionSections(stats?.neededBy ?? {}).reduce((a, x) => a + x.questions, 0), ...started }
    : null;
  const showStart = !!start && startDone(start).includes(false);
  const h2 = "text-lg font-semibold text-brand-950 dark:text-white";
  return (
    <>
      {nudge !== "none" && <WellbeingCard lang={lang} nudge={nudge} />}
      {showStart && start && <StartCard lang={lang} s={start} />}
      {m && (
        <>
          <h2 className={h2}>{t(lang, "tmMission")}</h2>
          <MissionCard lang={lang} m={m} openAttemptId={v.openAttemptId ?? null} />
        </>
      )}
      {goal && !(showStart && ((goal.status === "no_goal" && !start?.targetSkipped) || goal.status === "no_data")) && (
        <>
          <h2 className={h2}>{t(lang, "todayPlan")}</h2>
          <GoalCard lang={lang} goal={goal} neededBy={stats?.neededBy ?? {}} />
        </>
      )}
      {coordinator && !showStart && <CoordinatorCard lang={lang} view={coordinator} />}
      {klass && <TodayClassCard lang={lang} c={klass} />}
      {path && (
        <>
          <h2 className={h2}>{t(lang, "todayNext")}</h2>
          <PathCard lang={lang} path={path} />
        </>
      )}
      {tracking && <h2 className={h2}>{t(lang, "todayProgressOnly")}</h2>}
      <DashboardTiles lang={lang} streak={v.streak} stats={stats} />
      <WeekDays lang={lang} week={v.week} />
      {review && <WeekCard lang={lang} review={review} />}
      <ExamRulesCard lang={lang} rules={rules} />
      {tracking && profile.missionReminders !== false && <Reminders lang={lang} vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} />}
      <Link href="/welcome" className={`${linkCls} text-sm`}>
        {t(lang, "wlAgain")}
      </Link>
      {stats && stats.prediction === null && m && <DiagnosticCard lang={lang} />}
      {practice && <PracticeForYou lang={lang} state={practice} />}
      {tracking && (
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
      {tracking && (
        <ShareWeek
          lang={lang}
          daysDone={v.week.filter((d) => d.status === "done").length}
          streak={v.streak}
          low={stats?.prediction?.low ?? null}
          high={stats?.prediction?.high ?? null}
          appUrl="https://www.infinitemindai.live"
        />
      )}
    </>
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

