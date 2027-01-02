import Link from "next/link";
import type { StudentProfile } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { getJeeStudy } from "@/lib/jee/server";
import { Shell, linkCls } from "@/app/ui";
import { ChapterLinks } from "./ChapterLinks";

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";

/** 7-day plan of a JEE student (deterministic, lib/jee/progress.ts). */
export async function JeePlan({ studentId, profile }: { studentId: string; profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const s = await getJeeStudy(studentId, lang, profile.jeeGoal);
  const adv = profile.jeeGoal === "advanced";
  return (
    <Shell nav title={t(lang, "planTitle")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, adv ? "jaPlanHelp" : "jeePlanHelp")}</p>
      {s.tests === 0 && <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">{t(lang, "jeePlanNoHistory")}</p>}
      <ol className="flex flex-col gap-3">
        {s.plan.map((d) => (
          <li key={d.day} className={card}>
            <h2 className="text-sm font-semibold">{tf(lang, "planDay", { n: d.day })}</h2>
            {d.kind === "paper" ? (
              <p className="flex flex-col gap-1 text-sm">
                {t(lang, adv ? "jaPlanPaper" : "jeePlanPaper")}
                <Link href={adv ? "/mock#advanced" : "/tests"} className={`${linkCls} self-start`}>
                  {t(lang, adv ? "jaPlanPapers" : "jeePlanPapers")}
                </Link>
              </p>
            ) : (
              <ChapterLinks lang={lang} chapters={d.chapters} goal={profile.jeeGoal} />
            )}
          </li>
        ))}
      </ol>
      <Link href="/progress" className={`${linkCls} self-start text-sm`}>
        {t(lang, "progressTitle")}
      </Link>
    </Shell>
  );
}
