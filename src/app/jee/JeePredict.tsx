import Link from "next/link";
import { after } from "next/server";
import { RealResult } from "@/app/RealResult";
import { keepPrediction } from "@/lib/realResultsServer";
import { getConsentState, type StudentProfile } from "@/lib/auth/dal";
import { t, tf } from "@/lib/i18n";
import { getJeeStudy } from "@/lib/jee/server";
import { Shell, linkCls } from "@/app/ui";
import { AdvancedPredict } from "./AdvancedPredict";
import { JeeMarksRank } from "./JeeMarksRank";

/** Score range out of 300 from the student's own JEE Main answers (lib/agents/predictor.ts). Always a range. */
export async function JeePredict({ studentId, profile, bad }: { studentId: string; profile: StudentProfile; bad?: boolean }) {
  const lang = profile.preferredLanguage;
  const { prediction: p, stats, advanced } = await getJeeStudy(studentId, lang, profile.jeeGoal);
  if ((await getConsentState(profile)).tracking) after(() => (advanced ? keepPrediction(studentId, "jee-advanced", advanced) : p.maxScore === 300 ? keepPrediction(studentId, "jee-main", p) : undefined));
  const real = <RealResult lang={lang} exams={advanced ? ["jee-advanced", "jee-main"] : ["jee-main"]} bad={bad} />;
  if (advanced) return <AdvancedPredict lang={lang} p={advanced} real={real} />;
  const name = new Map(stats.map((c) => [c.id, c.name]));
  const pct = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);
  return (
    <Shell nav title={t(lang, "jeePredictTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "jeePredictHelp")}</p>
      {!p.enoughData ? (
        <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">{tf(lang, "predictNotEnough", { n: p.needed })}</p>
      ) : (
        <section className="flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
          <p className="text-3xl font-semibold tabular-nums">
            {p.low} – {p.high}
            <span className="text-base font-normal text-zinc-600 dark:text-zinc-400"> / {p.maxScore}</span>
          </p>
          <p className="text-sm">{tf(lang, "predictMid", { s: p.score! })}</p>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "predictBasis", { n: p.answered, a: pct(p.accuracy), r: pct(p.attemptRate) })}</p>
        </section>
      )}
      {p.enoughData && p.maxScore === 300 && <JeeMarksRank lang={lang} low={p.low!} high={p.high!} />}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "predictPartsTitle")}</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {p.parts.map(({ subject, prediction: q }) => (
            <li key={subject} className="tabular-nums">
              {q.enoughData ? tf(lang, "predictPartRow", { s: t(lang, subject), lo: q.low!, hi: q.high!, max: q.maxScore }) : tf(lang, "predictPartNeed", { s: t(lang, subject), n: q.needed })}
            </li>
          ))}
        </ul>
      </section>
      {p.enoughData && p.gains.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "predictGains")}</h2>
          <ul className="list-disc pl-5 text-sm">
            {p.gains.map((g) => (
              <li key={g.chapterId}>
                {tf(lang, "predictGainRow", { name: name.get(g.chapterId) ?? g.chapterId, m: g.marks, a: pct(g.accuracy) })}{" "}
                <Link href={`/tests/new?chapter=${g.chapterId}`} className={linkCls}>
                  {t(lang, "planPractice")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {real}
      <Link href="/colleges" className={linkCls}>
        {t(lang, "jcoTitle")}
      </Link>
      <Link href="/coverage" className={linkCls}>
        {t(lang, "jeeChancesTitle")}
      </Link>
    </Shell>
  );
}
