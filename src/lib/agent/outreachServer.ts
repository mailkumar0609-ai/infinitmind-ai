import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { canTrack } from "@/lib/consent";
import { sendEmail } from "@/lib/email";
import { flag } from "@/lib/ops";
import { sendPush } from "@/lib/push";
import { unsubscribeUrl } from "@/lib/notify";
import { decideNudge, localSchedule, usualHour, type LocalReminder, type Nudge, type NudgeKind, type OutreachFacts } from "@/lib/agents/outreach";
import { addDays, indiaDate, streak, type PastMission } from "@/lib/agents/studyAgent";
import { goalFor } from "./goal";
import { tf, toLang, type Lang, type MsgKey } from "@/lib/i18n";

/**
 * Server side of the outreach agent (src/lib/agents/outreach.ts). Hourly (Supabase pg_cron → /api/agent/nudge):
 * for each student who may be tracked and has reminders on, read the facts, decide, and send ONE message by push
 * (every browser the student turned on), else by email for the messages that matter most. Every message is a
 * `nudges` row; its id rides in the link so an open is recorded (backing off when ignored, measuring what helps).
 */
const FAILS_BEFORE_DROP = 5;
const EMAIL_KINDS: NudgeKind[] = ["coordinator", "checkpoint", "comeback"];
const appUrl = () => (process.env.APP_URL ?? "https://www.infinitemindai.live").replace(/\/$/, "");

const istHour = (d: Date) => new Date(d.getTime() + 330 * 60_000).getUTCHours();

async function factsFor(db: SupabaseClient, studentId: string, now: Date): Promise<OutreachFacts> {
  const today = indiaDate(now);
  const [tests, missions, pending, recent] = await Promise.all([
    db.from("attempts").select("started_at").eq("student_id", studentId).order("started_at", { ascending: false }).limit(15),
    db.from("daily_missions").select("mission_date, kind, status, tests(duration_min, test_questions(count))").eq("student_id", studentId).gte("mission_date", addDays(today, -30)),
    db.from("plan_adjustments").select("created_at").eq("student_id", studentId).eq("status", "pending").gte("ends_on", today).order("created_at", { ascending: true }).limit(1),
    db.from("nudges").select("kind, sent_at, opened_at").eq("student_id", studentId).order("sent_at", { ascending: false }).limit(10),
  ]);
  const starts = (tests.data ?? []).map((t) => new Date(t.started_at as string));
  const past: PastMission[] = (missions.data ?? []).map((m) => ({ date: m.mission_date as string, kind: m.kind, status: m.status, focusIds: [] }));
  const todays = (missions.data ?? []).find((m) => m.mission_date === today);
  const tq = todays?.tests as unknown as { duration_min: number; test_questions: { count: number }[] } | null;
  // checkpoints come from the NEET goal plan; a JEE student gets mission, streak and comeback messages
  const { data: who } = await db.from("profiles").select("exam").eq("id", studentId).maybeSingle();
  const goal = who?.exam !== "neet" ? null : await goalFor(studentId, now, db).catch(() => null);
  const next = goal?.roadmap?.checkpoints.find((c) => c.state === "next") ?? null;
  return {
    hour: istHour(now),
    today,
    usualHour: usualHour(starts.slice(0, 15).map(istHour)),
    mission: todays ? { status: todays.status as "ready" | "started" | "done" | "expired", questions: tq?.test_questions?.[0]?.count ?? 0, minutes: tq?.duration_min ?? 0 } : null,
    streak: streak(past, today),
    pendingChange: pending.data?.[0] ? { hours: (now.getTime() - Date.parse(pending.data[0].created_at as string)) / 3_600_000 } : null,
    checkpoint: next ? { date: next.date, score: next.score } : null,
    projected: goal?.projected ?? null,
    inactiveDays: starts[0] ? Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${indiaDate(starts[0])}T00:00:00Z`)) / 86_400_000)) : null,
    recent: (recent.data ?? []).map((r) => ({ kind: r.kind as NudgeKind, day: indiaDate(new Date(r.sent_at as string)), opened: r.opened_at !== null })),
  };
}

/** Title and text of a message in the student's language. */
export function nudgeText(lang: Lang, kind: string, vars: Record<string, string | number>, name: string | null) {
  const v: Record<string, string | number> = { ...vars, name: name?.split(" ")[0] ?? "" };
  if (typeof v.d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.d)) {
    v.d = new Date(`${v.d}T00:00:00+05:30`).toLocaleDateString(lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });
  }
  return { title: tf(lang, `nuT_${kind}` as MsgKey, v), body: tf(lang, `nuB_${kind}` as MsgKey, v) };
}

async function deliver(db: SupabaseClient, studentId: string, n: Nudge, p: { lang: Lang; name: string | null }): Promise<"push" | "email" | null> {
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth, failures").eq("student_id", studentId);
  const text = nudgeText(p.lang, n.kind, n.vars, p.name);
  const { data: row } = await db.from("nudges").insert({ student_id: studentId, kind: n.kind, channel: subs?.length ? "push" : "email", vars: n.vars }).select("id").single();
  if (!row) return null;
  const sep = n.url.includes("?") ? "&" : "?";
  const [path, hash] = n.url.split("#");
  const link = `${path}${sep}n=${row.id}${hash ? `#${hash}` : ""}`;
  let pushed = false;
  for (const s of subs ?? []) {
    const r = await sendPush(s, { ...text, url: link, tag: n.kind });
    if (r === "ok") {
      pushed = true;
      await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq("id", s.id);
    } else if (r === "gone" || (r === "failed" && s.failures + 1 >= FAILS_BEFORE_DROP)) {
      await db.from("push_subscriptions").delete().eq("id", s.id);
    } else if (r === "failed") {
      await db.from("push_subscriptions").update({ failures: s.failures + 1 }).eq("id", s.id);
    }
  }
  if (pushed) return "push";
  if (!EMAIL_KINDS.includes(n.kind)) {
    await db.from("nudges").delete().eq("id", row.id); // nothing reached the student
    return null;
  }
  const { data: u } = await db.auth.admin.getUserById(studentId);
  // self-healing: no e-mail attempts while the mail server is down (push only)
  if (!u.user?.email || (await flag("email_down", db)).on) {
    await db.from("nudges").delete().eq("id", row.id);
    return null;
  }
  const stop = unsubscribeUrl(appUrl(), "student", studentId);
  const { ok } = await sendEmail({ to: u.user.email, subject: text.title, text: `${text.body}\n\n${appUrl()}${link}\n\n${tf(p.lang, "nuStop", { u: stop })}` });
  if (!ok) {
    await db.from("nudges").delete().eq("id", row.id);
    return null;
  }
  await db.from("nudges").update({ channel: "email" }).eq("id", row.id);
  return "email";
}

/** One hourly pass over the students who may be reached. */
export async function runOutreach(now = new Date(), db: SupabaseClient = getSupabaseAdminServer(), maxStudents = 800) {
  const counts = { checked: 0, push: 0, email: 0, none: 0, off: 0, failed: 0 };
  const since = new Date(now.getTime() - 45 * 86_400_000).toISOString();
  const [active, withPush] = await Promise.all([
    db.from("attempts").select("student_id").gte("started_at", since).limit(10000),
    db.from("push_subscriptions").select("student_id").limit(10000),
  ]);
  const ids = [...new Set([...(active.data ?? []), ...(withPush.data ?? [])].map((r) => r.student_id as string))].slice(0, maxStudents);
  for (let i = 0; i < ids.length; i += 100) {
    const { data: profiles } = await db
      .from("profiles")
      .select("id, display_name, preferred_language, mission_reminders, onboarded_at, is_minor, parental_consent_at")
      .in("id", ids.slice(i, i + 100));
    for (const p of profiles ?? []) {
      counts.checked++;
      if (!p.mission_reminders || !canTrack({ onboarded: p.onboarded_at !== null, isMinor: p.is_minor, parentalConsentAt: p.parental_consent_at })) {
        counts.off++;
        continue;
      }
      try {
        const n = decideNudge(await factsFor(db, p.id as string, now));
        if (!n) {
          counts.none++;
          continue;
        }
        const ch = await deliver(db, p.id as string, n, { lang: toLang(p.preferred_language), name: (p.display_name as string | null) ?? null });
        if (ch) counts[ch]++;
        else counts.none++;
      } catch (e) {
        counts.failed++;
        console.error(`[outreach] ${p.id}:`, (e as Error).message);
      }
    }
  }
  return counts;
}

/** A message was opened (from the link id). Only the first open counts. */
export async function markOpened(id: string, db: SupabaseClient = getSupabaseAdminServer()): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  await db.from("nudges").update({ opened_at: new Date().toISOString() }).eq("id", id).is("opened_at", null);
}

/** On-phone reminders for the Android app (the signed-in student), with their texts. */
export async function localRemindersFor(studentId: string, now = new Date(), db: SupabaseClient = getSupabaseAdminServer()): Promise<(LocalReminder & { title: string; body: string; at: string })[]> {
  const { data: p } = await db.from("profiles").select("display_name, preferred_language, mission_reminders, onboarded_at, is_minor, parental_consent_at").eq("id", studentId).maybeSingle();
  const lang = toLang(p?.preferred_language);
  if (!p?.mission_reminders || !canTrack({ onboarded: p.onboarded_at !== null, isMinor: p.is_minor, parentalConsentAt: p.parental_consent_at })) return [];
  const f = await factsFor(db, studentId, now);
  return localSchedule(f).map((r) => ({ ...r, ...nudgeText(lang, r.kind === "next" ? "next" : r.kind, r.vars, (p.display_name as string | null) ?? null), at: new Date(`${r.day}T${String(r.hour).padStart(2, "0")}:00:00+05:30`).toISOString() }));
}
