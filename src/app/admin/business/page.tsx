import { Suspense } from "react";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth/admin";
import { logAdminVisit } from "@/lib/admin/accessLog";
import { businessDetail, businessSummary, revenueDetail } from "@/lib/admin/business";
import { spendNow } from "@/lib/llmBudget";
import { Shell, Loading, linkCls } from "@/app/ui";

export default function BusinessPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Business />
    </Suspense>
  );
}

const card = "flex flex-col gap-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800";
const th = "border-b border-zinc-200 py-1.5 pr-4 text-left text-xs font-semibold text-zinc-600 dark:border-zinc-700 dark:text-zinc-400";
const td = "border-b border-zinc-100 py-1.5 pr-4 text-sm tabular-nums dark:border-zinc-800";

function Table({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  if (rows.length === 0) return <p className="text-sm text-zinc-500">No rows yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] border-collapse">
        <thead>
          <tr>{head.map((h) => <th key={h} className={th}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className={td}>{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "2-digit", month: "short" });

async function Business() {
  const admin = await requireAdmin("/admin/business");
  await logAdminVisit(admin.email ?? "unknown", "/admin/business");
  const [s, d, rev, spend] = await Promise.all([businessSummary(), businessDetail(), revenueDetail(), spendNow().catch(() => null)]);
  const inr = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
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
        Counts and breakdowns only: no names, emails, student ids or answers. Money is the total of paid orders (refunds are counted separately, not subtracted).
      </p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <dt className="text-xs text-zinc-500">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {spend && (
        <section className={card}>
          <h2 className="font-semibold">
            AI spend this month:{" "}
            {spend.state === "stopped" ? "STOPPED" : spend.state === "warn" ? "close to the limit" : "within budget"}
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Calls to the AI model stop by themselves when the token budget (or the dollar budget, if set) is reached. Dollars are an estimate from the
            prices set in Vercel (LLM_PRICE_IN_USD_PER_M, LLM_PRICE_OUT_USD_PER_M, LLM_MONTHLY_BUDGET_USD); check the real bill in your AWS or Anthropic console.
          </p>
          <div
            role="progressbar"
            aria-label="Share of the monthly AI budget used"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.min(100, Math.round(spend.pct))}
            className="h-3 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800"
          >
            <div
              className={`h-full ${spend.state === "stopped" ? "bg-red-600" : spend.state === "warn" ? "bg-amber-500" : "bg-emerald-600"}`}
              style={{ width: `${Math.min(100, spend.pct)}%` }}
            />
          </div>
          <p className="text-sm tabular-nums">
            {Math.round(spend.pct)}% used. Tokens: {spend.tokensUsed.toLocaleString("en-IN")} of {spend.tokenBudget.toLocaleString("en-IN")}
            {spend.usdEstimate !== null && (
              <>
                . Estimated cost: ${spend.usdEstimate.toFixed(2)}
                {spend.usdBudget ? ` of $${spend.usdBudget.toFixed(2)}` : " (no dollar limit set)"}
              </>
            )}
            . Calls: {spend.usage.calls.toLocaleString("en-IN")}.
          </p>
          {spend.reason && <p className="text-sm font-medium text-red-700 dark:text-red-400">Stopped: {spend.reason}. Raise the budget in Vercel to continue.</p>}
          <Table
            head={["Purpose", "Calls", "Input tokens", "Output tokens"]}
            rows={spend.usage.byPurpose.map((x) => [x.purpose, x.calls, x.inputTokens.toLocaleString("en-IN"), x.outputTokens.toLocaleString("en-IN")])}
          />
        </section>
      )}

      <section className={card}>
        <h2 className="font-semibold">Students</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Sign-ups per day, last 14 days.</p>
        <Table head={["Day", "Sign-ups"]} rows={d.signupsByDay.map((x) => [day(x.day), x.n])} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-1 text-sm font-semibold">By class or stage</h3>
            <Table head={["Stage", "Students"]} rows={Object.entries(d.stages)} />
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">By language</h3>
            <Table head={["Language", "Students"]} rows={Object.entries(d.languages)} />
          </div>
        </div>
      </section>

      <section className={card}>
        <h2 className="font-semibold">Revenue</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Collected is every order that was paid. Refunded orders are kept in the list below, so the net kept amount is collected minus refunds.
        </p>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ["Collected (₹)", inr(rev.collectedInr)],
            ["Refunded (₹)", inr(rev.refundedInr)],
            ["Net kept (₹)", inr(rev.keptInr)],
            ["Average order (₹)", inr(rev.avgOrderInr)],
            ["Paid orders", rev.paidOrders],
            ["Refunded orders", rev.refundedOrders],
            ["Refund rate", `${rev.refundRatePct}%`],
            ["Latest 100 shown", rev.orders.length],
          ].map(([label, value]) => (
            <div key={String(label)} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
              <dt className="text-xs text-zinc-500">{label}</dt>
              <dd className="text-xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-1 text-sm font-semibold">By plan (paid orders)</h3>
            <Table head={["Plan", "Orders", "Amount (₹)"]} rows={rev.byPlan.map((p) => [p.plan, p.orders, inr(p.inr)])} />
          </div>
          <div>
            <h3 className="mb-1 text-sm font-semibold">By month (paid orders)</h3>
            <Table head={["Month", "Orders", "Amount (₹)"]} rows={rev.byMonth.map((m) => [m.month, m.orders, inr(m.inr)])} />
          </div>
        </div>
        <h3 className="text-sm font-semibold">Orders</h3>
        <Table
          head={["Created", "Paid", "Refunded", "Plan", "Amount (₹)", "Status"]}
          rows={rev.orders.map((o) => [
            when(o.createdAt),
            o.paidAt ? when(o.paidAt) : "-",
            o.refundedAt ? when(o.refundedAt) : "-",
            o.plan,
            inr(o.inr),
            o.status,
          ])}
        />
      </section>

      <section className={card}>
        <h2 className="font-semibold">Usage, last 7 days</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Tests started and AI calls per day.</p>
        <Table
          head={["Day", "Tests started", "AI doubts", "AI explanations", "AI study plans"]}
          rows={d.aiByDay.map((x) => [
            day(x.day),
            d.attemptsByDay.find((a) => a.day === x.day)?.n ?? 0,
            x.tutor,
            x.explain,
            x.agent,
          ])}
        />
      </section>

      <section className={card}>
        <h2 className="font-semibold">Errors in the last 24 hours: {s.errors24h}</h2>
        {s.topErrorPaths.length === 0 ? (
          <p className="text-sm text-zinc-500">No errors logged.</p>
        ) : (
          <Table head={["Path", "Count"]} rows={s.topErrorPaths.map((e) => [e.path, e.n])} />
        )}
        <h3 className="text-sm font-semibold">Latest 20 errors</h3>
        <Table
          head={["Time", "Method", "Path", "Route"]}
          rows={d.recentErrors.map((e) => [when(e.at), e.method, e.path, e.routeKind ?? "-"])}
        />
      </section>

      <Link href="/admin/log" className={linkCls}>
        Admin visit log
      </Link>
      <Link href="/admin/active" className={linkCls}>
        Active adult students (names and emails)
      </Link>
      <Link href="/admin/quality" className={linkCls}>
        Question quality record
      </Link>
    </Shell>
  );
}
