import type { MsgKey } from "@/lib/i18n";

/** Usernames: 3–20 small letters, digits, _ or . (not at the start/end, no ".."). Same rule as migration 0031. */
export const USERNAME_RE = /^(?!\.)(?!.*\.\.)[a-z0-9_.]{3,20}(?<!\.)$/;
/** Wrong-password lockout: this many wrong tries in a row → locked for LOCK_MINUTES. */
export const MAX_LOGIN_FAILS = 5;
export const LOCK_MINUTES = 15;

export function parseUsername(v: unknown): { ok: true; username: string } | { ok: false; error: MsgKey } {
  const u = String(v ?? "").trim().toLowerCase();
  return USERNAME_RE.test(u) ? { ok: true, username: u } : { ok: false, error: "errUsernameBad" };
}

/** 8–72 characters with at least one letter and one digit (72 = bcrypt's limit). */
export function parsePassword(v: unknown, confirm?: unknown): { ok: true; password: string } | { ok: false; error: MsgKey } {
  const p = String(v ?? "");
  if (p.length < 8 || p.length > 72 || !/[A-Za-z]/.test(p) || !/\d/.test(p)) return { ok: false, error: "errPasswordWeak" };
  if (confirm !== undefined && String(confirm ?? "") !== p) return { ok: false, error: "errPasswordMismatch" };
  return { ok: true, password: p };
}

/** What was typed in "Username or email": an email (has @) or a username; null when it can be neither. */
export function loginIdentity(v: unknown): { kind: "email" | "username"; value: string } | null {
  const s = String(v ?? "").trim().toLowerCase();
  if (s.includes("@")) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 254 ? { kind: "email", value: s } : null;
  return USERNAME_RE.test(s) ? { kind: "username", value: s } : null;
}
