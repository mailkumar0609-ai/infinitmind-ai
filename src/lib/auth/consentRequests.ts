import "server-only";
import { headers } from "next/headers";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import {
  CONSENT_TTL_DAYS,
  MAX_CONSENT_EMAILS_PER_DAY,
  consentExpiry,
  PRIVACY_NOTICE_VERSION,
  hashConsentToken,
  hashIp,
  isWellFormedToken,
  newConsentToken,
  type ConsentDecision,
  type ConsentStatus,
  type ParentRelation,
} from "@/lib/consent";
import { consentConfirmEmail, consentEmail, sendEmail } from "@/lib/email";
import { flag } from "@/lib/ops";
import { toLang, type Lang } from "@/lib/i18n";

/** Public base URL for links in emails. Set APP_URL in production; falls back to the request host in development. */
async function appUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export type ConsentRequestResult = "sent" | "too_many" | "failed" | "email_paused";

/**
 * Create a consent request for a minor and email the parent. Runs with the service role because students may
 * not write parental_consents themselves (migration 0003). The caller must already have verified that
 * `studentId` is the signed-in user and that the student is a minor.
 */
export async function requestParentalConsent(opts: {
  studentId: string;
  parentEmail: string;
  parentName: string | null;
  studentName: string | null;
  lang: Lang;
}): Promise<ConsentRequestResult> {
  const admin = getSupabaseAdminServer();
  // self-healing: while the mail server is down the parent would never get the link; say so instead of failing
  if ((await flag("email_down", admin)).on) return "email_paused";
  const now = new Date();
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  const { count, error: countErr } = await admin
    .from("parental_consents")
    .select("id", { count: "exact", head: true })
    .eq("student_id", opts.studentId)
    .gte("requested_at", since);
  if (countErr) return "failed";
  if ((count ?? 0) >= MAX_CONSENT_EMAILS_PER_DAY) return "too_many";

  await admin.from("parental_consents").update({ status: "superseded" }).eq("student_id", opts.studentId).eq("status", "pending");

  const token = newConsentToken();
  const tokenHash = hashConsentToken(token);
  const { data: row, error } = await admin
    .from("parental_consents")
    .insert({
      student_id: opts.studentId,
      parent_email: opts.parentEmail,
      parent_name: opts.parentName,
      token_hash: tokenHash,
      expires_at: consentExpiry(now).toISOString(),
      notice_version: PRIVACY_NOTICE_VERSION,
    })
    .select("id")
    .single();
  if (error || !row) return "failed";

  const link = `${await appUrl()}/consent/${token}`;
  const sent = await sendEmail(
    consentEmail({ to: opts.parentEmail, studentName: opts.studentName, link, lang: opts.lang, ttlDays: CONSENT_TTL_DAYS }),
  );
  if (sent.ok) {
    await admin
      .from("consent_events")
      .insert({ consent_id: row.id, student_id: opts.studentId, event: "requested", notice_version: PRIVACY_NOTICE_VERSION });
    return "sent";
  }
  // The parent never got the link: remove the request so the profile does not say "waiting for your parent" and
  // the student can send it again.
  await admin.from("parental_consents").delete().eq("token_hash", tokenHash).eq("status", "pending");
  return "failed";
}

export interface ConsentLookup {
  status: ConsentStatus;
  expired: boolean;
  studentName: string | null;
  lang: Lang;
}

/** What the parent page needs to know about a token. Returns null for unknown or malformed tokens. */
export async function lookupConsent(token: string): Promise<ConsentLookup | null> {
  if (!isWellFormedToken(token)) return null;
  const admin = getSupabaseAdminServer();
  const { data } = await admin
    .from("parental_consents")
    .select("status, expires_at, student_id")
    .eq("token_hash", hashConsentToken(token))
    .maybeSingle();
  if (!data) return null;
  const { data: p } = await admin.from("profiles").select("display_name, preferred_language").eq("id", data.student_id).maybeSingle();
  return {
    status: data.status,
    expired: data.status === "pending" && new Date(data.expires_at) < new Date(),
    studentName: p?.display_name ?? null,
    lang: toLang(p?.preferred_language),
  };
}

/** What the parent declared when agreeing (Rule 10 readiness: who they are and that they are an adult). */
export interface ParentDeclaration {
  relation: ParentRelation;
  birthYear: number;
}

/**
 * Record the parent's decision through the database function (atomic: also updates the profile, writes the
 * consent trail and, on withdrawal, erases the student's tracked activity). A grant needs the declaration.
 * After a grant the parent gets a confirmation email with the link they can use to withdraw.
 */
export async function decideConsent(
  token: string,
  decision: ConsentDecision,
  declaration: ParentDeclaration | null,
): Promise<ConsentStatus | null> {
  if (!isWellFormedToken(token)) return null;
  if (decision === "granted" && !declaration) return null;
  const admin = getSupabaseAdminServer();
  const h = await headers();
  const tokenHash = hashConsentToken(token);
  const { data, error } = await admin.rpc("decide_parental_consent_v2", {
    p_token_hash: tokenHash,
    p_decision: decision,
    p_notice_version: PRIVACY_NOTICE_VERSION,
    p_relation: declaration?.relation ?? null,
    p_birth_year: declaration?.birthYear ?? null,
    p_ip_hash: hashIp(h.get("x-forwarded-for") ?? h.get("x-real-ip")),
    p_user_agent: (h.get("user-agent") ?? "").slice(0, 300) || null,
  });
  if (error) return null;
  const status = (data as ConsentStatus | null) ?? null;
  if (status === "granted" && decision === "granted") await sendGrantConfirmation(token, tokenHash);
  return status;
}

/** Confirmation for the parent: what they agreed to and the link to withdraw. Best effort (the grant stands). */
async function sendGrantConfirmation(token: string, tokenHash: string): Promise<void> {
  const admin = getSupabaseAdminServer();
  const { data: c } = await admin.from("parental_consents").select("parent_email, student_id").eq("token_hash", tokenHash).maybeSingle();
  if (!c) return;
  const { data: p } = await admin.from("profiles").select("display_name, preferred_language").eq("id", c.student_id).maybeSingle();
  await sendEmail(
    consentConfirmEmail({
      to: c.parent_email,
      studentName: p?.display_name ?? null,
      link: `${await appUrl()}/consent/${token}`,
      lang: toLang(p?.preferred_language),
      noticeVersion: PRIVACY_NOTICE_VERSION,
    }),
  );
}
