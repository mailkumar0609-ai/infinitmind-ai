import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { businessSummary } from "@/lib/admin/business";
import { Shell, Loading, linkCls } from "@/app/ui";

export default function BusinessPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Business />
    </Suspense>
  );
}

async function Business() {
  await requireAdmin("/admin/business");
  const s = await businessSummary();
  const tiles: [string, string | number][] = [
    ["Students", s.students],
    ["On free trial", s.onTrial],
    ["Plus (paid, running)", s.paidNow.plus],
    ["Pro (paid, running)", s.paidNow.pro],
    ["Used AI today", s.activeToday],
    ["Tests started, 7 days", s.attempts7d],
    ["Payments", s.paid],
    ["Refunds", s.refunded],
    ["Money received (₹)", s.revenueInr.toLocaleString("en-IN")],
    ["AI doubts, 7 days", s.ai7d.tutor],
    ["AI explanations, 7 days", s.ai7d.explain],
    ["AI study plans, 7 days", s.ai7d.agent],
  ];
  return (
    <Shell title="Business and health" lang="en" wide>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Counts only: no names, emails or answers. Money is the total of paid orders (refunds are counted separately, not subtracted).
      </p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <dt className="text-xs text-zinc-500">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Errors in the last 24 hours: {s.errors24h}</h2>
        {s.topErrorPaths.length === 0 ? (
          <p className="text-sm text-zinc-500">No errors logged.</p>
        ) : (
          <ul className="text-sm">
            {s.topErrorPaths.map((e) => (
              <li key={e.path} className="flex justify-between border-b border-zinc-100 py-1 dark:border-zinc-800">
                <code>{e.path}</code>
                <span className="tabular-nums">{e.n}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <Link href="/admin/quality" className={linkCls}>
        Question quality record
      </Link>
    </Shell>
  );
}
