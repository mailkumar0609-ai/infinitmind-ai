import Link from "next/link";
import { getConsentState, type StudentProfile } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { getJeeStudy } from "@/lib/jee/server";
import { Shell, buttonCls, inputCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { JEE_ADVANCED_MAX, prepChoice } from "@/config/neetPattern";
import { TARGET_RANGE } from "@/lib/goal";
import { setTargetScore } from "@/app/(student)/plan/actions";
import { ChapterLinks } from "./ChapterLinks";

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";
const h2 = "text-base font-semibold text-brand-950 dark:text-white";

/** How a JEE student is doing, from their own test results only (no forecast). */
export async function JeeProgress({ studentId, profile }: { studentId: string; profile: StudentProfile }) {
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  if (!consent.tracking) {
    return (
      <Shell nav title={t(lang, "progressTitle")} lang={lang}>
        <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-700 dark:bg-amber-950/40">
          {t(lang, "needConsentForTests")}{" "}
          <Link href="/profile" className={linkCls}>
            {t(lang, "openProfile")}
          </Link>
        </p>
      </Shell>
    );
  }
  const { tests, weakest, summary } = await getJeeStudy(studentId, lang, profile.jeeGoal);
  const adv = profile.jeeGoal === "advanced";
  const avg = adv ? summary.advancedAverage : summary.mainAverage;
  const [lo, hi] = TARGET_RANGE[prepChoice("jee-main", profile.jeeGoal)];
  const target = profile.targetScore;
  const share = (score: number, max: number) => Math.max(0, Math.round((score / max) * 100));

  if (tests === 0) {
    return (
      <Shell nav title={t(lang, "progressTitle")} lang={lang}>
        <p className="text-sm">{t(lang, "jeeNoTests")}</p>
        <Link href="/tests" className={`${buttonCls} self-start`}>
          {t(lang, "jeeHomeTests")}
        </Link>
        <Link href="/plan" className={`${linkCls} self-start text-sm`}>
          {t(lang, "jeeSeePlan")}
        </Link>
      </Shell>
    );
  }
  return (
    <Shell nav title={t(lang, "progressTitle")} lang={lang} wide>
      <section className={card}>
        <h2 className={h2}>{t(lang, adv ? "jaAvgTitle" : "jeeMainAvgTitle")}</h2>
        {avg ? (
          <>
            <p className="text-3xl font-semibold tabular-nums">{adv ? tf(lang, "jaAvgValue", { s: avg.score, m: JEE_ADVANCED_MAX }) : tf(lang, "jeeMainAvgValue", { s: avg.score })}</p>
            {target !== null && (
              <p className="text-sm">{avg.score >= target ? tf(lang, "jeeTargetMet", { t: target }) : tf(lang, "jeeTargetGap", { t: target, g: target - avg.score })}</p>
            )}
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, adv ? "jaAvgHelp" : "jeeMainAvgHelp", { n: avg.papers })}</p>
            <Link href="/predict" className={`${linkCls} self-start text-sm`}>
              {t(lang, adv ? "jaPredictTitle" : "jeePredictTitle")}
            </Link>
          </>
        ) : (
          <p className="text-sm">{t(lang, adv ? "jaAvgNone" : "jeeMainAvgNone")}</p>
        )}
        <form action={setTargetScore} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm font-medium">
            {tf(lang, "jaTargetLabel", { m: hi })}
            <input key={`${profile.jeeGoal}-${target}`} name="target" type="number" inputMode="numeric" min={lo} max={hi} defaultValue={target ?? ""} className={`${inputCls} w-28`} />
          </label>
          <button type="submit" className={secondaryButtonCls}>
            {t(lang, "save")}
          </button>
        </form>
      </section>

      <section className={card}>
        <h2 className={h2}>{t(lang, "jeeSubjectsTitle")}</h2>
        <ul className="flex flex-col gap-3">
          {summary.subjects.map((s) => (
            <li key={s.subject} className="flex flex-col gap-1 text-sm">
              <span className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{t(lang, s.subject)}</span>
                <span className="shrink-0 tabular-nums text-zinc-600 dark:text-zinc-400">
                  {s.maxScore > 0 ? `${s.score}/${s.maxScore} · ${share(s.score, s.maxScore)}%` : t(lang, "jeeNoQuestionsYet")}
                </span>
              </span>
              <span className="h-1.5 rounded bg-zinc-100 dark:bg-zinc-800" aria-hidden>
                <span className="block h-1.5 rounded bg-emerald-600" style={{ width: `${s.maxScore > 0 ? share(s.score, s.maxScore) : 0}%` }} />
              </span>
              <span className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "jeeSubjectChapters", { a: s.seenChapters, b: s.chapters })}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className={h2}>{t(lang, "jeeWeakTitle")}</h2>
        {weakest.length === 0 ? <p className="text-sm">{t(lang, "jeeWeakNone")}</p> : <ChapterLinks lang={lang} chapters={weakest} goal={profile.jeeGoal} />}
        <Link href="/plan" className={`${linkCls} self-start text-sm`}>
          {t(lang, "jeeSeePlan")}
        </Link>
      </section>

      <section className={card}>
        <h2 className={h2}>{t(lang, "jeeRecentTitle")}</h2>
        <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
          {summary.recent.map((r) => (
            <li key={r.id} className="flex items-baseline justify-between gap-3 py-2">
              <Link href={`/attempts/${r.id}/report`} className={linkCls}>
                {r.title}
              </Link>
              <span className="shrink-0 tabular-nums">
                {r.score}/{r.maxScore}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </Shell>
  );
}
