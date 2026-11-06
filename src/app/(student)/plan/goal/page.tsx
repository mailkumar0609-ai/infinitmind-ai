import { Suspense } from "react";
import Link from "next/link";
import { getConsentState, requireStudent } from "@/lib/auth/dal";
import { goalFor } from "@/lib/agent/goal";
import { getPrediction } from "@/lib/agent/weeklyMock";
import { getCourse } from "@/lib/course/server";
import { buildPlan, correctFor, type Block, type ChapterStatus, type Phase } from "@/lib/agents/blueprint";
import { indiaDay } from "@/lib/agents/goalAgent";
import { partQuestions } from "@/lib/agents/predictor";
import { rankForScore, roundRank } from "@/lib/rank/estimate";
import { TRACKS, examDate, examYearFor } from "@/config/tracks";
import { setTargetScore } from "@/app/(student)/plan/actions";
import { startPredictionTest } from "@/app/(student)/tests/actions";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { Shell, Loading, buttonCls, linkCls } from "@/app/ui";

/** The full plan from today's predicted score to the student's target (Goal blueprint, src/lib/agents/blueprint.ts). */
export default function GoalPlanPage() {
  return (
    <Suspense fallback={<Loading />}>
      <GoalPlan />
    </Suspense>
  );
}

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";
const pct = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);
const day = (lang: Lang, iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
const STATUS: Record<ChapterStatus, string> = {
  strong: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  build: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  fix: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  new: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

async function GoalPlan() {
  const { user, profile } = await requireStudent("/plan/goal");
  const lang = profile.preferredLanguage;
  const consent = await getConsentState(profile);
  const stage = profile.studyStage ?? "class12";
  const [goal, pred, course] = await Promise.all([
    consent.tracking ? goalFor(user.id, new Date(), undefined, { suggest: true }).catch(() => null) : null,
    consent.tracking ? getPrediction().catch(() => null) : null,
    getCourse(user.id, { ...profile, studyStage: stage }, lang).catch(() => null),
  ]);
  const today = indiaDay(new Date());
  const examYear = examYearFor(stage, profile.targetYear, new Date());
  const exam = course?.examDate ?? indiaDay(examDate(examYear));
  const { bp, scored, target, phases, focusNow } = buildPlan({ stage, today, exam, goal, prediction: pred, course, questionsOf: partQuestions });
  const rank = target !== null ? rankForScore(target) : null;
  const allQ = bp.subjects.reduce((a, s) => a + s.questions, 0);
  const daily = course?.daily;
  const hours = profile.dailyStudyHours ?? TRACKS[stage].dailyHours;
  const stageKey = stage === "class11" ? "stageClass11" : stage === "class12" ? "stageClass12" : "stageDropper";

  return (
    <Shell nav title={target !== null ? tf(lang, "goalPlanTitle", { t: target }) : t(lang, "bpTitleShort")} lang={lang} wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {tf(lang, "bpTrack", { s: t(lang, stageKey), y: examYear, d: day(lang, exam), h: hours })}{" "}
        <Link href="/profile" className={linkCls}>
          {t(lang, "bpTrackChange")}
        </Link>
      </p>

      <section className="flex flex-col gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/40">
        <h2 className="text-lg font-semibold text-emerald-950 dark:text-emerald-100">{t(lang, "bpAuto")}</h2>
        <ol className="list-decimal pl-5 text-sm leading-relaxed text-emerald-950 dark:text-emerald-100">
          <li>{t(lang, "bpAuto_1")}</li>
          <li>{t(lang, "bpAuto_2")}</li>
          <li>{t(lang, "bpAuto_3")}</li>
          <li>{t(lang, "bpAuto_4")}</li>
        </ol>
        {focusNow.learn.length + focusNow.fix.length > 0 && (
          <p className="text-sm font-medium text-emerald-950 dark:text-emerald-100">
            {tf(lang, "bpAutoNow", { c: [...new Set([...focusNow.learn, ...focusNow.fix])].map((id) => bp.chapters.find((c) => c.chapterId === id)?.name ?? bp.blocks[0]?.learn.find((c) => c.chapterId === id)?.name ?? id).join(", ") })}
          </p>
        )}
        <Link href="/today" className={`${buttonCls} self-start`}>
          {t(lang, "bpAutoGo")}
        </Link>
      </section>

      {goal?.suggested && target !== null && (
        <section className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
          <p className="text-sm text-brand-950 dark:text-brand-100">{tf(lang, "bpSuggested", { t: target, p: goal.projected ?? 0 })}</p>
          <div className="flex flex-wrap items-center gap-3">
            <form action={setTargetScore}>
              <input type="hidden" name="target" value={target} />
              <button type="submit" className={buttonCls}>
                {tf(lang, "bpSuggestedSet", { t: target })}
              </button>
            </form>
            <Link href="/today" className={linkCls}>
              {t(lang, "bpSuggestedOther")}
            </Link>
          </div>
        </section>
      )}

      {!scored && (
        <section className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
          <p className="text-sm text-brand-950 dark:text-brand-100">{t(lang, consent.tracking ? "bpNoScore" : "bpNoTracking")}</p>
          {consent.tracking && (
            <form action={startPredictionTest}>
              <button type="submit" className={buttonCls}>
                {t(lang, "bpNoScoreTest")}
              </button>
            </form>
          )}
        </section>
      )}

      <Phases lang={lang} phases={phases} hours={hours} />

      {scored && goal && target !== null && (
      <section className="flex flex-col gap-3 rounded-2xl bg-brand-950 p-5 text-white">
        <dl className="grid grid-cols-3 gap-3">
          <div>
            <dt className="text-xs text-brand-200">{t(lang, "goalProjected")}</dt>
            <dd className="text-3xl font-semibold tabular-nums">{goal.projected}</dd>
          </div>
          <div>
            <dt className="text-xs text-brand-200">{t(lang, "bpTarget")}</dt>
            <dd className="text-3xl font-semibold tabular-nums">{target}</dd>
          </div>
          <div>
            <dt className="text-xs text-brand-200">{t(lang, "bpReachable")}</dt>
            <dd className="text-3xl font-semibold tabular-nums">{goal.reachable ?? "–"}</dd>
          </div>
        </dl>
        {rank && <p className="text-sm text-brand-100">{tf(lang, "bpRank", { t: target, r: roundRank(rank).toLocaleString("en-IN") })}</p>}
        <p className="text-sm leading-relaxed text-brand-50">
          {goal.status === "stretch"
            ? tf(lang, "bpHonestStretch", { r: goal.reachable ?? 0, t: target, w: goal.perWeek ?? 0 })
            : goal.status === "ahead"
              ? tf(lang, "bpHonestAhead", { t: target })
              : tf(lang, "bpHonestOk", { t: target, w: goal.perWeek ?? 0 })}
        </p>
      </section>
      )}

      {/* 2. What the target means on exam day */}
      {target !== null && bp.subjects.length > 0 && (
      <section className={card}>
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{tf(lang, "bpExamDay", { t: target })}</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[34rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-zinc-600 dark:text-zinc-400">
                <th className="py-2 pr-3 font-medium">{t(lang, "bpSubject")}</th>
                <th className="py-2 pr-3 font-medium">{t(lang, "bpNow")}</th>
                <th className="py-2 pr-3 font-medium">{t(lang, "bpTarget")}</th>
                <th className="py-2 pr-3 font-medium">{t(lang, "bpRight")}</th>
                <th className="py-2 font-medium">{t(lang, "bpAccuracy")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {bp.subjects.map((s) => (
                <tr key={s.group}>
                  <td className="py-2 pr-3 font-medium">{t(lang, s.group)}</td>
                  <td className="py-2 pr-3 tabular-nums">{s.now}</td>
                  <td className="py-2 pr-3 tabular-nums font-semibold">
                    {s.target}
                    <span className="font-normal text-zinc-500"> / {s.max}</span>
                  </td>
                  <td className="py-2 pr-3 tabular-nums">{tf(lang, "bpRightOf", { c: s.correctNeeded, n: s.questions })}</td>
                  <td className="py-2 tabular-nums">
                    {pct(s.accuracyNow)} → <span className="font-semibold">{pct(s.accuracyNeeded)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
          {tf(lang, "bpMarking", { t: target, c: correctFor(target, allQ), n: allQ, b: Math.ceil(target / 4) })}
        </p>
      </section>
      )}

      {/* 3. Month by month */}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "bpRoad")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "bpRoadHelp")}</p>
        <ol className="flex flex-col gap-3">
          {bp.blocks.map((b, i) => (
            <BlockCard key={b.to} lang={lang} b={b} n={i + 1} mockGap={b.phase === "revision" ? TRACKS[stage].finalMockEveryDays : (goal?.mockEveryDays ?? TRACKS[stage].mockEveryDays)} />
          ))}
        </ol>
      </section>

      {/* 4. Every day */}
      <section className={card}>
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "bpDaily")}</h2>
        <ul className="list-disc pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {daily && <li>{tf(lang, "bpDailyLearn", { m: daily.learnMinutes })}</li>}
          <li>{tf(lang, "bpDailyMission", { n: goal?.missionSize ?? daily?.questions ?? 20 })}</li>
          {daily && <li>{tf(lang, "bpDailyPractice", { m: daily.practiceMinutes })}</li>}
          <li>{t(lang, "bpDailyMistakes")}</li>
          <li>{tf(lang, "bpDailyMock", { d: goal?.mockEveryDays ?? TRACKS[stage].mockEveryDays })}</li>
          <li>{t(lang, "bpDailySleep")}</li>
        </ul>
        <Link href="/plan" className={linkCls}>
          {t(lang, "bpHours")}
        </Link>
      </section>

      {/* 5. Chapter targets */}
      {bp.chapters.length > 0 && (
      <section className={card}>
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "bpChapters")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "bpChaptersHelp")}</p>
        <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">{t(lang, "bpLegend")}</p>
        {bp.subjects.map((s) => {
          const list = bp.chapters.filter((c) => c.group === s.group);
          const fix = list.filter((c) => c.status === "fix").length;
          return (
            <details key={s.group} open={s.group === bp.subjects.slice().sort((a, b) => b.target - b.now - (a.target - a.now))[0]?.group} className="rounded-xl border border-zinc-200 dark:border-zinc-800">
              <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
                {t(lang, s.group)} · {tf(lang, "bpChapterCount", { n: list.length, f: fix, a: pct(s.accuracyNeeded) })}
              </summary>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] text-sm">
                  <thead>
                    <tr className="text-left text-xs text-zinc-600 dark:text-zinc-400">
                      <th className="px-3 py-2 font-medium">{t(lang, "bpChapter")}</th>
                      <th className="px-2 py-2 font-medium">{t(lang, "bpQs")}</th>
                      <th className="px-2 py-2 font-medium">{t(lang, "bpYours")}</th>
                      <th className="px-2 py-2 font-medium">{t(lang, "bpStatus")}</th>
                      <th className="px-2 py-2 font-medium">{t(lang, "bpAtStake")}</th>
                      <th className="px-3 py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {list.map((c) => (
                      <tr key={c.chapterId}>
                        <td className="px-3 py-2">{c.name}</td>
                        <td className="px-2 py-2 tabular-nums">{c.questions}</td>
                        <td className="px-2 py-2 tabular-nums">{c.answered < 3 ? "–" : pct(c.accuracy)}</td>
                        <td className="px-2 py-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[c.status]}`}>{t(lang, `bpSt_${c.status}` as MsgKey)}</span>
                        </td>
                        <td className="px-2 py-2 tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">{c.marks > 0 ? `+${c.marks}` : ""}</td>
                        <td className="px-3 py-2">
                          <Link href={`/ncert/read/${c.chapterId}`} className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-300">
                            {t(lang, "goalPlanRead")}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          );
        })}
      </section>
      )}

      {/* 6. How this plan is made */}
      <section className={card}>
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "bpHow")}</h2>
        <ul className="list-disc pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
          {pred?.enoughData && <li>{tf(lang, "bpHowAnswers", { n: pred.answered })}</li>}
          <li>{t(lang, "bpHowStage")}</li>
          <li>{t(lang, "bpHowWeight")}</li>
          <li>{t(lang, "bpHowRank")}</li>
          <li>{t(lang, "bpHowDaily")}</li>
          <li>{t(lang, "bpHowNoPromise")}</li>
        </ul>
      </section>
    </Shell>
  );
}

function BlockCard({ lang, b, n, mockGap }: { lang: Lang; b: Block; n: number; mockGap: number }) {
  const groups = ["physics", "chemistry", "biology"] as const;
  const tag = b.final ? t(lang, "bpFinal") : b.phase === "revision" ? tf(lang, "bpRound", { n: b.round ?? 1 }) : t(lang, "bpLearnFix");
  return (
    <li className={card}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-semibold">
          {tf(lang, "bpBlock", { n })} · {day(lang, b.from)} – {day(lang, b.to)}
        </h3>
        <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-900 dark:bg-brand-950/60 dark:text-brand-200">{tag}</span>
      </div>
      {b.score !== null && (
        <p className="text-sm">
          {tf(lang, "bpBlockTarget", { d: day(lang, b.to) })} <span className="text-xl font-semibold tabular-nums">{b.score}</span>
        </p>
      )}
      {b.learn.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "bpBlockLearn")}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {groups
              .filter((g) => b.learn.some((c) => c.group === g))
              .map((g) => (
                <li key={g}>
                  <span className="font-medium">{t(lang, g)}:</span> {b.learn.filter((c) => c.group === g).map((c) => c.name).join(", ")}
                </li>
              ))}
          </ul>
        </div>
      )}
      {b.fix.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">{t(lang, "bpBlockFix")}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {b.fix.map((c) => (
              <li key={c.chapterId} className="flex justify-between gap-3">
                <span>
                  {c.name} <span className="text-xs text-zinc-500">({t(lang, c.group)})</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">+{c.marks}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {b.phase === "revision" && <p className="text-sm text-zinc-700 dark:text-zinc-300">{b.final ? t(lang, "bpFinalHow") : tf(lang, "bpRevisionHow", { d: mockGap })}</p>}
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{tf(lang, "bpBlockLoad", { q: b.questions, m: b.mocks })}</p>
    </li>
  );
}

const PHASE_BULLETS: Record<Phase["key"], number> = { c11_school11: 3, c11_school12: 3, c12_learn: 3, boards: 3, sprint: 3, d_rebuild: 3, d_cover: 3, d_revise: 3, last: 3 };

/** The year at a glance for this student's stage (stagePhases): dates, hours, mock gap and what to do. */
function Phases({ lang, phases, hours }: { lang: Lang; phases: Phase[]; hours: number }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "bpYear")}</h2>
      <ol className="flex flex-col gap-3">
        {phases.map((p, i) => (
          <li key={p.key} className={card}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold">
                {i + 1}. {t(lang, `bpPh_${p.key}` as MsgKey)}
              </h3>
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                {day(lang, p.from)} – {day(lang, p.to)}
              </span>
            </div>
            <ul className="list-disc pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              {Array.from({ length: PHASE_BULLETS[p.key] }, (_, k) => (
                <li key={k}>{tf(lang, `bpPh_${p.key}_${k + 1}` as MsgKey, { h: hours })}</li>
              ))}
            </ul>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{p.mockEveryDays ? tf(lang, "bpPhMock", { d: p.mockEveryDays }) : t(lang, "bpPhNoMock")}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
