/**
 * Parental consent helpers (DPDP Act 2023; CLAUDE.md rule 8). Pure functions, no I/O.
 *
 * A consent link carries a random token. Only its SHA-256 hash is stored (parental_consents.token_hash), so a
 * database leak does not leak working links. Links expire after CONSENT_TTL_DAYS.
 */
import { createHash, randomBytes } from "node:crypto";

export const CONSENT_TTL_DAYS = 7;
/** Version of the privacy notice (src/app/privacy/page.tsx). Change it whenever the notice changes; every parent
 * decision records the version they were shown (migration 0025). */
export const PRIVACY_NOTICE_VERSION = "2026-10-25";
/** A parent or guardian must be an adult (DPDP Act s. 2(j): a child is under 18). */
export const PARENT_MIN_AGE = 18;

export type ParentRelation = "parent" | "guardian";

export function isParentRelation(v: unknown): v is ParentRelation {
  return v === "parent" || v === "guardian";
}

/** The declared year of birth as a number, or null when it is not a four-digit year that makes the parent an adult. */
export function adultBirthYear(v: unknown, now: Date): number | null {
  const s = String(v ?? "").trim();
  if (!/^\d{4}$/.test(s)) return null;
  const y = Number(s);
  return y >= 1900 && y <= now.getFullYear() - PARENT_MIN_AGE ? y : null;
}

/** Hash of the IP address stored with a decision (evidence of the decision without keeping the address itself). */
export function hashIp(ip: string | null): string | null {
  const v = (ip ?? "").split(",")[0].trim();
  return v ? createHash("sha256").update(`ip:${v}`, "utf8").digest("hex").slice(0, 32) : null;
}
/** At most this many consent emails per student per rolling 24 hours (stops a student spamming an address). */
export const MAX_CONSENT_EMAILS_PER_DAY = 3;

export type ConsentStatus = "pending" | "granted" | "declined" | "withdrawn" | "superseded";
export type ConsentDecision = "granted" | "declined" | "withdrawn";

export function newConsentToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashConsentToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Tokens are 43 base64url characters; anything else is rejected before touching the database. */
export function isWellFormedToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function consentExpiry(now: Date): Date {
  return new Date(now.getTime() + CONSENT_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export interface StudentTrackingState {
  onboarded: boolean;
  isMinor: boolean | null;
  parentalConsentAt: string | null;
}

/** Mirrors the database function can_track(): may we store this student's tests, answers and progress? */
export function canTrack(s: StudentTrackingState): boolean {
  return s.onboarded && (s.isMinor === false || (s.isMinor === true && s.parentalConsentAt !== null));
}

/** What the student sees about their consent, from their latest request (if any). */
export type ConsentView = "not_needed" | "granted" | "waiting" | "expired" | "declined" | "withdrawn" | "not_requested";

export function consentView(
  s: StudentTrackingState,
  latest: { status: ConsentStatus; expiresAt: string } | null,
  now: Date,
): ConsentView {
  if (s.isMinor === false) return "not_needed";
  if (s.parentalConsentAt) return "granted";
  if (!latest) return "not_requested";
  if (latest.status === "pending") return new Date(latest.expiresAt) < now ? "expired" : "waiting";
  if (latest.status === "declined") return "declined";
  if (latest.status === "withdrawn") return "withdrawn";
  return "not_requested";
}
