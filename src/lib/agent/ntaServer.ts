import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { sendPush } from "@/lib/push";
import { NTA_SOURCE, newNotices, parseNotices, type Notice } from "@/lib/agents/ntaWatch";

/**
 * NTA updates watcher, server side: 09:05 and 17:05 IST (pg_cron → /api/agent/nta, migration 0053). Reads the official
 * NEET site, stores every notice, and pushes NEW important ones (registration, correction, city, admit card, exam
 * date, answer key, result, syllabus) to students who keep reminders on. A page that cannot be read, or reads as no
 * notices at all, is an error (the Watchdog reports failed jobs): the site may have changed.
 */
export async function runNtaWatch(db: SupabaseClient = getSupabaseAdminServer(), fetchHtml: () => Promise<string> = fetchOfficial) {
  const html = await fetchHtml();
  const parsed = parseNotices(html);
  if (parsed.length === 0) throw new Error("no notices found on the official NEET page (layout may have changed)");
  const { data: known, count } = await db.from("nta_notices").select("url", { count: "exact" });
  const firstRun = (count ?? 0) === 0;
  const fresh = newNotices(parsed, new Set((known ?? []).map((r) => r.url as string)), firstRun);
  const toStore = firstRun ? parsed : fresh;
  if (toStore.length) {
    await db.from("nta_notices").upsert(
      toStore.map((n) => ({ url: n.url, title: n.title, published_on: n.publishedOn, category: n.category, important: n.important, notified_at: firstRun ? new Date().toISOString() : null })),
      { onConflict: "url", ignoreDuplicates: true },
    );
  }
  const important = fresh.filter((n) => n.important);
  const pushed = important.length ? await pushStudents(db, important) : 0;
  if (important.length) await db.from("nta_notices").update({ notified_at: new Date().toISOString() }).in("url", important.map((n) => n.url));
  return { read: parsed.length, firstRun, new: fresh.length, important: important.length, pushed };
}

async function fetchOfficial(): Promise<string> {
  const res = await fetch(NTA_SOURCE, { headers: { "User-Agent": "Mozilla/5.0 (InfiniteMind AI; official notices check)" }, cache: "no-store", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`official NEET site answered ${res.status}`);
  return res.text();
}

/** One push per run to every student with reminders on (not one per notice). */
async function pushStudents(db: SupabaseClient, notices: Notice[]): Promise<number> {
  const { data: subs } = await db.from("push_subscriptions").select("student_id, endpoint, p256dh, auth");
  const ids = [...new Set((subs ?? []).map((s) => s.student_id as string))];
  if (!ids.length) return 0;
  const { data: off } = await db.from("profiles").select("id").in("id", ids).eq("mission_reminders", false);
  const skip = new Set((off ?? []).map((p) => p.id as string));
  const title = notices.length === 1 ? "Official NTA update" : `${notices.length} official NTA updates`;
  const body = notices.map((n) => n.title).join(" · ").slice(0, 180);
  let sent = 0;
  for (const s of (subs ?? []) as { student_id: string; endpoint: string; p256dh: string; auth: string }[]) {
    if (skip.has(s.student_id)) continue;
    if ((await sendPush(s, { title, body, url: "/today#nta", tag: "nta" }).catch(() => "failed")) === "ok") sent++;
  }
  return sent;
}

/** For Today: important official notices first seen in the last 14 days (newest first, at most 3). */
export async function recentNotices(db: SupabaseClient = getSupabaseAdminServer()): Promise<{ url: string; title: string; publishedOn: string | null; category: string }[]> {
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const { data } = await db.from("nta_notices").select("url, title, published_on, category, first_seen_at").eq("important", true).gte("first_seen_at", since).not("notified_at", "is", null).order("published_on", { ascending: false }).limit(3);
  // first-run rows are "seen" but were already on the site before the watcher started: only show genuinely new ones
  const { data: first } = await db.from("nta_notices").select("first_seen_at").order("first_seen_at", { ascending: true }).limit(1).maybeSingle();
  const baseline = first?.first_seen_at ? Date.parse(first.first_seen_at as string) + 60_000 : 0;
  return (data ?? [])
    .filter((r) => Date.parse(r.first_seen_at as string) > baseline)
    .map((r) => ({ url: r.url as string, title: r.title as string, publishedOn: (r.published_on as string | null) ?? null, category: r.category as string }));
}
