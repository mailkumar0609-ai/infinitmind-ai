import Link from "next/link";
import { jeeFocus } from "@/config/jeeDates";
import { indiaDate } from "@/lib/agents/studyAgent";
import { getMockView } from "@/lib/agent/weeklyMock";
import { getToday, type TodayView } from "@/lib/agent/today";
import { getConsentState, type StudentProfile } from "@/lib/auth/dal";
import { t, tf, type MsgKey } from "@/lib/i18n";
import { getJeeStudy } from "@/lib/jee/server";
import { dueCards } from "@/lib/lines/server";
import { getPracticeState, type PracticeState } from "@/lib/practiceServer";
import { Doors } from "./MainCard";
import { More, TodayTop } from "./TodayTop";
import { ChapterLinks } from "@/app/jee/ChapterLinks";
import { Shell, Tile, linkCls, secondaryButtonCls } from "@/app/ui";
import { MissionCard, WeekDays } from "./MissionCard";
import { PracticeForYou } from "./PracticeForYou";
import { Reminders } from "./Reminders";

const h2 = "text-lg font-semibold text-brand-950 dark:text-white";
const TOOLS: { href: string; label: MsgKey }[] = [
  { href: "/notes", label: "jnTitle" },
  { href: "/tests", label: "jeeToolPapers" },
  { href: "/coverage", label: "jeeChancesTitle" },
  { href: "/notebook", label: "notebookTitle" },
  { href: "/plan", label: "planTitle" },
  { href: "/calendar", label: "jcTitle" },
  { href: "/colleges", label: "jcoTitle" },
];

/** Today screen of a JEE student: days left, today's mission, mistakes to revise, progress. All from official questions; no AI. */
export async function JeeHome({ studentId, profile }: { studentId: string; profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const { tracking } = await getConsentState(profile);
  const today = indiaDate();
  const adv = profile.jeeGoal === "advanced";
  const { exam: next, days, mainSoon } = jeeFocus(today, { goal: profile.jeeGoal, targetYear: profile.targetYear, class11: profile.studyStage === "class11" });
  const [v, practice] = await Promise.all([getToday(studentId, tracking), tracking ? getPracticeState(studentId, lang, new Date(), "jee-main") : null]);
  const name = (profile.displayName ?? "").trim().split(/\s+/)[0];
  return (
    <Shell nav title={t(lang, "todayTitle")} lang={lang}>
      <section className="flex flex-col gap-3 rounded-3xl bg-[#0E1440] p-6 text-white shadow-[0_8px_30px_rgba(14,20,64,0.18)] md:p-8">
        {name && <p className="text-sm font-medium text-[#B9C1E6]">{tf(lang, "jeeHello", { name })}</p>}
        {next && (
          <div className="flex items-end gap-3">
            <span className="text-6xl font-bold leading-none tracking-tight">{days}</span>
            <span className="pb-1.5 text-base font-semibold leading-tight text-[#B9C1E6]">{tf(lang, "jeeDaysTo", { s: t(lang, next.key) })}</span>
          </div>
        )}
        {next && <p className="text-xs text-[#B9C1E6]">{t(lang, next.confirmed ? "jcConfirmed" : "jcUsual")}</p>}
        {adv && mainSoon !== null && <p className="text-sm leading-relaxed">{tf(lang, "jaMainFirst", { d: mainSoon })}</p>}
      </section>

      {tracking ? (
        <TodayTop lang={lang} studentId={studentId} exam="jee-main" view={v} practice={practice} />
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
      <More lang={lang}>
        <Rest studentId={studentId} profile={profile} tracking={tracking} v={v} practice={practice} />
      </More>
    </Shell>
  );
}

/** Mission details, tools and progress: folded away, loaded after the main button. */
async function Rest({ studentId, profile, tracking, v, practice }: { studentId: string; profile: StudentProfile; tracking: boolean; v: TodayView; practice: PracticeState | null }) {
  const lang = profile.preferredLanguage;
  const adv = profile.jeeGoal === "advanced";
  const [study, mock, cards] = await Promise.all([
    getJeeStudy(studentId, lang, profile.jeeGoal),
    getMockView("jee-main").catch(() => null),
    tracking ? dueCards(studentId, 1, ["physics", "chemistry"]).catch(() => null) : null,
  ]);
  const p = study.advanced ?? study.prediction;
  return (
    <>
      {v.mission && (
        <>
          <h2 className={h2}>{t(lang, "tmMission")}</h2>
          <MissionCard lang={lang} m={v.mission} openAttemptId={v.openAttemptId} strategy={false} />
        </>
      )}
      <nav aria-label={t(lang, "toolsTitle")}>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {TOOLS.map((x) => (
            <li key={x.href} className="flex last:odd:col-span-2 sm:last:odd:col-span-1">
              <Link href={x.href} className="flex min-h-11 w-full items-center rounded-xl border border-zinc-300 bg-white px-3 py-2 text-sm font-medium leading-snug text-brand-950 hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-brand-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800">
                {t(lang, x.label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {tracking && profile.missionReminders !== false && <Reminders lang={lang} vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null} />}
      {practice && <PracticeForYou lang={lang} state={practice} />}

      <h2 className={h2}>{t(lang, "todayProgressOnly")}</h2>
      <div className="grid grid-cols-2 gap-3">
        <Tile href="/today" label={t(lang, "tileStreak")} value={v.streak === 1 ? t(lang, "tileDay1") : tf(lang, "tileDays", { n: v.streak })} tone={v.streak > 0 ? "good" : "default"} />
        <Tile href="/predict" label={t(lang, adv ? "jaPredictTile" : "jeePredictTile")} value={p.enoughData ? `${p.low}–${p.high}` : "—"} detail={p.enoughData ? `/ ${p.maxScore}` : tf(lang, "tilePredictedNeed", { n: p.needed })} />
        <Tile
          href="/mock"
          label={t(lang, "tileMock")}
          value={mock?.rank ? tf(lang, "tileMockRank", { r: mock.rank.rank, n: mock.rank.participants }) : t(lang, mock?.state === "submitted" ? "mockSeeReport" : "tileMockNotTaken")}
          tone={mock?.state === "submitted" ? "good" : "warn"}
        />
        <Tile href="/cards" label={t(lang, "jeeCardsTile")} value={cards ? String(cards.dueTotal) : "—"} />
      </div>
      <WeekDays lang={lang} week={v.week} />

      {study.weakest.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, "jeeWeakTitle")}</h2>
          <ChapterLinks lang={lang} chapters={study.weakest.slice(0, 3)} goal={profile.jeeGoal} />
          <Link href="/progress" className={`${secondaryButtonCls} self-start`}>
            {t(lang, "progressTitle")}
          </Link>
        </section>
      )}
      <Link href="/profile" className={`${linkCls} text-sm`}>
        {t(lang, adv ? "jaHomeSwitch" : "jeeHomeSwitch")}
      </Link>
    </>
  );
}
