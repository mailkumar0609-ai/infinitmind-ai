import { daysBetween, jeeDates, jeeYearFor } from "@/config/jeeDates";
import { indiaDate } from "@/lib/agents/studyAgent";
import type { StudentProfile } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { Shell } from "@/app/ui";

export function JeeCalendar({ profile }: { profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const today = indiaDate();
  const day = (d: string, usual: boolean) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", usual ? { month: "long", year: "numeric", timeZone: "UTC" } : { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <Shell nav title={t(lang, "jcTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jcNote")}</p>
      <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {jeeDates(jeeYearFor(today, profile.targetYear, profile.studyStage === "class11", profile.jeeGoal)).map((d) => {
          const left = daysBetween(today, d.from);
          return (
            <li key={d.key} className="flex flex-col gap-1 py-3">
              <span className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-medium">{t(lang, d.key)}</span>
                <span className="text-sm tabular-nums">{!d.confirmed ? day(d.from, true) : d.from === d.to ? day(d.from, false) : `${d.days ? d.days.map((x) => Number(x.slice(8))).join(", ") : `${Number(d.from.slice(8))}–${Number(d.to.slice(8))}`} ${day(d.from, true)}`}</span>
              </span>
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                {left > 0 ? `${d.confirmed ? "" : "≈ "}${tf(lang, "calInDays", { n: left })}` : t(lang, today <= d.to ? "jcNow" : "calPassed")} · {t(lang, d.confirmed ? "jcConfirmed" : "jcUsual")}
              </span>
            </li>
          );
        })}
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
