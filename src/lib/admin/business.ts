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
