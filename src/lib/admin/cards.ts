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
}

const TIER_ORDER: Tier[] = ["gold", "high", "core", "rest"];

export async function listDraftCards(limit = 50): Promise<{ cards: DraftCard[]; counts: Record<string, number> }> {
  const db = getSupabaseAdminServer();
  const counts: Record<string, number> = {};
  for (const s of ["draft", "approved", "rejected"]) {
    const { count } = await db.from("line_cards").select("id", { count: "exact", head: true }).eq("status", s);
    counts[s] = count ?? 0;
  }
  const cards: DraftCard[] = [];
  // Gold lines first, then high, … so the most important cards reach students soonest.
  for (const tier of TIER_ORDER) {
    if (cards.length >= limit) break;
    const { data } = await db
      .from("line_cards")
      .select("id, prompt, answer, ncert_lines!inner(text, tier, chapter_id)")
      .eq("status", "draft")
      .eq("ncert_lines.tier", tier)
      .order("line_id")
      .limit(limit - cards.length);
    for (const c of (data ?? []) as unknown as { id: string; prompt: string; answer: string; ncert_lines: { text: string; tier: Tier; chapter_id: string } }[]) {
      cards.push({ id: c.id, prompt: c.prompt, answer: c.answer, lineText: c.ncert_lines.text, tier: c.ncert_lines.tier, chapterId: c.ncert_lines.chapter_id });
    }
  }
  return { cards, counts };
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
