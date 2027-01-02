import { Suspense } from "react";
import { modelsFor } from "@/lib/models";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { qualitySummary } from "@/lib/admin/quality";
import { latestWatchdog } from "@/lib/agent/watchdogServer";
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
  const health = await latestWatchdog().catch(() => null);
  return (
    <Shell title="Automatic quality control" lang="en" wide>
      <Health health={health} />
      <Link href="/admin/teachers" className={linkCls}>
        Teachers who check our content
      </Link>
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

const TONE = {
  ok: "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-100",
  warning: "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100",
  critical: "border-red-300 bg-red-50 text-red-950 dark:border-red-800 dark:bg-red-950/40 dark:text-red-100",
} as const;

/** The Watchdog's latest check (08:05, 14:05, 20:05 IST): what broke, why it matters, how to fix it. */
function Health({ health }: { health: Awaited<ReturnType<typeof latestWatchdog>> }) {
  if (!health) return <p className="rounded-2xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">System health: the watchdog has not run yet (08:05, 14:05 and 20:05 IST).</p>;
  const { level, issues, repaired } = health.result;
  const when = new Date(health.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
  return (
    <section className={`flex flex-col gap-3 rounded-2xl border p-4 ${TONE[level]}`}>
      <h2 className="text-lg font-semibold">
        {level === "ok" ? "System health: all good" : level === "critical" ? `System health: ${issues.length} problem(s), needs you` : `System health: ${issues.length} thing(s) to look at`}
      </h2>
      <p className="text-xs opacity-80">Checked {when} by the watchdog. Next checks at 08:05, 14:05 and 20:05 IST.</p>
      {repaired?.length > 0 && <p className="text-sm">Already repaired: {repaired.join(" ")}</p>}
      {issues.length > 0 && (
        <ul className="flex flex-col gap-2">
          {issues.map((i) => (
            <li key={i.id} className="rounded-xl bg-white/70 p-3 text-sm dark:bg-zinc-900/60">
              <p className="font-semibold">
                {i.level === "critical" ? "Needs you: " : ""}
                {i.title}
              </p>
              <p className="mt-1 leading-relaxed">{i.detail}</p>
              <p className="mt-1 leading-relaxed">
                <span className="font-medium">Fix:</span> {i.fix}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
