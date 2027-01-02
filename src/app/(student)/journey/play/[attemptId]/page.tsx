import { Suspense } from "react";
import Link from "next/link";
import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { BOSS_LEVEL, SURE, type JourneyLevel } from "@/config/journey";
import { makeChallenge } from "@/app/challenge/actions";
import { translateAttemptQuestions } from "@/lib/agent/translateServer";
import { requireStudent } from "@/lib/auth/dal";
import { t, tf, type Lang } from "@/lib/i18n";
import { challengeOfAttempt } from "@/lib/challengeServer";
import { nextLevel, starsFor } from "@/lib/journey";
import { checkAnswers, getJourney, roundOf } from "@/lib/journeyServer";
import type { ResponseRow } from "@/lib/report";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { getPlayerData } from "@/lib/tests/data";
import type { MarkingResult } from "@/lib/types";
import { Loading, Shell, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { PlayButton } from "../../PlayButton";
import { Stars } from "../../Stars";
import { playLevel } from "../../actions";
import { Round } from "./Round";

export const metadata = { title: "Journey" };

export default function PlayPage({ params }: { params: Promise<{ attemptId: string }> }) {
  return (
    <Suspense fallback={<Loading />}>
      <Play params={params} />
    </Suspense>
  );
}

async function Play({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  const { user, profile } = await requireStudent(`/journey/play/${attemptId}`);
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const lang = profile.preferredLanguage;
  const round = await roundOf(attemptId);
  if (!round) notFound();
  const data = await getPlayerData(attemptId, user.id);
  if (!data) notFound();
  const db = await getSupabaseServer();

  if (!data.submitted) {
    const { data: rows } = await db.from("responses").select("question_id, chosen, time_taken_sec, confidence, answered_at, numeric_answer, chosen_multi").eq("attempt_id", attemptId);
    const marked = await checkAnswers(round.testId, (rows ?? []) as ResponseRow[]);
    if (lang === "hi" && data.questions.some((q) => !q.stemHi)) after(() => translateAttemptQuestions(attemptId).catch(() => null));
    return <Round lang={lang} attemptId={attemptId} title={data.title} questions={data.questions} done={Object.fromEntries([...marked].map(([id, r]) => [id, r.outcome === "correct"]))} />;
  }

  const [{ data: a }, j] = await Promise.all([db.from("attempts").select("result").eq("id", attemptId).maybeSingle(), getJourney(user.id, lang, profile.exam)]);
  if (!a?.result) redirect(`/attempts/${attemptId}/report`);
  const result = a.result as MarkingResult;
  if (round.kind === "rescue")
    return (
      <Shell nav title={data.title} lang={lang}>
        <RescueResult lang={lang} attemptId={attemptId} result={result} />
      </Shell>
    );
  const chapter = j.chapters.find((c) => c.id === round.chapterId);
  const code = await challengeOfAttempt(attemptId, user.id);
  return (
    <Shell nav title={chapter?.name ?? data.title} lang={lang}>
      <RoundResult lang={lang} attemptId={attemptId} chapterId={round.chapterId} level={round.level} result={result} next={nextLevel(j.stars.get(round.chapterId))} challenge={code} />
    </Shell>
  );
}

/** After a round: stars, what it would bring in the exam, sure-but-wrong answers, and one clear next button. */
export function RoundResult({ lang, attemptId, chapterId, level, result, next, challenge }: { lang: Lang; attemptId: string; chapterId: string; level: JourneyLevel; result: MarkingResult; next: JourneyLevel | null; challenge: string | null }) {
  const n = result.total.correct + result.total.wrong + result.total.unattempted;
  const stars = starsFor(result.total.correct, n);
  const sureWrong = result.questions.filter((q) => q.outcome === "wrong" && (q.confidence ?? 0) >= SURE - 0.01).length;
  const luck = result.questions.filter((q) => q.outcome === "correct" && q.confidence !== null && q.confidence < SURE - 0.01).length;
  const boss = level === BOSS_LEVEL;
  // passed: go on; not passed: the same level with other questions
  const go: JourneyLevel | null = stars > 0 ? next : level;
  return (
    <>
      <section className="flex flex-col items-center gap-3 rounded-3xl bg-[#0E1440] p-7 text-center text-white">
        <Stars n={stars} label={tf(lang, "joStars", { n: stars, m: 3 })} className="h-12 w-12" />
        <h2 className="text-xl font-bold">{t(lang, stars === 0 ? "joResult0" : boss ? "joResultBoss" : stars === 3 ? "joResult3" : "joResult1")}</h2>
        <p className="text-sm leading-relaxed text-[#D5DAF2]">
          {tf(lang, "joRight", { n: result.total.correct, m: n })} {tf(lang, "joMarks", { s: result.total.score, m: result.total.maxScore })}
        </p>
      </section>
      {(sureWrong > 0 || luck > 0) && (
        <ul className="flex flex-col gap-2 text-sm leading-relaxed">
          {sureWrong > 0 && <li className="rounded-xl border border-red-200 bg-red-50 p-3 dark:border-red-900 dark:bg-red-950/40">{tf(lang, "joSureWrong", { n: sureWrong })}</li>}
          {luck > 0 && <li className="rounded-xl border border-sky-200 bg-sky-50 p-3 dark:border-sky-900 dark:bg-sky-950/40">{tf(lang, "joLuck", { n: luck })}</li>}
        </ul>
      )}
      <div className="flex flex-col items-start gap-3">
        {go ? (
          <form action={playLevel}>
            <input type="hidden" name="chapter" value={chapterId} />
            <input type="hidden" name="level" value={go} />
            <PlayButton className={buttonCls} busy={t(lang, "joBusy")}>
              {stars === 0 ? t(lang, "joRetry") : go === BOSS_LEVEL ? t(lang, "joGoBoss") : tf(lang, "joGoLevel", { n: go })}
            </PlayButton>
          </form>
        ) : (
          <Link href="/journey" className={buttonCls}>
            {t(lang, "joNextChapter")}
          </Link>
        )}
        {challenge ? (
          <Link href={`/challenge/${challenge}`} className={secondaryButtonCls}>
            {t(lang, "chCompare")}
          </Link>
        ) : (
          <form action={makeChallenge}>
            <input type="hidden" name="attempt" value={attemptId} />
            <PlayButton className={secondaryButtonCls} busy={t(lang, "joBusy")}>
              {t(lang, "chMake")}
            </PlayButton>
          </form>
        )}
        <Link href={`/attempts/${attemptId}/report`} className={`${linkCls} inline-flex min-h-11 items-center`}>
          {t(lang, "joReview")}
        </Link>
        <Link href={`/journey/${chapterId}`} className={`${linkCls} inline-flex min-h-11 items-center`}>
          {t(lang, "joBack")}
        </Link>
      </div>
    </>
  );
}

/** After a rescue round: marks taken back (answered right now), and back to the list. */
export function RescueResult({ lang, attemptId, result }: { lang: Lang; attemptId: string; result: MarkingResult }) {
  const won = result.questions.filter((q) => q.outcome === "correct").length;
  return (
    <>
      <section className="flex flex-col items-center gap-2 rounded-3xl bg-[#0E1440] p-7 text-center text-white">
        <p className="text-5xl font-bold tabular-nums">
          {won} / {result.questions.length}
        </p>
        <p className="text-base font-semibold text-[#D5DAF2]">{t(lang, won > 0 ? "reWon" : "reNotYet")}</p>
      </section>
      <div className="flex flex-col items-start gap-3">
        <Link href="/rescue" className={buttonCls}>
          {t(lang, "reBackTo")}
        </Link>
        <Link href={`/attempts/${attemptId}/report`} className={`${linkCls} inline-flex min-h-11 items-center`}>
          {t(lang, "joReview")}
        </Link>
      </div>
    </>
  );
}
