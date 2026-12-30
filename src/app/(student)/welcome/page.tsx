import { Suspense } from "react";
import { after, connection } from "next/server";
import { getConsentState, requireNeetStudent } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { examDate, examYearFor } from "@/config/tracks";
import { daysLeft } from "@/lib/plans";
import { welcome, type Line } from "@/lib/agents/welcome";
import { t, tf, type Lang } from "@/lib/i18n";
import { Loading } from "@/app/ui";
import { WelcomeSteps, type WelcomeText } from "./WelcomeSteps";

/** The welcome walkthrough: shown once after sign-up (Today sends new students here), and any time from Today. */
export default function WelcomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  await connection();
  const { user, profile } = await requireNeetStudent("/welcome", "/today");
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  const admin = getSupabaseAdminServer();
  const { data: cache } = await admin.from("prediction_cache").select("student_id").eq("student_id", user.id).maybeSingle();
  const now = new Date();
  const examYear = examYearFor(profile.studyStage ?? "class12", profile.targetYear, now);
  const w = welcome({
    name: profile.displayName,
    stage: profile.studyStage,
    target: profile.targetScore,
    daysToExam: daysLeft(examDate(examYear), now),
    examYear,
    tracking: consent.tracking,
    predicted: !!cache,
  });
  // seen once: Today stops sending the student here
  after(async () => {
    await admin.from("profiles").update({ welcome_seen_at: new Date().toISOString() }).eq("id", user.id).is("welcome_seen_at", null);
  });

  const L = (l: Line) => tf(lang, l.key, l.vars ?? {});
  const text: WelcomeText = {
    hello: L(w.hello),
    intro: L(w.intro),
    days: daysLeft(examDate(examYear), now),
    daysLabel: t(lang, "wlDaysLeft"),
    teamTitle: t(lang, "wlTeamTitle"),
    teamHelp: t(lang, "wlTeamHelp"),
    team: w.team.map((x) => ({ icon: x.icon, name: t(lang, x.name), does: L(x.does) })),
    loopTitle: t(lang, "wlLoopTitle"),
    loop: w.loop.map(L),
    stage: L(w.stage),
    firstTitle: t(lang, "wlFirstTitle"),
    firstDays: w.firstDays.map((d) => ({ when: t(lang, d.when), items: d.items.map(L) })),
    habitsTitle: t(lang, "wlHabitsTitle"),
    habits: w.habits.map((h) => t(lang, h)),
    next: t(lang, "wlNext"),
    back: t(lang, "wlBack"),
    skip: t(lang, "wlSkip"),
    swipe: t(lang, "wlSwipe"),
    cta: w.cta,
    ctaLabel: t(lang, w.cta === "start_test" ? "wlStartTest" : w.cta === "consent" ? "wlGoConsent" : "wlGoToday"),
    today: t(lang, "wlGoToday"),
  };
  return <WelcomeSteps lang={lang as Lang} text={text} stepLabels={[1, 2, 3, 4].map((i) => tf(lang, "wlStepOf", { i, n: 4 }))} />;
}
