import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import { flag, setFlag } from "@/lib/ops";
import { emailLooksDown } from "@/lib/agents/healer";
import { sendEmail } from "@/lib/email";
import { missionReminderEmail, parentTip, parentWeeklyEmail, unsubscribeUrl, weeklySummary, type UnsubscribeKind } from "@/lib/notify";
import { weeklyReviewFor } from "./goal";
import { addDays, indiaDate, streak, type PastMission } from "@/lib/agents/studyAgent";
import { toLang } from "@/lib/i18n";
import type { MarkingResult } from "@/lib/types";
import { logEvent } from "./missions";

/**
 * Agent notifications (service role). Every send is logged in agent_events and checked there first, so a re-run of a
 * scheduled job never emails anyone twice. Nothing is sent to students who may not be tracked (no mission exists for
 * them) and parent reports go only to the parent who granted consent, while weekly_report is on.
 */

const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

async function sentSince(db: SupabaseClient, studentId: string, action: string, sinceIso: string): Promise<boolean> {
  const { count } = await db
    .from("agent_events")
    .select("id", { count: "exact", head: true })
    .eq("student_id", studentId)
    .eq("agent", "notify")
    .eq("action", action)
    .gte("created_at", sinceIso);
  return (count ?? 0) > 0;
}

async function emailOf(db: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await db.auth.admin.getUserById(userId);
  return data.user?.email ?? null;
}

export async function sendMissionReminders(db: SupabaseClient = getSupabaseAdminServer()) {
  const today = indiaDate();
  const counts = { sent: 0, off: 0, already: 0, failed: 0, emailDown: false };
  // self-healing: while the mail server refuses, reminders go by push only (outreach); the watchdog tests e-mail daily
  if ((await flag("email_down", db)).on) return { ...counts, emailDown: true };
  let lastError = "";
  const { data: missions } = await db
    .from("daily_missions")
    .select("student_id, kind, focus, review_count, tests(duration_min, test_questions(count))")
    .eq("mission_date", today)
    .eq("status", "ready");
  const todayStartUtc = new Date(Date.parse(`${today}T00:00:00+05:30`)).toISOString();
  for (const m of missions ?? []) {
    const studentId = m.student_id as string;
    try {
      const { data: p } = await db
        .from("profiles")
        .select("display_name, preferred_language, mission_reminders")
        .eq("id", studentId)
        .maybeSingle();
      if (!p?.mission_reminders) {
        counts.off++;
        continue;
      }
      if (await sentSince(db, studentId, "reminder_sent", todayStartUtc)) {
        counts.already++;
        continue;
      }
      const to = await emailOf(db, studentId);
      if (!to) continue;
      const { data: hist } = await db
        .from("daily_missions")
        .select("mission_date, kind, status")
        .eq("student_id", studentId)
        .gte("mission_date", addDays(today, -30));
      const past: PastMission[] = (hist ?? []).map((h) => ({ date: h.mission_date, kind: h.kind, status: h.status, focusIds: [] }));
      const t = m.tests as unknown as { duration_min: number; test_questions: { count: number }[] } | null;
      const mail = missionReminderEmail({
        to,
        lang: toLang(p.preferred_language),
        name: p.display_name,
        kind: m.kind as string,
        questions: t?.test_questions?.[0]?.count ?? 0,
        minutes: t?.duration_min ?? 0,
        focus: ((m.focus as { name: string }[]) ?? []).map((f) => f.name),
        reviewCount: m.review_count as number,
        streak: streak(past, today),
        todayUrl: `${appUrl()}/today`,
        unsubscribeUrl: unsubscribeUrl(appUrl(), "student", studentId),
      });
      const { ok, error } = await sendEmail(mail);
      if (!ok) throw new Error(`email not sent: ${maskEmails(error ?? "unknown error")}`);
      await logEvent(db, studentId, "notify", "reminder_sent", { date: today });
      counts.sent++;
    } catch (e) {
      counts.failed++;
      lastError = (e as Error).message.slice(0, 200);
      await logEvent(db, studentId, "notify", "reminder_failed", { message: lastError });
    }
  }
  if (emailLooksDown(counts)) {
    await setFlag("email_down", lastError || "the mail server refused every reminder", {}, db);
    counts.emailDown = true;
  }
  return counts;
}

export async function sendParentReports(db: SupabaseClient = getSupabaseAdminServer()) {
  const counts = { sent: 0, already: 0, failed: 0 };
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const sixDaysAgo = new Date(now.getTime() - 6 * 86_400_000).toISOString();
  const today = indiaDate(now);

  const { data: consents } = await db
    .from("parental_consents")
    .select("id, student_id, parent_email, decided_at")
    .eq("status", "granted")
    .eq("weekly_report", true);
  const { data: concepts } = await db.from("concepts").select("id, name_en, name_hi");
  const conceptName = new Map((concepts ?? []).map((c) => [c.id as string, c]));

  for (const c of consents ?? []) {
    const studentId = c.student_id as string;
    try {
      const { data: p } = await db
        .from("profiles")
        .select("display_name, preferred_language, is_minor, parental_consent_at")
        .eq("id", studentId)
        .maybeSingle();
      if (!p?.is_minor || !p.parental_consent_at) continue; // consent no longer in force
      if (await sentSince(db, studentId, "parent_report_sent", sixDaysAgo)) {
        counts.already++;
        continue;
      }
      const lang = toLang(p.preferred_language);
      const [{ data: attempts }, { data: missions }, { data: mastery }] = await Promise.all([
        db.from("attempts").select("result").eq("student_id", studentId).not("result", "is", null).gte("submitted_at", weekAgo),
        db.from("daily_missions").select("status").eq("student_id", studentId).gte("mission_date", addDays(today, -6)),
        db.from("concept_mastery").select("concept_id, mastery, attempts_count").eq("student_id", studentId),
      ]);
      const summary = weeklySummary(
        (attempts ?? []).map((a) => a.result as MarkingResult),
        missions ?? [],
        (mastery ?? []).map((m) => {
          const n = conceptName.get(m.concept_id as string);
          return {
            name: ((lang === "hi" && n?.name_hi) || n?.name_en || (m.concept_id as string)) as string,
            mastery: Number(m.mastery),
            attempts: Number(m.attempts_count),
          };
        }),
      );
      const review = await weeklyReviewFor(studentId, now, db).catch(() => null);
      const { ok, error } = await sendEmail(
        parentWeeklyEmail({
          to: c.parent_email as string,
          lang,
          studentName: p.display_name,
          summary,
          unsubscribeUrl: unsubscribeUrl(appUrl(), "parent", c.id as string),
          grievanceEmail: process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL || null,
          scoreChange: review?.scoreChange ?? null,
          tip: review ? parentTip(review.verdict, lang) : null,
        }),
      );
      if (!ok) throw new Error(`email not sent: ${maskEmails(error ?? "unknown error")}`);
      await logEvent(db, studentId, "notify", "parent_report_sent", { tests: summary.tests, missionsDone: summary.missionsDone });
      counts.sent++;
    } catch (e) {
      counts.failed++;
      await logEvent(db, studentId, "notify", "parent_report_failed", { message: (e as Error).message.slice(0, 200) });
    }
  }
  return counts;
}

/** Apply an unsubscribe link (already verified by the caller). */
export async function unsubscribe(kind: UnsubscribeKind, id: string): Promise<boolean> {
  const db = getSupabaseAdminServer();
  const { data, error } =
    kind === "student"
      ? await db.from("profiles").update({ mission_reminders: false }).eq("id", id).select("id")
      : await db.from("parental_consents").update({ weekly_report: false }).eq("id", id).select("student_id");
  if (error || !data?.length) return false;
  const studentId = kind === "student" ? id : ((data[0] as { student_id: string }).student_id ?? null);
  await logEvent(db, studentId, "notify", kind === "student" ? "reminders_off" : "parent_report_off", {});
  return true;
}

/** The mail server's own error, kept for the log with any e-mail address hidden. */
export function maskEmails(text: string): string {
  return text.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "***@***").slice(0, 200);
}
