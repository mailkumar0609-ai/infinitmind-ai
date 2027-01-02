import { Suspense } from "react";
import { after } from "next/server";
import { RealResult } from "@/app/RealResult";
import { keepPrediction } from "@/lib/realResultsServer";
import { JeePredict } from "@/app/jee/JeePredict";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { getPrediction } from "@/lib/agent/weeklyMock";
import { t, tf } from "@/lib/i18n";
import { Shell, Loading, linkCls } from "@/app/ui";

type SP = Promise<{ r?: string }>;
export default function PredictPage({ searchParams }: { searchParams: SP }) {
  return (
    <Suspense fallback={<Loading />}>
      <Predict searchParams={searchParams} />
    </Suspense>
  );
}

const pct = (x: number | null) =>
  x === null ? "–" : `${Math.round(x * 100)}%`;

async function Predict({ searchParams }: { searchParams: SP }) {
  const bad = (await searchParams).r === "bad";
  const { user, profile } = await requireStudent("/predict");
  if (profile.exam === "jee-main") return <JeePredict studentId={user.id} profile={profile} bad={bad} />;
  const lang = profile.preferredLanguage;
  const p = await getPrediction();
  if ((await getConsentState(profile)).tracking) after(() => keepPrediction(user.id, "neet", p));
  return (
    <Shell nav title={t(lang, "predictTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t(lang, "predictHelp")}
      </p>
      {!p.enoughData ? (
        <p className="rounded-md bg-sky-50 p-3 text-sm dark:bg-sky-950/40">
          {tf(lang, "predictNotEnough", { n: p.needed })}
        </p>
      ) : (
        <section className="flex flex-col gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-5 dark:border-brand-900 dark:bg-brand-950/30">
          <p className="text-3xl font-semibold tabular-nums">
            {p.low} – {p.high}
            <span className="text-base font-normal text-zinc-500">
              {" "}
              / {p.maxScore}
            </span>
          </p>
          <p className="text-sm">
            {tf(lang, "predictRange", {
              lo: p.low!,
              hi: p.high!,
              max: p.maxScore,
            })}
          </p>
          <p className="text-sm">{tf(lang, "predictMid", { s: p.score! })}</p>
          {/* where the range sits on 0–720 */}
          <div
            className="relative h-2 rounded bg-zinc-200 dark:bg-zinc-800"
            aria-hidden
          >
            <div
              className="absolute h-2 rounded bg-brand-600"
              style={{
                left: `${(Math.max(0, p.low!) / p.maxScore) * 100}%`,
                width: `${((p.high! - Math.max(0, p.low!)) / p.maxScore) * 100}%`,
              }}
            />
          </div>
          <p className="text-xs text-zinc-500">
            {tf(lang, "predictBasis", {
              n: p.answered,
              a: pct(p.accuracy),
              r: pct(p.attemptRate),
            })}
          </p>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">
          {t(lang, "predictPartsTitle")}
        </h2>
        <ul className="flex flex-col gap-1 text-sm">
          {p.parts.map(({ group, prediction: q }) => (
            <li key={group} className="tabular-nums">
              {q.enoughData
                ? tf(lang, "predictPartRow", {
                    s: t(lang, group),
                    lo: q.low!,
                    hi: q.high!,
                    max: q.maxScore,
                  })
                : tf(lang, "predictPartNeed", {
                    s: t(lang, group),
                    n: q.needed,
                  })}
            </li>
          ))}
        </ul>
      </section>
      {p.gains.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "predictGains")}</h2>
          <ul className="list-disc pl-5 text-sm">
            {p.gains.map((g) => (
              <li key={g.chapterId}>
                {tf(lang, "predictGainRow", {
                  name: p.chapterNames.get(g.chapterId) ?? g.chapterId,
                  m: g.marks,
                  a: pct(g.accuracy),
                })}{" "}
                <Link
                  href={`/tests/new?chapter=${g.chapterId}`}
                  className={linkCls}
                >
                  {t(lang, "planPractice")}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RealResult lang={lang} exams={["neet"]} bad={bad} />
      <Link href="/mock" className={linkCls}>
        {t(lang, "mockTitle")} →
      </Link>
    </Shell>
  );
}
