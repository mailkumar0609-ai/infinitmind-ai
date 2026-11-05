import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import { ruleMessage, type MockRule } from "@/lib/agents/mockAnalyst";
import type { WeeklyReview } from "@/lib/agents/weeklyReview";

const card = "flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900";

/** Weekly Review agent: this week's numbers and what changes next week. */
export function WeekCard({ lang, review }: { lang: Lang; review: WeeklyReview }) {
  const stat = (label: MsgKey, value: string) => (
    <div className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
      <dt className="text-xs text-zinc-600 dark:text-zinc-400">{t(lang, label)}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
  return (
    <section className={card}>
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "wrTitle")}</h2>
      <dl className="grid grid-cols-3 gap-2">
        {stat("wrMissions", String(review.missionsDone))}
        {stat("wrQuestions", String(review.questions))}
        {stat("wrAccuracy", review.accuracy === null ? "–" : `${review.accuracy}%`)}
      </dl>
      <ul className="flex flex-col gap-1 text-sm leading-relaxed text-zinc-700 dark:text-zinc-300">
        {review.lines.map((l, i) => (
          <li key={i}>{tf(lang, l.key as MsgKey, l.vars ?? {})}</li>
        ))}
      </ul>
    </section>
  );
}

/** Mock Analyst: exam-day rules from the student's own full mocks. Hidden when there is nothing clear to say. */
export function ExamRulesCard({ lang, rules }: { lang: Lang; rules: MockRule[] }) {
  if (rules.length === 0) return null;
  return (
    <section className={card}>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "rulesTitle")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "rulesHelp")}</p>
      </div>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm leading-relaxed">
        {rules.slice(0, 3).map((r, i) => {
          const m = ruleMessage(r);
          return <li key={i}>{tf(lang, m.key as MsgKey, m.vars)}</li>;
        })}
      </ol>
    </section>
  );
}
