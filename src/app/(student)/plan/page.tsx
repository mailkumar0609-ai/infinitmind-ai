import { Suspense } from "react";
import Link from "next/link";
import { JeePlan } from "@/app/jee/JeePlan";
import { requireStudent } from "@/lib/auth/dal";
import { getPlan } from "@/lib/tests/plan";
import { getCourse } from "@/lib/course/server";
import type { CoursePlan } from "@/lib/agents/course";
import type { Lang } from "@/lib/i18n";
import { STUDY_HOUR_OPTIONS, TRACKS } from "@/config/tracks";
import { setStudyHours } from "./actions";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, linkCls, buttonCls, inputCls } from "@/app/ui";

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
  const { user, profile } = await requireStudent("/plan");
  const lang = profile.preferredLanguage;
  if (profile.exam === "jee-main") return <JeePlan studentId={user.id} profile={profile} />;
  const [plan, course] = await Promise.all([getPlan(lang), getCourse(user.id, profile, lang)]);
  const pct = (x: number) => Math.round(x * 100);

  return (
    <Shell nav title={t(lang, "planTitle")} lang={lang} wide>
      <Course course={course} lang={lang} hours={profile.dailyStudyHours} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "planHelp")}</p>
      {!plan.hasHistory && <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">{t(lang, "noStrengthYet")}</p>}

      <ol className="flex flex-col gap-3">
        {plan.days.map((d) => (
          <li key={d.day} className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-4">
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
                      {i.chapterName}
                      {plan.hasHistory && ` · ${tf(lang, "strengthLabel", { p: pct(i.mastery) })}`}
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
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "strengthTitle")}</h2>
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
    </Shell>
  );
}

/** Readable date, e.g. "2 May 2027". */
function day(iso: string, lang: Lang) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

/** The long view: the whole course for the student's track (Class 11 / Class 12 / dropper), and where they are today. */
function Course({ course, lang, hours }: { course: CoursePlan | null; lang: Lang; hours: number | null }) {
  if (!course) {
    return (
      <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">
        {t(lang, "courseNoStage")}{" "}
        <Link href="/profile" className={linkCls}>
          {t(lang, "courseSetStage")}
        </Link>
      </p>
    );
  }
  const kind = (k: "learn" | "revise") => t(lang, k === "learn" ? "courseLearn" : "courseRevise");
  const year = course.examDate.slice(0, 4);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{tf(lang, "courseTitle", { y: year })}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, `courseTrack_${course.stage}`)}</p>
      {course.phase === "over" ? (
        <p className="text-sm">{t(lang, "courseOver")}</p>
      ) : (
        <>
          <p className="text-sm">
            {tf(lang, "courseDaysLeft", { d: course.daysLeft, date: day(course.examDate, lang) })}{" "}
            {tf(lang, "courseDaily", { l: course.daily.learnMinutes, p: course.daily.practiceMinutes, q: course.daily.questions })}
          </p>
          <form action={setStudyHours} className="flex flex-wrap items-center gap-2 text-sm">
            <label htmlFor="hours">{t(lang, "courseHours")}</label>
            <select id="hours" name="hours" defaultValue={hours ?? ""} className={`${inputCls} w-auto`}>
              <option value="">{tf(lang, "courseHoursDefault", { h: TRACKS[course.stage].dailyHours })}</option>
              {STUDY_HOUR_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonCls}>
              {t(lang, "courseHoursSave")}
            </button>
          </form>
          {course.phase === "revision" && <p className="text-sm">{tf(lang, "courseRevision", { n: course.mockEveryDays })}</p>}
          {course.compressed && course.phase === "learn" && <p className="rounded-md bg-amber-50 p-2 text-sm dark:bg-amber-950/40">{t(lang, "courseCompressed")}</p>}
          {course.phase === "learn" && (
            <ul className="grid gap-3 sm:grid-cols-3">
              {course.now.map((n) =>
                n.current ? (
                  <li key={n.group} className="flex flex-col gap-1 text-sm">
                    <p className="text-xs text-zinc-500">{t(lang, n.group)}</p>
                    <p className="font-medium">{n.current.name}</p>
                    <p className="text-xs text-zinc-500">{tf(lang, "courseNow", { kind: kind(n.current.kind), end: day(n.current.end, lang) })}</p>
                    <p className="flex flex-wrap gap-3">
                      <Link href={`/ncert/read/${n.current.chapterId}`} className={linkCls}>
                        {t(lang, "planRead")}
                      </Link>
                      <Link href={`/tests/new?chapter=${n.current.chapterId}`} className={linkCls}>
                        {t(lang, "planPractice")}
                      </Link>
                    </p>
                    {n.next && <p className="text-xs text-zinc-500">{tf(lang, "courseNext", { name: n.next.name })}</p>}
                  </li>
                ) : null,
              )}
            </ul>
          )}
          {course.nextMock && (
            <p className="text-sm">
              {tf(lang, "courseNextMock", { date: day(course.nextMock, lang) })}{" "}
              <Link href="/tests/new" className={linkCls}>
                {t(lang, "planBuildMock")}
              </Link>
            </p>
          )}
        </>
      )}
      {course.slots.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer">{t(lang, "courseAll")}</summary>
          <div className="mt-2 grid gap-4 sm:grid-cols-3">
            {course.now.map((n) => (
              <ol key={n.group} className="flex flex-col gap-1">
                <li className="font-medium">{t(lang, n.group)}</li>
                {course.slots
                  .filter((s) => s.group === n.group)
                  .map((s) => (
                    <li key={s.chapterId} className={s.chapterId === n.current?.chapterId ? "font-semibold" : "text-zinc-600 dark:text-zinc-400"}>
                      {day(s.start, lang)}: {s.name} ({kind(s.kind)})
                    </li>
                  ))}
              </ol>
            ))}
          </div>
          <p className="mt-2">{tf(lang, "courseRevisionFrom", { date: day(course.revisionStart, lang) })}</p>
        </details>
      )}
    </section>
  );
}
