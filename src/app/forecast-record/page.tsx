import Link from "next/link";
import { Shell, linkCls } from "@/app/ui";
import record from "../../../data/processed/forecast_record.json";

export const metadata = {
  title: "Forecast track record | InfiniteMind AI",
  description: "How well the topic forecast did on NEET papers it had never seen. Updated automatically every time a new paper is added.",
};

const muted = "text-sm text-zinc-600 dark:text-zinc-400";
const pct = (x: number | null) => (x === null ? "–" : `${x}%`);

/** Public, automatic: rebuilt by the weekly pipeline from the backtest (scripts/forecast/holdout_summary.py --json). */
export default function ForecastRecordPage() {
  const rows = record.rows.filter((r) => r.readPct === 25);
  return (
    <Shell title="Forecast track record" lang="en" wide>
      <p className={muted}>
        Each year was predicted using only papers from earlier years. {record.holdoutYear} was never used to build or tune the model. The forecast names
        high-probability topics; it never says which questions will come.
      </p>
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Read the top 25% of NCERT in our order: how much of the paper was inside it?</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[30rem] text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-zinc-200 dark:border-zinc-800">
                <th className="py-2 pr-3 font-semibold">Subject</th>
                <th className="py-2 pr-3 font-semibold">Our order, {record.holdoutYear}</th>
                <th className="py-2 pr-3 font-semibold">Random order, {record.holdoutYear}</th>
                <th className="py-2 pr-3 font-semibold">
                  Our order, {record.testYears[0]}–{String(record.testYears.at(-1)).slice(2)}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.subject} className="border-b border-zinc-100 dark:border-zinc-800/60">
                  <td className="py-2 pr-3">{r.subject}</td>
                  <td className="py-2 pr-3 font-semibold">{pct(r.oursHoldout)}</td>
                  <td className="py-2 pr-3">{pct(r.randomHoldout)}</td>
                  <td className="py-2 pr-3">{pct(r.oursTest)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="flex flex-col gap-2 text-sm leading-relaxed">
        <h2 className="font-semibold">What this does not show</h2>
        <p>One hold-out year is one exam: a different paper could go better or worse. Physics and Chemistry questions were harder to link to NCERT lines than Biology.</p>
        <p>When the next NEET paper and its official key are added, it is scored against the forecast made before it, and this page updates by itself.</p>
      </section>
      <p className="text-sm">
        <Link href="/demo" className={linkCls}>
          See the demo
        </Link> ·{" "}
        <Link href="/coordinator-record" className={linkCls}>
          Does the AI coordinator help?
        </Link>
      </p>
    </Shell>
  );
}
