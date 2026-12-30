import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { examStrategyFor, DRILL_QUESTIONS, DRILL_MINUTES_PER_QUESTION } from "@/lib/agent/examSkillsServer";
import { ATTEMPT_FROM, QUICK_SEC } from "@/lib/agents/examSkills";
import { startPaceDrill } from "@/app/(student)/tests/actions";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";

/** The student's own exam-day plan from their recent full mocks (exam skills), and the pace drill. */
export default function StrategyPage({ searchParams }: { searchParams: Promise<{ drill?: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Strategy searchParams={searchParams} />
    </Suspense>
  );
}

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";
const pct = (p: number | null) => (p === null ? "–" : `${Math.round(p * 100)}%`);
const time12 = (lang: Lang, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(Date.UTC(2026, 0, 1, h, m)).toLocaleTimeString(lang === "hi" ? "hi-IN" : "en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
};

async function Strategy({ searchParams }: { searchParams: Promise<{ drill?: string }> }) {
  await connection();
  const { user, profile } = await requireStudent("/mock/strategy");
  if (profile.exam !== "neet") redirect("/mock"); // built from NEET papers
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  const { drill } = await searchParams;
  const data = consent.tracking ? await examStrategyFor(user.id).catch(() => null) : null;
  const s = data?.strategy ?? null;
  const o = data?.odds;

  return (
    <Shell nav title={t(lang, "esPageTitle")} lang={lang}>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "esPageIntro")}</p>

      {!s ? (
        <section className={card}>
          <p className="text-sm">{t(lang, "esNeedMock")}</p>
          <Link href="/mock" className={`${buttonCls} self-start`}>
            {t(lang, "esTakeMock")}
          </Link>
        </section>
      ) : (
        <>
          <section className={card}>
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "esOrderTitle")}</h2>
            <ol className="flex flex-col gap-2">
              {s.order.map((p, i) => (
                <li key={p.subject} className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
                  <span>
                    <span className="font-semibold">
                      {i + 1}. {t(lang, p.subject)}
                    </span>{" "}
                    · {tf(lang, "esMinutes", { m: p.minutes, q: p.questions })}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{tf(lang, "esDoneBy", { t: time12(lang, p.doneBy) })}</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 rounded-xl bg-zinc-50 p-3 text-sm dark:bg-zinc-800/60">
                <span>{tf(lang, "esReview", { m: s.reviewMinutes })}</span>
                <span className="shrink-0 font-semibold tabular-nums">{tf(lang, "esDoneBy", { t: time12(lang, "17:00") })}</span>
              </li>
            </ol>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "esOrderWhy")}</p>
          </section>

          <section className={card}>
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "esPassTitle")}</h2>
            <ol className="list-decimal pl-5 text-sm leading-relaxed">
              <li>{tf(lang, "esPass1", { s: s.firstPassSec })}</li>
              <li>{s.attemptUnsure === null ? t(lang, "esPass2Unknown") : s.attemptUnsure ? tf(lang, "esPass2Attempt", { p: pct(s.unsureP) }) : tf(lang, "esPass2Skip", { p: pct(s.unsureP) })}</li>
              <li>{s.skipQuickGuesses ? tf(lang, "esPass3Skip", { s: QUICK_SEC }) : t(lang, "esPass3Blank")}</li>
            </ol>
          </section>
        </>
      )}

      {o && (o.quick.n > 0 || o.unsure.n > 0 || o.other.n > 0) && (
        <section className={card}>
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "esOddsTitle")}</h2>
          <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "esOddsHelp", { p: Math.round(ATTEMPT_FROM * 100) })}</p>
          <dl className="grid grid-cols-3 gap-2">
            {(["other", "unsure", "quick"] as const).map((k) => (
              <div key={k} className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <dt className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, `esOdds_${k}` as MsgKey, { s: QUICK_SEC })}</dt>
                <dd className="text-xl font-semibold tabular-nums">{pct(o[k].p)}</dd>
                <dd className="text-xs text-zinc-500">
                  {o[k].perAnswer === null ? tf(lang, "esOddsFew", { n: o[k].n }) : tf(lang, "esOddsPer", { m: `${o[k].perAnswer > 0 ? "+" : ""}${o[k].perAnswer}`, n: o[k].n })}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className={card}>
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "esDrillTitle")}</h2>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{tf(lang, "esDrillHelp", { n: DRILL_QUESTIONS, m: Math.round(DRILL_QUESTIONS * DRILL_MINUTES_PER_QUESTION), s: Math.round(DRILL_MINUTES_PER_QUESTION * 60) })}</p>
        {drill && <p className="text-sm text-red-700 dark:text-red-400">{t(lang, drill === "errBuildLimit" ? "errBuildLimit" : "esDrillNone")}</p>}
        {consent.tracking && (
          <form action={startPaceDrill}>
            <button type="submit" className={buttonCls}>
              {t(lang, "esDrillStart")}
            </button>
          </form>
        )}
      </section>

      <Link href="/today" className={linkCls}>
        {t(lang, "bpBackToday")}
      </Link>
    </Shell>
  );
}
