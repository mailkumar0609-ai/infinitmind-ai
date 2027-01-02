import { Suspense } from "react";
import { jeeSolution } from "@/lib/jee/solutions";
import { MathText } from "@/app/MathText";
import { QuestionPicture } from "@/app/QuestionPicture";
import { numericKeyText, parseNumericKey } from "@/lib/numericAnswer";
import { SUBJECTS, subjectOrder, type SubjectId } from "@/config/neetPattern";
import { ReportProblem } from "@/app/(student)/report/ReportProblem";
import { ExplainButton } from "@/app/(student)/ask/ExplainButton";
import { ncertTextMode, type NcertTextMode } from "@/config/content";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStudent } from "@/lib/auth/dal";
import { getReport, type ReviewQuestion } from "@/lib/tests/report";
import { acceptsAnswer } from "@/lib/agents/marker";
import { formatDuration, formatKey,
  formatMultiKey, marksMissed, negativeMarksLost, percent, scoreShare, tallyQuestions } from "@/lib/report";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { Tally } from "@/lib/types";
import { Shell, Loading, buttonCls, linkCls, secondaryButtonCls } from "@/app/ui";
import { SLOW_WRONG_SEC, timeAnalysis } from "@/lib/practiceInsights";
import { RankCard } from "@/app/RankEstimate";
import { JeeMarksRank } from "@/app/jee/JeeMarksRank";
import { startTest } from "@/app/(student)/tests/actions";
import { ForgetAttempt } from "@/app/ForgetAttempt";
import { detectMisconception } from "@/lib/misconception";
import { SocraticBox } from "@/app/(student)/ask/SocraticBox";
import { topMistake } from "@/lib/tests/topMistake";
import { skillMarks, QUICK_SEC, SINK_SEC, type SkillMarks } from "@/lib/agents/examSkills";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { after } from "next/server";
import { cachedHindi, translateItems, translateSolutions } from "@/lib/agent/translateServer";
import { trapsFor } from "@/lib/agent/trapServer";

type Params = Promise<{ attemptId: string }>;

export default function ReportPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading />}>
      <Report params={params} />
    </Suspense>
  );
}

async function Report({ params }: { params: Params }) {
  const { attemptId } = await params;
  const { user, profile } = await requireStudent(`/attempts/${attemptId}/report`);
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const ncertMode = ncertTextMode();
  const lang = profile.preferredLanguage;
  const out = await getReport(attemptId, user.id, lang);
  if (out.kind === "missing") notFound();
  if (out.kind === "open") redirect(`/attempts/${attemptId}`);
  const d = out.data;
  const r = d.result;
  // Worked solutions written ahead of time (solutions agent): the student's language first, else English
  const sols = await workedSolutions(d.questions.map((q) => q.questionId), lang);
  // Hindi-medium: English-only worked solutions are translated in the background for the next open
  if (lang === "hi" && [...sols.values()].some((x) => x.lang !== "hi")) {
    const ids = [...sols.entries()].filter(([, x]) => x.lang !== "hi").map(([id]) => id);
    after(() => translateSolutions(ids).catch(() => null));
  }
  // The mistake map: the idea each question tests and why the wrong option chosen was tempting (Hindi when ready)
  const rawTraps = await trapsFor(await getSupabaseServer(), d.questions.filter((q) => q.outcome !== "correct").map((q) => q.questionId));
  const trapItems = [...rawTraps].flatMap(([id, x]) => [{ id: `${id}/idea`, text: x.idea }, ...x.traps.map((tr) => ({ id: `${id}/${tr.label}`, text: tr.trap }))]);
  const trapHi = lang === "hi" ? await cachedHindi(await getSupabaseServer(), "trap", trapItems) : new Map<string, string>();
  if (lang === "hi" && trapHi.size < trapItems.length) after(() => translateItems(getSupabaseAdminServer(), "trap", trapItems, { purpose: "translate-live" }).then(() => undefined));
  const traps: Traps = new Map(
    [...rawTraps].map(([id, x]) => [id, { idea: trapHi.get(`${id}/idea`) ?? x.idea, byLabel: new Map(x.traps.map((tr) => [tr.label, trapHi.get(`${id}/${tr.label}`) ?? tr.trap])) }]),
  );
  const subj = (s: string) => (s === "mathematics" || SUBJECTS.includes(s as SubjectId) ? t(lang, s as SubjectId) : s);
  const lost = negativeMarksLost(r, d.pattern);
  const missed = marksMissed(r, d.pattern);
  const ta = timeAnalysis(d.questions);
  // short JEE tests use the plain chapter-test pattern, so the exam is read from the questions (JEE ones are pictures)
  const jee = d.pattern.exam === "jee-main" || d.questions.some((q) => q.pictureOnly);
  const quickWrong = d.questions.filter((q) => q.outcome === "wrong" && (q.timeTakenSec ?? QUICK_SEC) < QUICK_SEC).length;

  return (
    <Shell nav title={t(lang, "reportTitle")} lang={lang} wide>
      <ForgetAttempt attemptId={attemptId} />
      <p className="font-medium">{d.title}</p>

      {/* headline */}
      <section className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900 p-5">
        <p className="flex items-baseline gap-2">
          <span className="text-sm text-zinc-500">{t(lang, "scoreLabel")}</span>
          <span className="text-4xl font-semibold tabular-nums">{r.total.score}</span>
          <span className="text-zinc-500">
            {t(lang, "outOfWord")} {r.total.maxScore}
          </span>
        </p>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <Stat label={t(lang, "correctWord")} value={r.total.correct} cls="text-emerald-700 dark:text-emerald-400" />
          <Stat label={t(lang, "wrongWord")} value={r.total.wrong} cls="text-red-700 dark:text-red-400" />
          <Stat label={t(lang, "skippedWord")} value={r.total.unattempted} />
          <Stat label={t(lang, "accuracyLabel")} value={percent(r.total.correct + r.total.wrong ? r.accuracy : null)} />
          <Stat label={t(lang, "attemptRateLabel")} value={percent(r.attemptRate)} />
          <Stat label={t(lang, "timeSpentLabel")} value={formatDuration(r.totalTimeSec)} />
        </dl>
        <ul className="list-disc pl-5 text-sm text-zinc-700 dark:text-zinc-300">
          {lost > 0 && <li>{tf(lang, "negCost", { n: lost })}</li>}
          {missed > 0 && <li>{tf(lang, "marksMissed", { n: missed })}</li>}
        </ul>
      </section>

      {d.coach && d.coach.summary.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "coachTitle")}</h2>
          <ul className="flex flex-col gap-2">
            {d.coach.summary.map((s) => (
              <li key={s.type} className="rounded-md border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                <p className="flex flex-wrap justify-between gap-2 font-medium">
                  <span>{t(lang, `mt_${s.type}` as MsgKey)}</span>
                  <span className="text-zinc-500">{tf(lang, "coachCount", { n: s.count, m: s.marksLost })}</span>
                </p>
                <p className="text-zinc-600 dark:text-zinc-400">{t(lang, (jee && s.type === "concept-gap" ? "jeeMaConcept" : `ma_${s.type}`) as MsgKey)}</p>
              </li>
            ))}
          </ul>
          <Link href="/plan" className={linkCls}>
            {t(lang, "planLink")} →
          </Link>
        </section>
      )}

      {r.questions.length >= SKILL_MIN_QUESTIONS && (
        <Link href={`/mock/review/${attemptId}`} className={`${buttonCls} w-full justify-center text-center sm:w-auto sm:self-start`}>
          {t(lang, "pmOpen")}
        </Link>
      )}
      {r.questions.length >= SKILL_MIN_QUESTIONS && <ExamSkillsCard lang={lang} sk={skillMarks(r)} strategy={!jee} />}

      {/* by subject */}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "bySubjectTitle")}</h2>
        <TallyTable
          lang={lang}
          rows={(Object.entries(r.bySubject) as [SubjectId, Tally][]).sort(([a], [b]) => subjectOrder(a) - subjectOrder(b)).map(([s, tally]) => ({ key: s, name: subj(s), tally }))}
        />
      </section>

      {/* NCERT sections to revise */}
      {d.revise.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "reviseTitle")}</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "reviseHelp")}</p>
          <ol className="flex flex-col gap-2">
            {d.revise.map((s) => (
              <li key={s.id} className="rounded-md bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
                <p className="font-medium">
                  {s.sectionNo} {s.title}
                </p>
                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                  {d.chapterNames.get(s.chapterId) ?? s.chapterId} · {tf(lang, "missCounts", { w: s.wrong, s: s.skipped })}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {r.total.maxScore === 720 && <RankCard lang={lang} score={r.total.score} />}
      {d.pattern.exam === "jee-main" && r.total.maxScore === 300 && <JeeMarksRank lang={lang} low={r.total.score} />}

      {ta && (
        <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "taTitle")}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-zinc-500">
                <tr>
                  <th className="py-1 pr-3 font-medium">{t(lang, "taSubject")}</th>
                  <th className="py-1 pr-3 font-medium">{t(lang, "taQuestions")}</th>
                  <th className="py-1 pr-3 font-medium">{t(lang, "taTotal")}</th>
                  <th className="py-1 pr-3 font-medium">{t(lang, "taAvg")}</th>
                  <th className="py-1 pr-3 font-medium">{t(lang, "taCorrect")}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {ta.bySubject.map((s) => (
                  <tr key={s.subject} className="border-t border-zinc-100 dark:border-zinc-800">
                    <td className="py-1.5 pr-3">{subj(s.subject)}</td>
                    <td className="py-1.5 pr-3">{s.questions}</td>
                    <td className="py-1.5 pr-3">{formatDuration(s.totalSec)}</td>
                    <td className="py-1.5 pr-3">{formatDuration(s.avgSec)}</td>
                    <td className="py-1.5 pr-3">{s.correct}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-sm">
            <span className="font-medium">{t(lang, "taSlowest")}:</span>{" "}
            {ta.slowest.map((q) => `${tf(lang, "taQ", { n: q.n })} (${formatDuration(q.sec)})`).join(", ")}
          </p>
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            {ta.slowWrong.length > 0
              ? tf(lang, "taSkip", {
                  list: ta.slowWrong.map((q) => tf(lang, "taQ", { n: q.n })).join(", "),
                  sec: SLOW_WRONG_SEC,
                  time: formatDuration(ta.slowWrongSec),
                })
              : quickWrong >= 3
                ? tf(lang, "taTooFast", { n: quickWrong, s: QUICK_SEC })
                : t(lang, "taNoSkip")}
          </p>
        </section>
      )}

      {/* chapters */}
      {d.chapters.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "chaptersTitle")}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-zinc-500">
                <tr>
                  <th className="py-1 pr-2 font-medium">{t(lang, "chapterCol")}</th>
                  <th className="px-2 py-1 text-right font-medium">{t(lang, "questionsCol")}</th>
                  <th className="px-2 py-1 text-right font-medium">{t(lang, "correctWord")}</th>
                  <th className="px-2 py-1 text-right font-medium">{t(lang, "wrongWord")}</th>
                  <th className="px-2 py-1 text-right font-medium">{t(lang, "skippedWord")}</th>
                  <th className="py-1 pl-2 text-right font-medium">{t(lang, "marksCol")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {d.chapters.map((c) => (
                  <tr key={c.chapterId}>
                    <td className="py-1.5 pr-2">{c.name}</td>
                    <td className="px-2 text-right tabular-nums">{c.questions}</td>
                    <td className="px-2 text-right tabular-nums">{c.correct}</td>
                    <td className="px-2 text-right tabular-nums">{c.wrong}</td>
                    <td className="px-2 text-right tabular-nums">{c.skipped}</td>
                    <td className="pl-2 text-right tabular-nums">
                      {c.score}/{c.maxScore}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* tutor: work through the one mistake that matters most, with guiding questions (no answer given away) */}
      {(() => {
        const top = topMistake(d.questions.filter((q) => !q.pictureOnly)); // a tutor cannot read a picture-only question
        if (!top) return null;
        const text = [top.stemEn, ...top.options.map((o) => `(${o.label}) ${o.textEn}`)].join("\n").slice(0, 1400);
        return (
          <section className="flex flex-col gap-3 rounded-2xl border-2 border-brand-300 bg-brand-50 p-5 dark:border-brand-700 dark:bg-brand-950/40">
            <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{tf(lang, "topMistakeTitle", { n: top.n })}</h2>
            <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "topMistakeHelp")}</p>
            <SocraticBox lang={lang} initial={text} embedded />
          </section>
        );
      })()}

      {/* question review */}
      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "reviewTitle")}</h2>
        <ReviewGroup lang={lang} attemptId={attemptId} mode={ncertMode} sols={sols} traps={traps} label="reviewWrong" items={d.questions.filter((q) => q.outcome === "wrong")} open />
        <ReviewGroup lang={lang} attemptId={attemptId} mode={ncertMode} sols={sols} traps={traps} label="reviewSkipped" items={d.questions.filter((q) => q.outcome === "unattempted")} />
        <ReviewGroup lang={lang} attemptId={attemptId} mode={ncertMode} sols={sols} traps={traps} label="reviewCorrect" items={d.questions.filter((q) => q.outcome === "correct")} />
        <ReviewGroup
          lang={lang}
          attemptId={attemptId}
          mode={ncertMode}
          sols={sols}
          label="reviewOther"
          items={d.questions.filter((q) => q.outcome === "bonus" || q.outcome === "ungraded" || q.outcome === "excluded")}
        />
      </section>

      <p className="text-xs text-zinc-500">{t(lang, jee ? "keyNoteJee" : "keyNote")}</p>

      <div className="flex flex-wrap items-center gap-3">
        <form action={startTest}>
          <input type="hidden" name="testId" value={d.testId} />
          <button type="submit" className={secondaryButtonCls}>
            {t(lang, "retakeTest")}
          </button>
        </form>
        <Link href="/tests" className={buttonCls}>
          {t(lang, "backToTests")}
        </Link>
        <Link href="/ncert" className={linkCls}>
          {t(lang, "ncertSearchLink")}
        </Link>
      </div>
    </Shell>
  );
}

function Stat({ label, value, cls = "" }: { label: string; value: string | number; cls?: string }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`text-lg font-semibold tabular-nums ${cls}`}>{value}</dd>
    </div>
  );
}

function TallyTable(props: { lang: Lang; rows: { key: string; name: string; tally: Tally }[] }) {
  const { lang, rows } = props;
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-zinc-500">
        <tr>
          <th className="py-1 pr-2 font-medium" />
          <th className="px-2 py-1 text-right font-medium">{t(lang, "questionsCol")}</th>
          <th className="px-2 py-1 text-right font-medium">{t(lang, "correctWord")}</th>
          <th className="px-2 py-1 text-right font-medium">{t(lang, "wrongWord")}</th>
          <th className="px-2 py-1 text-right font-medium">{t(lang, "skippedWord")}</th>
          <th className="py-1 pl-2 text-right font-medium">{t(lang, "marksCol")}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {rows.map(({ key, name, tally }) => (
          <tr key={key}>
            <td className="py-1.5 pr-2 font-medium">{name}</td>
            <td className="px-2 text-right tabular-nums">{tallyQuestions(tally)}</td>
            <td className="px-2 text-right tabular-nums">{tally.correct}</td>
            <td className="px-2 text-right tabular-nums">{tally.wrong}</td>
            <td className="px-2 text-right tabular-nums">{tally.unattempted}</td>
            <td className="pl-2 text-right tabular-nums">
              {tally.score}/{tally.maxScore} <span className="text-xs text-zinc-500">({percent(scoreShare(tally))})</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

type Traps = Map<string, { idea: string; byLabel: Map<string, string> }>;

function ReviewGroup(props: { lang: Lang; label: MsgKey; items: ReviewQuestion[]; open?: boolean; attemptId: string; mode: NcertTextMode; sols: Map<string, Solution>; traps?: Traps }) {
  const { lang, label, items, open, attemptId, mode, sols, traps } = props;
  if (items.length === 0) return null;
  return (
    <details open={open} className="rounded-md border border-zinc-200 dark:border-zinc-800">
      <summary className="cursor-pointer px-3 py-2 font-medium">{tf(lang, label, { n: items.length })}</summary>
      <ol className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
        {items.map((q) => (
          <ReviewItem key={q.questionId} q={q} lang={lang} attemptId={attemptId} mode={mode} sol={sols.get(q.questionId) ?? null} trap={traps?.get(q.questionId) ?? null} />
        ))}
      </ol>
    </details>
  );
}

function ReviewItem(props: { q: ReviewQuestion; lang: Lang; attemptId: string; mode: NcertTextMode; sol: Solution | null; trap: { idea: string; byLabel: Map<string, string> } | null }) {
  const { q, lang, attemptId, mode, sol, trap } = props;
  const numericKey = q.answer === "BONUS" ? null : parseNumericKey(q.numericKey);
  const tempting = trap && q.outcome === "wrong" && q.chosen ? (trap.byLabel.get(q.chosen) ?? null) : null;
  const optText = (label: string | null) => q.options.find((o) => o.label === label)?.textEn ?? "";
  const slip =
    q.outcome === "wrong" && q.chosen && typeof q.answer === "string" && q.answer !== "BONUS"
      ? detectMisconception({ stem: q.stemEn, chosenText: optText(q.chosen), answerText: optText(q.answer) })
      : null;
  return (
    <li className="flex flex-col gap-2 px-3 py-4 text-sm">
      <div className="flex gap-2">
        <span className="font-semibold">{q.n}.</span>
        <p className="whitespace-pre-line">{(lang === "hi" && q.stemHi) || q.stemEn}</p>
      </div>
      {q.diagramUrl && <QuestionPicture src={(lang === "hi" && q.diagramUrlHi) || q.diagramUrl} whole={q.pictureOnly} alt={q.pictureOnly ? t(lang, "pictureQuestionAlt") : ""} className={q.pictureOnly ? "" : "ml-6"} />}
      <ul className="ml-6 flex flex-col gap-1">
        {!q.pictureOnly && q.options.map((o) => {
          const isKey = acceptsAnswer(q.answer, o.label);
          const isChosen = q.chosen === o.label;
          const cls = isKey
            ? "border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40"
            : isChosen
              ? "border-red-600 bg-red-50 dark:bg-red-950/40"
              : "border-transparent";
          return (
            <li key={o.label} className={`whitespace-pre-line rounded border px-2 py-1 ${cls}`}>
              ({o.label}) {(lang === "hi" && o.textHi) || o.textEn}
            </li>
          );
        })}
      </ul>
      <p className="ml-6 text-xs text-zinc-600 dark:text-zinc-400">
        {t(lang, "yourAnswer")}: <strong>{q.chosen ?? (q.chosenMulti?.length ? q.chosenMulti.join(", ") : q.numeric || t(lang, "noAnswer"))}</strong>
        {q.answer && q.answer !== "BONUS" && (
          <>
            {" · "}
            {t(lang, "correctAnswer")}: <strong>{formatKey(q.answer, t(lang, "orWord"))}</strong>
          </>
        )}
        {q.multiKey && (
          <>
            {" · "}
            {t(lang, "correctAnswer")}: <strong>{formatMultiKey(q.multiKey, t(lang, "orWord"))}</strong>
          </>
        )}
        {q.marksCorrect !== undefined && (
          <>
            {" · "}
            {tf(lang, "marksGot", { m: q.marks, c: q.marksCorrect })}
            {q.partial && ` (${t(lang, "partlyRight")})`}
          </>
        )}
        {numericKey && (
          <>
            {" · "}
            {t(lang, "correctAnswer")}: <strong>{numericKeyText(numericKey)}</strong>
          </>
        )}
        {q.timeTakenSec != null && q.timeTakenSec > 0 && <> · {tf(lang, "timeOnQuestion", { t: formatDuration(q.timeTakenSec) })}</>}
      </p>
      {q.mistake && (
        <p className="ml-6 self-start rounded bg-zinc-100 px-2 py-0.5 text-xs font-medium dark:bg-zinc-800">
          {t(lang, `mt_${q.mistake}` as MsgKey)}
        </p>
      )}
      {slip && <p className="ml-6 rounded bg-amber-50 px-2 py-1 text-xs dark:bg-amber-950/40">{t(lang, `mc_${slip}` as MsgKey)}</p>}
      {trap && q.outcome !== "correct" && (
        <div className="ml-6 flex flex-col gap-1 rounded-md border border-amber-200 bg-amber-50/70 p-2 text-sm dark:border-amber-900 dark:bg-amber-950/30">
          {tempting && (
            <p>
              <span className="font-semibold">{tf(lang, "trapWhy", { l: q.chosen ?? "" })}</span> {tempting}
            </p>
          )}
          <p>
            <span className="font-semibold">{t(lang, "trapIdea")}</span> {trap.idea}
          </p>
        </div>
      )}
      {sol && sol.answer === keyText(q) && (
        <details open={q.outcome !== "correct"} className="ml-6 rounded-md border border-emerald-200 bg-emerald-50/60 p-2 dark:border-emerald-900 dark:bg-emerald-950/30">
          <summary className="cursor-pointer text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            {t(lang, sol.calc || sol.official ? "solCalcTitle" : "solConceptTitle")} · ✓ {t(lang, sol.teacher ? "solTeacherChecked" : sol.official ? "solJeeChecked" : sol.calc ? "solCalcChecked" : "solConceptChecked")}
            {sol.lang !== lang && ` · ${t(lang, "solInEnglish")}`}
          </summary>
          {sol.official ? <MathText className="mt-2 text-sm leading-relaxed">{sol.body}</MathText> : <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{sol.body}</p>}
          {sol.sources.length > 0 && (
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              NCERT: {sol.sources.map((x) => `[${x.n}] ${x.heading ?? ""}`).join(" · ")}
            </p>
          )}
        </details>
      )}
      {q.outcome === "bonus" && <p className="ml-6 text-xs">{t(lang, "bonusNote")}</p>}
      {q.outcome === "ungraded" && <p className="ml-6 text-xs">{t(lang, "ungradedNote")}</p>}
      {q.outcome === "excluded" && <p className="ml-6 text-xs">{t(lang, "excludedNote")}</p>}
      {q.passages.map((p, i) => (
        <details key={p.id} open={i === 0 && q.outcome !== "correct"} className="ml-6 rounded-md bg-brand-50 p-2 dark:bg-brand-950/30">
          <summary className="cursor-pointer text-xs font-medium text-brand-800 dark:text-brand-300">
            {t(lang, "ncertRead")} · {q.chapterName ? `${q.chapterName} · ` : ""}
            {p.heading}
          </summary>
          <p className="mt-2 text-sm leading-relaxed">{p.content}</p>
        </details>
      ))}
      {(q.chapterName || q.section || q.ncertRef) && (
        <p className="ml-6 text-xs text-zinc-500">
          NCERT: {[q.chapterName, q.section && `${q.section.sectionNo} ${q.section.title}`, q.ncertRef].filter(Boolean).join(" · ")}
        </p>
      )}
      {!q.pictureOnly && (q.outcome === "wrong" || q.outcome === "unattempted") && (
        <div className="ml-6 flex flex-col">
          <ExplainButton attemptId={attemptId} questionId={q.questionId} lang={lang} mode={mode} />
        </div>
      )}
      <div className="ml-6">
        <ReportProblem kind="question" itemId={q.questionId} lang={lang} />
      </div>
    </li>
  );
}


/** Exam skills: shown for papers of 45+ questions (a subject part or more); short chapter tests are not judged as exams. */
const SKILL_MIN_QUESTIONS = 45;

function ExamSkillsCard({ lang, sk, strategy }: { lang: Lang; sk: SkillMarks; strategy: boolean }) {
  const rows: { key: MsgKey; vars: Record<string, string | number>; marks: number; est?: boolean }[] = [];
  if (sk.quickGuesses.count) rows.push({ key: "esQuick", vars: { n: sk.quickGuesses.count, s: QUICK_SEC }, marks: sk.quickGuesses.marks });
  if (sk.unsure.count) rows.push({ key: sk.unsure.marks > 0 ? "esUnsureLost" : "esUnsureOk", vars: { n: sk.unsure.count, r: sk.unsure.right }, marks: sk.unsure.marks });
  if (sk.timeSinks.count) rows.push({ key: sk.timeSinks.estMarks ? "esSinks" : "esSinksNoBlank", vars: { n: sk.timeSinks.count, m: sk.timeSinks.minutes, s: Math.round(SINK_SEC / 60), b: sk.timeSinks.blankAtEnd }, marks: sk.timeSinks.estMarks, est: true });
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/30">
      <h2 className="text-lg font-semibold text-amber-950 dark:text-amber-100">{t(lang, "esTitle")}</h2>
      <p className="text-sm text-amber-950 dark:text-amber-100">{sk.total > 0 ? tf(lang, "esTotal", { n: sk.total }) : t(lang, "esNone")}</p>
      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => (
            <li key={row.key} className="flex items-start justify-between gap-3 rounded-xl bg-white p-3 text-sm dark:bg-zinc-900">
              <span>{tf(lang, row.key, row.vars)}</span>
              {row.marks > 0 && (
                <span className="shrink-0 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {row.est ? "≈" : ""}+{row.marks}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-amber-900 dark:text-amber-200">{t(lang, "esMarkHint")}</p>
      {strategy && (
        <Link href="/mock/strategy" className={`${buttonCls} self-start`}>
          {t(lang, "esStrategyLink")}
        </Link>
      )}
    </section>
  );
}

/** The official key as stored with a solution: "B", "18", "0.14..0.16" or "A,C|A". */
const keyText = (q: ReviewQuestion) => q.answer ?? q.numericKey ?? q.multiKey?.map((s) => s.join(",")).join("|");

interface Solution {
  body: string;
  answer: string;
  lang: string;
  calc: boolean;
  /** JEE solution written for a picture question and checked against the official key (text with $maths$). */
  official: boolean;
  /** a subject teacher found no mistake */
  teacher?: boolean;
  sources: { n: number; heading: string | null }[];
}

/** Live worked solutions for these questions (RLS: live ones only), in the student's language, else English. */
async function workedSolutions(ids: string[], lang: Lang): Promise<Map<string, Solution>> {
  const out = new Map<string, Solution>();
  for (const id of ids) {
    const s = jeeSolution(id);
    if (s) out.set(id, { body: s.body, answer: s.answer, lang: "en", calc: false, official: true, sources: [] });
  }
  if (!ids.length) return out;
  const { data } = await (await getSupabaseServer()).from("question_explanations").select("question_id, lang, answer, body, sources, checked_by, teacher_ok").in("question_id", ids).is("withdrawn_at", null);
  for (const r of data ?? []) {
    const prev = out.get(r.question_id as string);
    if (prev && (prev.lang === lang || (prev.official && r.lang !== lang))) continue;
    out.set(r.question_id as string, {
      body: r.body as string,
      answer: r.answer as string,
      lang: r.lang as string,
      calc: String(r.checked_by ?? "").startsWith("code:"),
      official: String(r.checked_by ?? "").endsWith("official-key"),
      teacher: !!r.teacher_ok,
      sources: ((r.sources as { n: number; heading: string | null }[]) ?? []).map((x) => ({ n: x.n, heading: x.heading })),
    });
  }
  return out;
}
