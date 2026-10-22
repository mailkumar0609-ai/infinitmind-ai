import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { monthlyBudget, tokensThisMonth } from "@/lib/llmBudget";
import { activeModels } from "@/lib/models";

/** What the automatic approval and safety nets have done (admin page /admin/quality). Service role, admins only. */

export interface Withdrawn {
  kind: "question" | "card";
  id: string;
  text: string;
  reason: string;
  at: string;
}
export interface OpenReport {
  kind: "question" | "card";
  id: string;
  reports: number;
  reasons: string[];
  notes: string[];
}

export async function qualitySummary() {
  const db = getSupabaseAdminServer();
  const head = { count: "exact" as const, head: true };
  const [qAuto, qHeld, cAuto, cLive, qW, cW, reports, runs, used, models] = await Promise.all([
    db.from("questions").select("id", head).eq("auto_approved", true).eq("status", "approved"),
    db.from("questions").select("id", head).eq("source", "generated").eq("status", "draft").is("withdrawn_at", null),
    db.from("line_cards").select("id", head).eq("auto_approved", true).eq("status", "approved"),
    db.from("line_cards").select("id", head).eq("status", "approved"),
    db.from("questions").select("id, stem_en, withdrawn_reason, withdrawn_at").not("withdrawn_at", "is", null).order("withdrawn_at", { ascending: false }).limit(50),
    db.from("line_cards").select("id, prompt, answer, withdrawn_reason, withdrawn_at").not("withdrawn_at", "is", null).order("withdrawn_at", { ascending: false }).limit(50),
    db.from("content_reports").select("item_kind, item_id, reason, note").is("resolved_at", null).order("created_at", { ascending: false }).limit(500),
    db.from("agent_runs").select("job, ok, started_at, error").order("started_at", { ascending: false }).limit(20),
    tokensThisMonth(db),
    activeModels(db),
  ]);
  const { data: calib } = await db.rpc("memory_calibration", { p_days: 90 });
  const withdrawn: Withdrawn[] = [
    ...(qW.data ?? []).map((q) => ({ kind: "question" as const, id: q.id as string, text: q.stem_en as string, reason: q.withdrawn_reason as string, at: q.withdrawn_at as string })),
    ...(cW.data ?? []).map((c) => ({ kind: "card" as const, id: c.id as string, text: `${c.prompt} → ${c.answer}`, reason: c.withdrawn_reason as string, at: c.withdrawn_at as string })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const byItem = new Map<string, OpenReport>();
  for (const r of reports.data ?? []) {
    const k = `${r.item_kind}:${r.item_id}`;
    const o = byItem.get(k) ?? { kind: r.item_kind as OpenReport["kind"], id: r.item_id as string, reports: 0, reasons: [], notes: [] };
    o.reports++;
    o.reasons.push(r.reason as string);
    if (r.note) o.notes.push(r.note as string);
    byItem.set(k, o);
  }
  return {
    counts: { questionsAuto: qAuto.count ?? 0, questionsHeld: qHeld.count ?? 0, cardsAuto: cAuto.count ?? 0, cardsLive: cLive.count ?? 0 },
    withdrawn,
    reports: [...byItem.values()].sort((a, b) => b.reports - a.reports),
    runs: (runs.data ?? []) as { job: string; ok: boolean | null; started_at: string; error: string | null }[],
    usage: { used, budget: monthlyBudget() },
    calibration: (calib ?? []) as { band: string; answers: number; predicted: number; observed: number }[],
    models,
  };
}
