import { Suspense } from "react";
import { requireStudent } from "@/lib/auth/dal";
import { examDate, examYearFor } from "@/config/tracks";
import { JeeCalendar } from "@/app/jee/JeeCalendar";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading } from "@/app/ui";

export default function CalendarPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Calendar />
    </Suspense>
  );
}

/**
 * Exam calendar. The months are the usual pattern, not NTA's notice: the official dates come out each year, so the
 * page says so and the exam day comes from the config (examDate, approximate until NTA announces it).
 */
const MILESTONES: { key: "calRegister" | "calAdmit" | "calExam" | "calResult"; monthsBefore: number }[] = [
  { key: "calRegister", monthsBefore: 3 },
  { key: "calAdmit", monthsBefore: 0.5 },
  { key: "calExam", monthsBefore: 0 },
  { key: "calResult", monthsBefore: -1 },
];

async function Calendar() {
  const { profile } = await requireStudent("/calendar");
  if (profile.exam === "jee-main") return <JeeCalendar profile={profile} />;
  const lang = profile.preferredLanguage;
  const now = new Date();
  const year = examYearFor(profile.studyStage ?? "class12", profile.targetYear, now);
  const exam = examDate(year);
  const day = 86_400_000;
  const rows = MILESTONES.map((m) => {
    const d = new Date(exam.getTime() - m.monthsBefore * 30 * day);
    const left = Math.round((d.getTime() - now.getTime()) / day);
    return { key: m.key, when: d.toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { month: "long", year: "numeric" }), left };
  });

  return (
    <Shell nav title={t(lang, "calTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "calNote", { y: year })}</p>
      <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {rows.map((r) => (
          <li key={r.key} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <span className="font-medium">{t(lang, r.key)}</span>
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {r.when} · {r.left > 0 ? tf(lang, "calInDays", { n: r.left }) : t(lang, "calPassed")}
            </span>
          </li>
        ))}
      </ul>

      <section className="flex flex-col gap-2 rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, "wellTitle")}</h2>
        <ul className="list-disc pl-5 text-sm text-zinc-700 dark:text-zinc-300">
          <li>{t(lang, "well1")}</li>
          <li>{t(lang, "well2")}</li>
          <li>{t(lang, "well3")}</li>
          <li>{t(lang, "well4")}</li>
        </ul>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "wellHelp")}</p>
      </section>
    </Shell>
  );
}
