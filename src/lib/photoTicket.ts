import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * A photo uses one doubt when it is read; solving the checked text is free but limited: the read hands out a ticket signed
 * with a server secret (student, expiry, random id) that allows PHOTO_SOLVES_PER_READ solves within PHOTO_TICKET_MS.
 * The count is kept per server instance, so the limit is approximate; the monthly token budget is the hard stop.
 */
export const PHOTO_TICKET_MS = 20 * 60_000;
export const PHOTO_SOLVES_PER_READ = 3;
export const ticketUses = new Map<string, number>();
export const ticketSecret = () => process.env.PHOTO_TICKET_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";

export function photoTicket(studentId: string, now = Date.now()): string {
  const body = `${studentId}.${now + PHOTO_TICKET_MS}.${randomBytes(8).toString("hex")}`;
  return `${body}.${createHmac("sha256", ticketSecret()).update(body).digest("hex").slice(0, 32)}`;
}

/** True (and counts one use) when the ticket is genuine, belongs to this student, is not expired and has uses left. */
export function spendTicket(ticket: string, studentId: string, now = Date.now()): boolean {
  const parts = String(ticket).split(".");
  if (parts.length !== 4 || !ticketSecret()) return false;
  const [sid, exp, nonce, sig] = parts;
  const body = `${sid}.${exp}.${nonce}`;
  const want = createHmac("sha256", ticketSecret()).update(body).digest("hex").slice(0, 32);
  if (sig.length !== want.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return false;
  if (sid !== studentId || !(Number(exp) > now)) return false;
  const used = ticketUses.get(nonce) ?? 0;
  if (used >= PHOTO_SOLVES_PER_READ) return false;
  ticketUses.set(nonce, used + 1);
  if (ticketUses.size > 5000) for (const k of [...ticketUses.keys()].slice(0, 1000)) ticketUses.delete(k);
  return true;
}
