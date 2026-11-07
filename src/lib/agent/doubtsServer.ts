import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { canTrack } from "@/lib/consent";
import { searchPassages } from "@/lib/rag/retrieve";
import { FOLLOWUP, followupOutcome, followupPicks, isExpired, type DoubtRow } from "@/lib/agents/doubtFollowup";
import type { PhotoOutcome } from "@/lib/agents/photoDoubt";

/**
 * Doubt follow-up agent, server side (rules: src/lib/agents/doubtFollowup.ts; table doubt_followups, migration 0052).
 * Recording never blocks or breaks the doubt answer: it runs after the reply is sent and swallows its own errors.
 * Only students the app may track (adults, or minors with a parent's consent) get follow-ups.
 */

/** Approved questions linked to these NCERT passages, best first. */
export async function relatedIds(db: SupabaseClient, chunkIds: string[], limit = FOLLOWUP.maxCandidates): Promise<string[]> {
  if (!chunkIds.length) return [];
  const { data: links } = await db.from("question_chunks").select("question_id, score").in("chunk_id", chunkIds).order("score", { ascending: false }).limit(60);
  const ids = [...new Set((links ?? []).map((l) => l.question_id as string))];
  if (!ids.length) return [];
  const { data: ok } = await db.from("questions").select("id").in("id", ids).eq("status", "approved");
  const live = new Set((ok ?? []).map((q) => q.id as string));
  return ids.filter((id) => live.has(id)).slice(0, limit);
}

async function mayTrack(db: SupabaseClient, studentId: string): Promise<boolean> {
  const { data } = await db.from("profiles").select("onboarded_at, is_minor, parental_consent_at").eq("id", studentId).maybeSingle();
  return !!data && canTrack({ onboarded: data.onboarded_at !== null, isMinor: data.is_minor, parentalConsentAt: data.parental_consent_at });
}

/** Saves a doubt for follow-up: the passages its answer used → related approved questions (minus `exclude`). */
export async function noteDoubt(studentId: string, source: "tutor" | "socratic" | "photo", chunkIds: string[], opts: { chapterId?: string | null; exclude?: string[] } = {}, db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  try {
    if (!chunkIds.length || !(await mayTrack(db, studentId))) return;
    const candidates = (await relatedIds(db, chunkIds)).filter((id) => !(opts.exclude ?? []).includes(id));
    if (!candidates.length) return;
    let chapterId = opts.chapterId ?? null;
    if (!chapterId) {
      const { data } = await db.from("ncert_chunks").select("chapter_id").eq("id", chunkIds[0]).maybeSingle();
      chapterId = (data?.chapter_id as string | undefined) ?? null;
    }
    await db.from("doubt_followups").insert({ student_id: studentId, source, chapter_id: chapterId, candidates });
  } catch (e) {
    console.error("[doubt follow-up] not saved:", (e as Error).message);
  }
}

/** A photo doubt's answer → the passages to follow up on (the photographed bank question itself is excluded). */
export async function notePhotoDoubt(studentId: string, outcome: PhotoOutcome, db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  try {
    if (outcome.kind === "theory") {
      const cited = outcome.result.outcome.kind === "answer" ? outcome.result.outcome.cited : [];
      const src = cited.length ? outcome.result.sources.filter((s) => cited.includes(s.n)) : outcome.result.sources.slice(0, 3);
      return noteDoubt(studentId, "photo", src.filter((s) => !s.credit).map((s) => s.chunkId), {}, db);
    }
    if (outcome.kind === "judged") {
      const cited = new Set(outcome.judged.items.flatMap((i) => i.cite));
      return noteDoubt(studentId, "photo", outcome.sources.filter((s) => cited.has(s.n) && !s.credit).map((s) => s.chunkId), {}, db);
    }
    if (outcome.kind === "bank") {
      const { data } = await db.from("question_chunks").select("chunk_id").eq("question_id", outcome.match.id).order("score", { ascending: false }).limit(3);
      return noteDoubt(studentId, "photo", (data ?? []).map((r) => r.chunk_id as string), { exclude: [outcome.match.id] }, db);
    }
    if (outcome.kind === "numerical") {
      const hits = await searchPassages(db, outcome.question, { limit: 3 });
      return noteDoubt(studentId, "photo", hits.map((h) => h.id), { chapterId: hits[0]?.chapterId ?? null }, db);
    }
  } catch (e) {
    console.error("[doubt follow-up] photo not saved:", (e as Error).message);
  }
}

const indiaDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3600_000).toISOString().slice(0, 10);

/** For today's mission: the follow-up questions to add (expired doubts are closed on the way). */
export async function followupsForMission(db: SupabaseClient, studentId: string, today: string, seen: Set<string>, inMission: Set<string>): Promise<{ doubtId: string; questionId: string }[]> {
  // a follow-up whose mission was never done goes back in the queue (it does not count as a try)
  await db.from("doubt_followups").update({ status: "pending" }).eq("student_id", studentId).eq("status", "scheduled").eq("tries", 0).lt("mission_date", today);
  await db.from("doubt_followups").update({ status: "retry", due_on: today }).eq("student_id", studentId).eq("status", "scheduled").gt("tries", 0).lt("mission_date", today);
  const { data } = await db.from("doubt_followups").select("id, asked_at, status, candidates, tries, due_on, question_id").eq("student_id", studentId).in("status", ["pending", "retry"]).order("asked_at", { ascending: false }).limit(50);
  const rows: DoubtRow[] = (data ?? []).map((r) => ({
    id: r.id as string,
    askedDay: indiaDay(r.asked_at as string),
    status: r.status as DoubtRow["status"],
    candidates: (r.candidates as string[]) ?? [],
    tries: Number(r.tries ?? 0),
    dueOn: (r.due_on as string | null) ?? null,
    used: r.question_id ? [r.question_id as string] : [],
  }));
  const expired = rows.filter((r) => isExpired(r, today)).map((r) => r.id);
  if (expired.length) await db.from("doubt_followups").update({ status: "expired" }).in("id", expired);
  return followupPicks(rows, { today, seen, inMission });
}

export async function markScheduled(db: SupabaseClient, picks: { doubtId: string; questionId: string }[], today: string): Promise<void> {
  for (const p of picks) await db.from("doubt_followups").update({ status: "scheduled", mission_date: today, question_id: p.questionId }).eq("id", p.doubtId);
}

/** After a mission is marked: each scheduled follow-up in it is passed, retried later, or failed. */
export async function recordFollowupAnswers(db: SupabaseClient, studentId: string, answers: { questionId: string; correct: boolean }[], today: string): Promise<{ passed: number; retry: number; failed: number }> {
  const out = { passed: 0, retry: 0, failed: 0 };
  const byQ = new Map(answers.map((a) => [a.questionId, a.correct]));
  const { data } = await db.from("doubt_followups").select("id, question_id, tries").eq("student_id", studentId).eq("status", "scheduled");
  for (const r of data ?? []) {
    const correct = byQ.get(r.question_id as string);
    if (correct === undefined) continue;
    const o = followupOutcome(correct, Number(r.tries ?? 0), today);
    await db
      .from("doubt_followups")
      .update({ status: o.status, correct, answered_at: new Date().toISOString(), tries: Number(r.tries ?? 0) + 1, due_on: o.status === "retry" ? o.dueOn : null })
      .eq("id", r.id);
    out[o.status]++;
  }
  return out;
}
