import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import type { Tier } from "@/lib/lines";

/** Admin review of NCERT line cards (service role; called only after requireAdmin / currentAdmin). */

export interface DraftCard {
  id: string;
  prompt: string;
  answer: string;
  lineText: string;
  tier: Tier;
  chapterId: string;
  /** Pre-check (advice only): true passed, false flagged, null not checked. */
  checkOk: boolean | null;
  checkNote: string | null;
}

type Row = {
  id: string;
  prompt: string;
  answer: string;
  check_ok: boolean | null;
  check_note: string | null;
  ncert_lines: { text: string; tier: Tier; chapter_id: string };
};
const toCard = (c: Row): DraftCard => ({
  id: c.id,
  prompt: c.prompt,
  answer: c.answer,
  lineText: c.ncert_lines.text,
  tier: c.ncert_lines.tier,
  chapterId: c.ncert_lines.chapter_id,
  checkOk: c.check_ok,
  checkNote: c.check_note,
});
const SELECT = "id, prompt, answer, check_ok, check_note, ncert_lines!inner(text, tier, chapter_id)";

const TIER_ORDER: Tier[] = ["gold", "high", "core", "rest"];

export async function listDraftCards(limit = 50): Promise<{ cards: DraftCard[]; counts: Record<string, number> }> {
  const db = getSupabaseAdminServer();
  const counts: Record<string, number> = {};
  for (const s of ["draft", "approved", "rejected"]) {
    const { count } = await db.from("line_cards").select("id", { count: "exact", head: true }).eq("status", s);
    counts[s] = count ?? 0;
  }
  const { count: checked } = await db.from("line_cards").select("id", { count: "exact", head: true }).eq("status", "draft").eq("check_ok", true);
  counts.draftChecked = checked ?? 0;
  const cards: DraftCard[] = [];
  // Gold lines first, then high, … so the most important cards reach students soonest.
  for (const tier of TIER_ORDER) {
    if (cards.length >= limit) break;
    const { data } = await db
      .from("line_cards")
      .select(SELECT)
      .eq("status", "draft")
      .eq("ncert_lines.tier", tier)
      .order("line_id")
      .limit(limit - cards.length);
    cards.push(...((data ?? []) as unknown as Row[]).map(toCard));
  }
  return { cards, counts };
}

/** A few checked drafts to look at before approving them all (different ones on each visit). */
export async function sampleCheckedDrafts(n = 10): Promise<DraftCard[]> {
  const db = getSupabaseAdminServer();
  const { count } = await db.from("line_cards").select("id", { count: "exact", head: true }).eq("status", "draft").eq("check_ok", true);
  if (!count) return [];
  const from = Math.floor(Math.random() * Math.max(1, count - n));
  const { data } = await db.from("line_cards").select(SELECT).eq("status", "draft").eq("check_ok", true).order("id").range(from, from + n - 1);
  return ((data ?? []) as unknown as Row[]).map(toCard);
}

/** Approved cards that the pre-check flagged, for the admin to reconsider. */
export async function flaggedApprovedCards(): Promise<DraftCard[]> {
  const db = getSupabaseAdminServer();
  const { data } = await db.from("line_cards").select(SELECT).eq("status", "approved").eq("check_ok", false).order("line_id").limit(200);
  return ((data ?? []) as unknown as Row[]).map(toCard);
}

/** The admin approves every draft that passed the pre-check, in one go. Returns how many were approved. */
export async function approveCheckedDrafts(adminId: string): Promise<number> {
  const db = getSupabaseAdminServer();
  const { count, error } = await db
    .from("line_cards")
    .update({ status: "approved", reviewed_by: adminId, reviewed_at: new Date().toISOString() }, { count: "exact" })
    .eq("status", "draft")
    .eq("check_ok", true);
  if (error) throw new Error("card update failed");
  return count ?? 0;
}

/** The admin rejects approved cards the pre-check flagged (only the ids shown on the page). */
export async function rejectFlaggedApproved(adminId: string, ids: string[]): Promise<number> {
  if (ids.length === 0) return 0;
  const db = getSupabaseAdminServer();
  const { count, error } = await db
    .from("line_cards")
    .update({ status: "rejected", reviewed_by: adminId, reviewed_at: new Date().toISOString() }, { count: "exact" })
    .in("id", ids)
    .eq("status", "approved")
    .eq("check_ok", false);
  if (error) throw new Error("card update failed");
  return count ?? 0;
}

export async function reviewCards(adminId: string, approve: string[], reject: string[]): Promise<void> {
  const db = getSupabaseAdminServer();
  const now = new Date().toISOString();
  if (approve.length) {
    await db.from("line_cards").update({ status: "approved", reviewed_by: adminId, reviewed_at: now }).in("id", approve).eq("status", "draft");
  }
  if (reject.length) {
    await db.from("line_cards").update({ status: "rejected", reviewed_by: adminId, reviewed_at: now }).in("id", reject).eq("status", "draft");
  }
}
