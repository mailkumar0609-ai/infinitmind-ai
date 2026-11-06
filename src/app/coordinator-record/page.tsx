import Link from "next/link";
import { Shell, linkCls } from "@/app/ui";
import raw from "../../../data/processed/coordinator_record.json";

interface CoordinatorRecord {
  updatedAt: string;
  minPerArm: number;
  holdoutShare: number;
  trials: { act: number; holdout: number; always: number; off: number; waiting: number };
  rows: {
    event: string;
    measure: string;
    primary: boolean;
    n_act: number;
    n_holdout: number;
    mean_act: number | null;
    mean_holdout: number | null;
    effect: number | null;
    low90: number | null;
    high90: number | null;
    verdict: string;
    missing_act: number | null;
    missing_holdout: number | null;
  }[];
  observational: { event: string; measure: string; n: number; mean: number | null }[];
  stopped: string[];
}
const record = raw as CoordinatorRecord;

export const metadata = {
  title: "Does the AI coordinator help? | InfiniteMind AI",
  description: "A fair comparison, updated every week: students the coordinator helped against a random group left to the normal plan.",
};

const muted = "text-sm text-zinc-600 dark:text-zinc-400";
const EVENT: Record<string, string> = {
  mock_below_plan: "After a full mock well below the plan",
  checkpoint_missed: "After a missed checkpoint",
  student_message: "When a student asked for a change",
  missed_days: "After missed days",
  burnout_conflict: "After a burnout warning",
  mock_above_plan: "After a mock well above the plan",
};
const MEASURE: Record<string, { name: string; unit: string }> = {
  chapter_accuracy: { name: "Accuracy on the weak chapters (14 days after vs 28 days before)", unit: " points" },
  next_mock: { name: "Next full mock vs the mock that triggered it", unit: " marks" },
  missions_done: { name: "Daily missions done in the next 7 days", unit: "" },
};
const VERDICT: Record<string, { text: string; cls: string }> = {
  collecting: { text: "Collecting data", cls: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300" },
  helps: { text: "Helps", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  hurts: { text: "Hurts — stopped", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  no_clear_difference: { text: "No clear difference", cls: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300" },
};
const num = (x: number | null, unit = "") => (x === null ? "–" : `${x > 0 ? "+" : ""}${x}${unit}`);

/** Public, automatic: rebuilt every week by scripts/ml/coordinator_impact.py (protocol: docs/COORDINATOR_EVIDENCE.md). */
export default function CoordinatorRecordPage() {
  const t = record.trials;
  const events = [...new Set(record.rows.map((r) => r.event))];
  return (
    <Shell title="Does the AI coordinator help?" lang="en" wide>
      <p className={muted}>
        The coordinator steps in when a student&apos;s plan needs to change. To know whether that really helps, it is tested fairly: after a mock well below the plan or a
        missed checkpoint, {Math.round(record.holdoutShare * 100)}% of cases are picked at random and left to the normal plan with no extra change. The two groups are then
        compared on the same measures, fixed in writing before any data existed. Every result is shown here, including the ones that are not good news. Updated{" "}
        {record.updatedAt}.
      </p>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Coordinator stepped in", t.act],
          ["Left to the normal plan (comparison)", t.holdout],
          ["Always helped (student asked, missed days, burnout)", t.always],
          ["Waiting for their 14 days to finish", t.waiting],
        ].map(([label, n]) => (
          <div key={label as string} className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
            <dt className="text-xs text-zinc-600 dark:text-zinc-400">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>

      {events.map((ev) => (
        <section key={ev} className="flex flex-col gap-3">
          <h2 className="font-semibold">{EVENT[ev] ?? ev}</h2>
          <ul className="flex flex-col gap-2">
            {record.rows
              .filter((r) => r.event === ev)
              .map((r) => {
                const m = MEASURE[r.measure];
                const v = VERDICT[r.verdict] ?? VERDICT.collecting;
                return (
                  <li key={r.measure} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-3 text-sm dark:border-zinc-800">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="min-w-0 flex-1">
                        {m?.name ?? r.measure}
                        {r.primary && <span className="ml-1 text-xs font-semibold text-brand-700 dark:text-brand-300">(main measure)</span>}
                      </p>
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${v.cls}`}>{v.text}</span>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 tabular-nums">
                      <div>
                        <dt className="text-xs text-zinc-600 dark:text-zinc-400">Coordinator</dt>
                        <dd>
                          {num(r.mean_act, m?.unit)} <span className="text-xs text-zinc-500">({r.n_act})</span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-zinc-600 dark:text-zinc-400">Normal plan</dt>
                        <dd>
                          {num(r.mean_holdout, m?.unit)} <span className="text-xs text-zinc-500">({r.n_holdout})</span>
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-zinc-600 dark:text-zinc-400">Difference</dt>
                        <dd className="font-semibold">
                          {num(r.effect, m?.unit)}
                          {r.low90 !== null && <span className="block text-xs font-normal text-zinc-500">90%: {num(r.low90)} to {num(r.high90)}</span>}
                        </dd>
                      </div>
                    </dl>
                    {r.primary && (r.missing_act || r.missing_holdout) ? (
                      <p className="text-xs text-zinc-500">
                        Not enough answers to measure: {r.missing_act} coordinator, {r.missing_holdout} normal plan
                      </p>
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}

      {record.observational.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">Changes that are never held back</h2>
          <p className={muted}>
            When a student asks for a change, misses days or shows signs of burnout, the coordinator always helps, so there is no comparison group. These are plain averages
            after the change; they cannot show cause.
          </p>
          <ul className="text-sm">
            {record.observational.map((o) => (
              <li key={`${o.event}-${o.measure}`}>
                {EVENT[o.event] ?? o.event}: {MEASURE[o.measure]?.name ?? o.measure} {num(o.mean, MEASURE[o.measure]?.unit)} ({o.n})
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="flex flex-col gap-2 text-sm leading-relaxed">
        <h2 className="font-semibold">The rules</h2>
        <p>
          A verdict needs at least {record.minPerArm} cases in each group. &quot;Helps&quot; means the whole 90% range is above zero; &quot;hurts&quot; means it is below
          zero. The range treats all of one student&apos;s cases as one student&apos;s evidence. If the main measure ever says &quot;hurts&quot;, the coordinator stops
          that change for everyone automatically.
        </p>
        <p>
          The comparison group still gets the full normal plan: daily missions on weak chapters, revision and mocks. No student data is shown here, only counts and
          averages.
        </p>
        {record.stopped.length > 0 && <p className="font-semibold text-red-700 dark:text-red-400">Stopped because it hurt: {record.stopped.map((e) => EVENT[e] ?? e).join(", ")}.</p>}
        <p>What this cannot show yet: small effects, and the effect on the real NEET score, which needs results after the exam.</p>
      </section>
      <p className="text-sm">
        <Link href="/forecast-record" className={linkCls}>
          Forecast track record
        </Link>
      </p>
    </Shell>
  );
}
