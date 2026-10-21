import { Suspense } from "react";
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
  const { counts, withdrawn, reports } = await qualitySummary();
  return (
    <Shell title="Automatic quality control" lang="en" wide>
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
