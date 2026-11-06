import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import Link from "next/link";
import type { GoalPlan, Roadmap } from "@/lib/agents/goalAgent";
import { TARGET_MAX, TARGET_MIN } from "@/lib/goal";
import { buttonCls, inputCls, secondaryButtonCls } from "@/app/ui";
import { startPredictionTest } from "@/app/(student)/tests/actions";
import { predictionSections } from "@/lib/goalTest";
import { setTargetScore } from "@/app/(student)/plan/actions";

const TONE: Record<string, string> = {
  ahead: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  on_track: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  behind: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300",
  stretch: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
};

/** Goal Agent card on Today: set a target score, then see the prediction, the weekly pace and the agent's reason. */
export function GoalCard({
  lang,
  goal,
  neededBy = {},
}: {
  lang: Lang;
  goal: GoalPlan & { roadmap?: (Roadmap & { names: Record<string, string> }) | null };
  /** Answers still needed per subject before the score prediction exists. */
  neededBy?: Partial<Record<"physics" | "chemistry" | "biology", number>>;
}) {
  const subjects = (["physics", "chemistry", "biology"] as const).map((s) => ({ s, n: neededBy[s] ?? 0 }));
  const total = subjects.reduce((a, x) => a + x.n, 0);
  const form = (
    <form action={setTargetScore} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t(lang, "goalLabel")}
        <input
          name="target"
          type="number"
          inputMode="numeric"
          min={TARGET_MIN}
          max={TARGET_MAX}
          step={1}
          required
          defaultValue={goal.target ?? undefined}
          placeholder="600"
          className={`${inputCls} w-36`}
        />
      </label>
      <button type="submit" className={secondaryButtonCls}>
        {t(lang, goal.target ? "goalChange" : "goalSave")}
      </button>
    </form>
  );

  if (goal.status === "no_goal") {
    return (
      <section className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "goalTitle")}</h2>
        <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "goalHelp")}</p>
        {form}
        <Link href="/plan/goal" className="text-sm font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">
          {t(lang, "goalPlanNoTarget")}
        </Link>
      </section>
    );
  }

  const lead = goal.reasons.find((r) => r.key.startsWith("gsA") || r.key.startsWith("gsO") || r.key.startsWith("gsB") || r.key.startsWith("gsS"));
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">
          {t(lang, "goalTitle")}: {goal.target}
        </h2>
        {goal.status !== "no_data" && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${TONE[goal.status]}`}>{t(lang, `goal_${goal.status}` as MsgKey)}</span>}
      </div>
      {goal.status === "no_data" ? (
        <>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">{tf(lang, "goalNeedAnswers", { t: goal.target ?? 0 })}</p>
          <ul className="grid grid-cols-3 gap-2">
            {subjects.map(({ s, n }) => (
              <li key={s} className="rounded-xl bg-zinc-50 p-3 text-center dark:bg-zinc-800/60">
                <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, s)}</p>
                <p className={`text-lg font-semibold tabular-nums ${n === 0 ? "text-emerald-700 dark:text-emerald-400" : ""}`}>{n === 0 ? "✓" : tf(lang, "goalMore", { n })}</p>
              </li>
            ))}
          </ul>
          {total > 0 && (
            <form action={startPredictionTest}>
              <button type="submit" className={`${buttonCls} self-start`}>
                {tf(lang, "goalAnswerN", { n: predictionSections(neededBy).reduce((a, x) => a + x.questions, 0) })}
              </button>
            </form>
          )}
        </>
      ) : (
        <>
          <dl className="grid grid-cols-3 gap-2">
            {[
              { k: t(lang, "goalProjected"), v: String(goal.projected ?? "–") },
              { k: t(lang, "goalTarget"), v: String(goal.target ?? "–") },
              { k: t(lang, "goalNeeded"), v: `+${goal.perWeek ?? 0}` },
            ].map((x) => (
              <div key={x.k} className="flex flex-col justify-between gap-1 rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                <dt className="text-xs leading-snug text-zinc-600 dark:text-zinc-400">{x.k}</dt>
                <dd className="text-xl font-semibold tabular-nums sm:text-2xl">{x.v}</dd>
              </div>
            ))}
          </dl>
          {goal.projected !== null && goal.target ? (
            <div aria-hidden className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, Math.round((goal.projected / goal.target) * 100))}%` }} />
            </div>
          ) : null}
          {lead && !goal.roadmap && <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">{tf(lang, lead.key as MsgKey, lead.vars ?? {})}</p>}
          {goal.roadmap && <PlanSteps lang={lang} goal={goal} rm={goal.roadmap} />}
        </>
      )}
      {goal.status === "no_data" && (
        <Link href="/plan/goal" className="text-sm font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">
          {t(lang, "goalPlanOpen")}
        </Link>
      )}
      <details>
        <summary className="w-fit cursor-pointer list-none text-sm font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300 [&::-webkit-details-marker]:hidden">{t(lang, "goalChange")}</summary>
        <div className="pt-3">{form}</div>
      </details>
    </section>
  );
}

const CP: Record<string, string> = {
  met: "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200",
  missed: "bg-red-50 text-red-900 dark:bg-red-950/60 dark:text-red-200",
  next: "bg-white ring-2 ring-brand-500 dark:bg-zinc-900",
  future: "bg-zinc-50 dark:bg-zinc-800/60",
  exam: "bg-brand-900 text-white dark:bg-brand-700",
};

const day = (lang: Lang, iso: string) => new Date(`${iso}T00:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

/** The plan behind the goal: dated checkpoints in view; where the marks are and the daily routine folded away. */
function PlanSteps({ lang, goal, rm }: { lang: Lang; goal: GoalPlan; rm: Roadmap & { names: Record<string, string> } }) {
  return (
    <div className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
      <h3 className="text-sm font-semibold text-brand-950 dark:text-white">{t(lang, "planCheckpoints")}</h3>
      <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm leading-relaxed text-brand-950 dark:bg-brand-950/50 dark:text-brand-100">
        {rm.change
          ? tf(lang, "planUpdate", { p: goal.projected ?? 0, d: `${rm.change.delta >= 0 ? "+" : ""}${rm.change.delta}`, day: day(lang, rm.change.date) })
          : tf(lang, "planUpdateFirst", { day: day(lang, rm.start.date), s: rm.start.score })}{" "}
        {rm.vsLine > 2 ? tf(lang, "planAhead", { n: rm.vsLine }) : rm.vsLine < -2 ? tf(lang, "planBehind", { n: -rm.vsLine, w: goal.perWeek ?? 0 }) : t(lang, "planOnLine")}
      </p>
      <ol className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {rm.checkpoints.map((c) => (
          <li key={c.date} className={`flex flex-col items-center justify-center rounded-xl p-2 text-center ${CP[c.state]}`}>
            <p className="text-xs opacity-80">{c.state === "exam" ? t(lang, "planExam") : day(lang, c.date)}</p>
            <p className="text-lg font-semibold tabular-nums">{c.score}</p>
            {c.state === "met" && <p className="text-[11px] font-semibold">✓ {t(lang, "planMet")}</p>}
            {c.state === "missed" && <p className="text-[11px] font-semibold">{tf(lang, "planMissed", { n: c.had ?? "–" })}</p>}
            {c.state === "next" && <p className="text-[11px] font-semibold">{t(lang, "planNext")}</p>}
          </li>
        ))}
      </ol>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "planCheckpointsHelp")}</p>

      <details className="group rounded-xl border border-zinc-200 dark:border-zinc-800">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 text-sm font-medium text-brand-700 dark:text-brand-300 [&::-webkit-details-marker]:hidden">
          {t(lang, "planMore")}
          <span aria-hidden className="transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="flex flex-col gap-4 px-3 pb-3">
          {rm.topChapters.length > 0 && (
            <div className="flex flex-col gap-2">
              <h4 className="text-sm font-semibold">{t(lang, "planWhere")}</h4>
              <p className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, "planWhereHelp")}</p>
              <ul className="flex flex-wrap gap-2">
                {rm.bySubject.map((x) => (
                  <li key={x.subject} className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-900 dark:bg-brand-950/60 dark:text-brand-200">
                    {t(lang, x.subject)} {tf(lang, "planMarks", { n: x.marks })}
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">{t(lang, "planChapters")}</p>
              <ol className="flex flex-col divide-y divide-zinc-100 rounded-xl bg-zinc-50 dark:divide-zinc-800 dark:bg-zinc-800/60">
                {rm.topChapters.map((c) => (
                  <li key={c.chapterId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span className="min-w-0">{rm.names[c.chapterId] ?? c.chapterId}</span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{tf(lang, "planMarks", { n: c.marks })}</span>
                      <Link href={`/ncert/read/${c.chapterId}`} className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">
                        {t(lang, "goalPlanRead")}
                      </Link>
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <h4 className="text-sm font-semibold">{t(lang, "planDaily")}</h4>
            <ul className="list-disc pl-5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
              <li>{tf(lang, "planDailyMission", { n: goal.missionSize })}</li>
              <li>{tf(lang, "planDailyMock", { d: goal.mockEveryDays })}</li>
              {rm.reviseFrom && <li>{tf(lang, "planDailyRevise", { d: day(lang, rm.reviseFrom) })}</li>}
            </ul>
          </div>
        </div>
      </details>

      <Link href="/plan/goal" className={`${buttonCls} w-full justify-center text-center sm:w-auto sm:self-start`}>
        {t(lang, "goalPlanOpen")}
      </Link>
    </div>
  );
}
