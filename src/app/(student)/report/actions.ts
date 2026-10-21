"use server";

import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { REPORT_REASONS, reportProblem, type ItemKind, type ReportReason } from "@/lib/agent/content";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const QID = /^[A-Za-z0-9_\-]{1,80}$/;
const MAX_PER_DAY = 30;

export type ReportResult = "sent" | "withdrawn" | "limit" | "error";

/** A signed-in student reports a problem with a question or a card (see src/lib/agent/content.ts). */
export async function reportProblemAction(kind: ItemKind, itemId: string, reason: ReportReason, note: string): Promise<ReportResult> {
  if ((kind !== "question" && kind !== "card") || !REPORT_REASONS.includes(reason) || typeof note !== "string") return "error";
  if (kind === "card" ? !UUID.test(itemId) : !QID.test(itemId)) return "error";
  const user = await getSessionUser();
  const profile = await getProfile();
  if (!user || !profile?.onboarded) return "error";
  const db = getSupabaseAdminServer();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await db.from("content_reports").select("id", { count: "exact", head: true }).eq("student_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= MAX_PER_DAY) return "limit";
  try {
    const r = await reportProblem(user.id, kind, itemId, reason, note);
    return r.withdrawn ? "withdrawn" : "sent";
  } catch {
    return "error";
  }
}
