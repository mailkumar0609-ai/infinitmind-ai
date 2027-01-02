import Link from "next/link";
import { EXAM_SUBJECTS, JEE_ADVANCED_MOCK, JEE_MAIN_PATTERN } from "@/config/neetPattern";
import type { StudentProfile } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { CHAPTER_COVER, COVER_STEPS } from "@/lib/jee/chapterCover";
import { chapterChances } from "@/lib/jee/progress";
import { getJeeStudy } from "@/lib/jee/server";
import { Shell, linkCls } from "@/app/ui";

/** High-probability chapters: how many questions each chapter brings in an average official paper of their goal, and the student's own result. */
export async function JeeChances({ studentId, profile }: { studentId: string; profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const { stats } = await getJeeStudy(studentId, lang, profile.jeeGoal);
  const adv = profile.jeeGoal === "advanced";
  const both = JEE_ADVANCED_MOCK.papers.flat().reduce((n, x) => n + x.questions, 0); // per subject, Paper 1 and 2 together
  const total = stats.reduce((n, c) => n + c.available, 0);
  return (
    <Shell nav title={t(lang, "jeeChancesTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, adv ? "jaChancesHelp" : "jeeChancesHelp", { n: total })}</p>
      {EXAM_SUBJECTS["jee-main"].map((s, i) => {
        const rows = chapterChances(stats, s, adv ? both : JEE_MAIN_PATTERN.sections.find((x) => x.subject === s)!.questions);
        const max = Math.max(1, ...rows.map((r) => r.perPaper));
        return (
          <details key={s} open={i === 0} className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <summary className="cursor-pointer font-semibold text-brand-950 dark:text-white">{t(lang, s)}</summary>
            <div className="mt-3 flex flex-col gap-2 rounded-xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800/50">
              <p>{t(lang, "jeeCoverHelp")}</p>
              <ul className="grid grid-cols-4 gap-2 text-center tabular-nums">
                {COVER_STEPS.map((n, k) => (
                  <li key={n} className="flex flex-col">
                    <span className="text-lg font-semibold">{CHAPTER_COVER[adv ? "advanced" : "main"][s]?.[k]}%</span>
                    <span className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jeeCoverStep", { n })}</span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jeeCoverNote", { n: COVER_STEPS[1], m: COVER_STEPS[2] })}</p>
            </div>
            <ol className="flex flex-col gap-4 pt-4">
              {rows.map((c) => (
                <li key={c.id} className="flex flex-col gap-1 text-sm">
                  <span className="flex items-baseline justify-between gap-3">
                    <span className={c.high ? "font-semibold" : ""}>{c.name}</span>
                    <span className="shrink-0 tabular-nums">{tf(lang, adv ? "jaPerExam" : "jeePerPaper", { n: c.perPaper })}</span>
                  </span>
                  <span className="h-1.5 rounded bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                    <span className={`block h-1.5 rounded ${c.high ? "bg-brand-600" : "bg-zinc-400"}`} style={{ width: `${(c.perPaper / max) * 100}%` }} />
                  </span>
                  <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                    {c.accuracy === null ? t(lang, "jeeNotTried") : tf(lang, "jeeRight", { p: Math.round(c.accuracy * 100), n: c.seen })}
                    <Link href={`/tests/new?chapter=${c.id}${adv ? "&level=advanced" : ""}`} className={`${linkCls} text-sm`}>
                      {t(lang, "planPractice")}
                    </Link>
                  </span>
                </li>
              ))}
            </ol>
          </details>
        );
      })}
    </Shell>
  );
}
