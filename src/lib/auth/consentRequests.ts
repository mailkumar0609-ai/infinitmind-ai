import "server-only";
import { headers } from "next/headers";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";
import {
  CONSENT_TTL_DAYS,
  MAX_CONSENT_EMAILS_PER_DAY,
  consentExpiry,
  hashConsentToken,
  isWellFormedToken,
  newConsentToken,
  type ConsentDecision,
  type ConsentStatus,
} from "@/lib/consent";
import { consentEmail, sendEmail } from "@/lib/email";
import { toLang, type Lang } from "@/lib/i18n";

/** Public base URL for links in emails. Set APP_URL in production; falls back to the request host in development. */
async function appUrl(): Promise<string> {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export type ConsentRequestResult = "sent" | "too_many" | "failed";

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
  const { error } = await admin.from("parental_consents").insert({
    student_id: opts.studentId,
    parent_email: opts.parentEmail,
    parent_name: opts.parentName,
    token_hash: tokenHash,
    expires_at: consentExpiry(now).toISOString(),
  });
  if (error) return "failed";

  const link = `${await appUrl()}/consent/${token}`;
  const sent = await sendEmail(
    consentEmail({ to: opts.parentEmail, studentName: opts.studentName, link, lang: opts.lang, ttlDays: CONSENT_TTL_DAYS }),
  );
  if (sent.ok) return "sent";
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

/** Record the parent's decision through the database function (atomic, also updates the profile). */
export async function decideConsent(token: string, decision: ConsentDecision): Promise<ConsentStatus | null> {
  if (!isWellFormedToken(token)) return null;
  const admin = getSupabaseAdminServer();
  const { data, error } = await admin.rpc("decide_parental_consent", {
    p_token_hash: hashConsentToken(token),
    p_decision: decision,
  });
  if (error) return null;
  return (data as ConsentStatus | null) ?? null;
}
