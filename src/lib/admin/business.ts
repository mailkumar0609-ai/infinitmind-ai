import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

export interface BusinessSummary {
  students: number;
  onTrial: number;
  paidNow: { plus: number; pro: number };
  attempts7d: number;
  activeToday: number;
  ai7d: { tutor: number; explain: number; agent: number };
  paid: number;
  refunded: number;
  revenueInr: number;
  errors24h: number;
  topErrorPaths: { path: string; n: number }[];
}

/** Counts only: no names, emails or answers (CLAUDE.md rule 8). */
export async function businessSummary(): Promise<BusinessSummary> {
  const db = getSupabaseAdminServer();
  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const ago = (h: number) => iso(new Date(now.getTime() - h * 3_600_000));
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact", head: true } as const;
  const day7 = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10);

  const [students, onTrial, plus, pro, attempts7d, activeToday, usage, pays, errors24h, errRows] = await Promise.all([
    count(db.from("profiles").select("id", head)),
    count(db.from("profiles").select("id", head).gt("trial_ends_at", iso(now))),
    count(db.from("profiles").select("id", head).eq("plan", "plus").gt("plan_until", iso(now))),
    count(db.from("profiles").select("id", head).eq("plan", "pro").gt("plan_until", iso(now))),
    count(db.from("attempts").select("id", head).gt("started_at", ago(24 * 7))),
    count(db.from("ai_usage").select("student_id", head).eq("day", today)),
    db.from("ai_usage").select("tutor, explain, agent").gte("day", day7).limit(20000),
    db.from("payments").select("status, amount_paise").in("status", ["paid", "refunded"]).limit(20000),
    count(db.from("app_errors").select("id", head).gt("at", ago(24))),
    db.from("app_errors").select("path").gt("at", ago(24)).limit(2000),
  ]);

  const ai7d = { tutor: 0, explain: 0, agent: 0 };
  for (const r of usage.data ?? []) {
    ai7d.tutor += r.tutor;
    ai7d.explain += r.explain;
    ai7d.agent += r.agent;
  }
  let paid = 0, refunded = 0, paise = 0;
  for (const p of pays.data ?? []) {
    if (p.status === "paid") {
      paid++;
      paise += p.amount_paise;
    } else refunded++;
  }
  const byPath = new Map<string, number>();
  for (const r of errRows.data ?? []) byPath.set(r.path, (byPath.get(r.path) ?? 0) + 1);
  const topErrorPaths = [...byPath].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([path, n]) => ({ path, n }));

  return { students, onTrial, paidNow: { plus, pro }, attempts7d, activeToday, ai7d, paid, refunded, revenueInr: paise / 100, errors24h, topErrorPaths };
}

export interface BusinessDetail {
  signupsByDay: { day: string; n: number }[];
  stages: Record<string, number>;
  languages: Record<string, number>;
  attemptsByDay: { day: string; n: number }[];
  aiByDay: { day: string; tutor: number; explain: number; agent: number }[];
  payments: { at: string; plan: string; amountInr: number; status: string }[];
  recentErrors: { at: string; method: string; path: string; routeKind: string | null }[];
}

const dayOf = (iso: string) => iso.slice(0, 10);
function lastDays(n: number, now: Date): string[] {
  return Array.from({ length: n }, (_, i) => new Date(now.getTime() - (n - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}
function tally(rows: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) out[r] = (out[r] ?? 0) + 1;
  return out;
}

/** Breakdowns for each section of the business page. Still no names, emails, answers or student ids. */
export async function businessDetail(): Promise<BusinessDetail> {
  const db = getSupabaseAdminServer();
  const now = new Date();
  const days14 = lastDays(14, now);
  const days7 = days14.slice(-7);
  const since14 = new Date(now.getTime() - 14 * 86_400_000).toISOString();

  const [profiles, attempts, ai, pays, errs] = await Promise.all([
    db.from("profiles").select("created_at, study_stage, preferred_language").gt("created_at", since14).limit(20000),
    db.from("attempts").select("started_at").gt("started_at", since14).limit(20000),
    db.from("ai_usage").select("day, tutor, explain, agent").gte("day", days7[0]).limit(20000),
    db.from("payments").select("created_at, plan, amount_paise, status").order("created_at", { ascending: false }).limit(30),
    db.from("app_errors").select("at, method, path, route_kind").order("at", { ascending: false }).limit(20),
  ]);

  const countBy = (rows: { day: string }[], keys: string[]) => keys.map((day) => ({ day, n: rows.filter((r) => r.day === day).length }));
  const signupDays = (profiles.data ?? []).map((p) => dayOf(p.created_at));
  const signupsByDay = countBy(signupDays.map((day) => ({ day })), days14);

  const all = await db.from("profiles").select("study_stage, preferred_language").limit(20000);
  const stages = tally((all.data ?? []).map((p) => p.study_stage ?? "not set"));
  const languages = tally((all.data ?? []).map((p) => p.preferred_language ?? "not set"));

  const attemptsByDay = countBy((attempts.data ?? []).map((a) => ({ day: dayOf(a.started_at) })), days7);

  const aiByDay = days7.map((day) => {
    const rows = (ai.data ?? []).filter((r) => r.day === day);
    return {
      day,
      tutor: rows.reduce((s, r) => s + r.tutor, 0),
      explain: rows.reduce((s, r) => s + r.explain, 0),
      agent: rows.reduce((s, r) => s + r.agent, 0),
    };
  });

  return {
    signupsByDay,
    stages,
    languages,
    attemptsByDay,
    aiByDay,
    payments: (pays.data ?? []).map((p) => ({ at: p.created_at, plan: p.plan, amountInr: p.amount_paise / 100, status: p.status })),
    recentErrors: (errs.data ?? []).map((e) => ({ at: e.at, method: e.method, path: e.path, routeKind: e.route_kind })),
  };
}

export interface RevenueDetail {
  collectedInr: number;
  refundedInr: number;
  keptInr: number;
  paidOrders: number;
  refundedOrders: number;
  refundRatePct: number;
  avgOrderInr: number;
  byPlan: { plan: string; orders: number; inr: number }[];
  byMonth: { month: string; orders: number; inr: number }[];
  orders: { createdAt: string; paidAt: string | null; refundedAt: string | null; plan: string; inr: number; status: string }[];
}

/** Revenue detail for admin. No names, emails or student ids. Amounts are paise in the database, shown as rupees. */
export async function revenueDetail(): Promise<RevenueDetail> {
  const db = getSupabaseAdminServer();
  const { data, error } = await db
    .from("payments")
    .select("created_at, paid_at, refunded_at, plan, amount_paise, status")
    .in("status", ["paid", "refunded"])
    .order("created_at", { ascending: false })
    .limit(20000);
  if (error) throw new Error(`revenue query failed: ${error.message}`);
  const rows = data ?? [];

  const rupees = (paise: number) => paise / 100;
  const paid = rows.filter((r) => r.status === "paid");
  const refunded = rows.filter((r) => r.status === "refunded");
  const paidInr = rupees(paid.reduce((s, r) => s + r.amount_paise, 0));
  const refundedInr = rupees(refunded.reduce((s, r) => s + r.amount_paise, 0));

  const plans = new Map<string, { orders: number; inr: number }>();
  for (const r of paid) {
    const p = plans.get(r.plan) ?? { orders: 0, inr: 0 };
    p.orders++;
    p.inr += rupees(r.amount_paise);
    plans.set(r.plan, p);
  }

  const months = new Map<string, { orders: number; inr: number }>();
  for (const r of paid) {
    const m = (r.paid_at ?? r.created_at).slice(0, 7);
    const x = months.get(m) ?? { orders: 0, inr: 0 };
    x.orders++;
    x.inr += rupees(r.amount_paise);
    months.set(m, x);
  }

  return {
    collectedInr: paidInr + refundedInr,
    refundedInr,
    keptInr: paidInr,
    paidOrders: paid.length,
    refundedOrders: refunded.length,
    refundRatePct: rows.length ? Math.round((refunded.length / rows.length) * 1000) / 10 : 0,
    avgOrderInr: paid.length ? Math.round(paidInr / paid.length) : 0,
    byPlan: [...plans].map(([plan, v]) => ({ plan, ...v })),
    byMonth: [...months].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([month, v]) => ({ month, ...v })),
    orders: rows.slice(0, 100).map((r) => ({
      createdAt: r.created_at,
      paidAt: r.paid_at,
      refundedAt: r.refunded_at,
      plan: r.plan,
      inr: rupees(r.amount_paise),
      status: r.status,
    })),
  };
}
