import { Suspense } from "react";
import { modelsFor } from "@/lib/models";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { qualitySummary } from "@/lib/admin/quality";
import { Shell, Loading, linkCls } from "@/app/ui";

export default function QualityPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Quality />
    </Suspense>
  );
}

async function Quality() {
  await requireAdmin("/admin/quality");
  const { counts, withdrawn, reports, runs, usage, models, calibration } = await qualitySummary();
  return (
    <Shell title="Automatic quality control" lang="en" wide>
      <Link href="/admin/business" className={linkCls}>
        Business and health
      </Link>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Generated questions and line cards go live by themselves when every automatic check passes, and are taken back by
        themselves when two students report them or their answer statistics look wrong. Nothing here needs you; it is a
        record you can look at. Past-paper questions are never changed automatically.
      </p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[
          ["Questions live (automatic)", counts.questionsAuto],
          ["Questions held back", counts.questionsHeld],
          ["Cards live", counts.cardsLive],
          ["of which automatic", counts.cardsAuto],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <dt className="text-xs text-zinc-500">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Scheduled jobs (latest 20)</h2>
        {runs.length === 0 ? (
          <p className="text-sm">No runs yet. They start once the app is deployed (daily 06:00 IST) and the GitHub data pipeline has secrets.</p>
        ) : (
          <ul className="flex flex-col text-sm">
            {runs.map((r, i) => (
              <li key={i} className="flex gap-2">
                <span className={r.ok ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}>{r.ok ? "✓" : "✗"}</span>
                <span className="tabular-nums text-zinc-500">{r.started_at.slice(0, 16).replace("T", " ")}</span>
                <span className="font-medium">{r.job}</span>
                {r.error && <span className="text-zinc-600 dark:text-zinc-400">{r.error.slice(0, 160)}</span>}
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          AI usage this month: {usage.used.toLocaleString("en-IN")} of {usage.budget.toLocaleString("en-IN")} tokens ({Math.round((100 * usage.used) / usage.budget)}%).
          Models in use (NEET {models.line.targetYear}):{" "}
          {(["concept", "section", "line"] as const)
            .flatMap((k) => modelsFor(models, k).map((m) => `${m.group} ${k}: ${m.model}`))
            .join(" · ")}
          .
        </p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Memory model check (last 90 days)</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          For answers on lines a student had seen before: the recall the model predicted, against how often the answer was
          actually right. Close numbers mean revision is timed well; a big gap means the model needs tuning.
        </p>
        {calibration.length === 0 ? (
          <p className="text-sm">No repeat answers yet.</p>
        ) : (
          <div className="overflow-x-auto">
          <table className="text-sm tabular-nums">
            <thead>
              <tr className="text-left text-xs text-zinc-500">
                <th className="pr-4 font-normal">Predicted band</th>
                <th className="pr-4 font-normal">Answers</th>
                <th className="pr-4 font-normal">Predicted</th>
                <th className="font-normal">Actually right</th>
              </tr>
            </thead>
            <tbody>
              {calibration.map((c) => (
                <tr key={c.band}>
                  <td className="pr-4">{c.band}</td>
                  <td className="pr-4">{c.answers}</td>
                  <td className="pr-4">{Math.round(c.predicted * 100)}%</td>
                  <td>{Math.round(c.observed * 100)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Taken back ({withdrawn.length})</h2>
        {withdrawn.length === 0 ? (
          <p className="text-sm">Nothing yet.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {withdrawn.map((w) => (
              <li key={`${w.kind}:${w.id}`} className="py-2">
                <p>{w.text}</p>
                <p className="text-xs text-zinc-500">
                  {w.kind} · {w.reason} · {w.at.slice(0, 10)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Open student reports ({reports.length})</h2>
        {reports.length === 0 ? (
          <p className="text-sm">No reports.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            {reports.map((r) => (
              <li key={`${r.kind}:${r.id}`} className="py-2">
                <p>
                  {r.kind} <code className="text-xs">{r.id}</code> · {r.reports} report(s): {[...new Set(r.reasons)].join(", ")}
                </p>
                {r.notes.length > 0 && <p className="text-xs text-zinc-500">“{r.notes.slice(0, 3).join("” · “")}”</p>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="flex gap-4">
        <Link href="/admin/cards" className={linkCls}>
          Cards
        </Link>
        <Link href="/admin/review" className={linkCls}>
          Generated questions
        </Link>
      </p>
    </Shell>
  );
}
