import "server-only";

/**
 * Outgoing email (parental-consent links). Provider via EMAIL_PROVIDER:
 *   "resend"  → https://resend.com API (RESEND_API_KEY, EMAIL_FROM)
 *   "smtp"    → any SMTP server, e.g. Gmail with an app password (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS,
 *               EMAIL_FROM). Fine for a pilot; Gmail caps sending at about 500 emails a day.
 *   "console" → prints the email to the server log (local development only)
 * Sign-in codes are NOT sent from here: Supabase Auth sends those.
 */
export interface Email {
  to: string;
  subject: string;
  text: string;
}

/**
 * Send one email. Never throws: a missing setting or a provider error is logged and returned as ok = false, so a
 * student never sees a crash page because an email could not go out (the caller decides what to show).
 */
export async function sendEmail(mail: Email): Promise<{ ok: boolean; error?: string }> {
  try {
    return await send(mail);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    console.error(`[email] not sent to ${mail.to.replace(/^(.).*@/, "$1***@")}: ${error}`);
    return { ok: false, error };
  }
}

async function send(mail: Email): Promise<{ ok: boolean; error?: string }> {
  const provider = process.env.EMAIL_PROVIDER ?? "console";
  if (provider === "console") {
    if (process.env.NODE_ENV === "production") throw new Error("EMAIL_PROVIDER is not set (console is not allowed in production)");
    console.info(`[email] to=${mail.to} subject=${mail.subject}\n${mail.text}`);
    return { ok: true };
  }
  if (provider === "resend") {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from) throw new Error("Set RESEND_API_KEY and EMAIL_FROM");
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, text: mail.text }),
    });
    if (!res.ok) throw new Error(`Resend answered ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return { ok: true };
  }
  if (provider === "smtp") {
    const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = process.env;
    const from = process.env.EMAIL_FROM ?? user;
    if (!host || !user || !pass) throw new Error("Set SMTP_HOST, SMTP_USER and SMTP_PASS");
    const port = Number(process.env.SMTP_PORT ?? 465);
    const nodemailer = await import("nodemailer");
    const transport = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    await transport.sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text });
    return { ok: true };
  }
  throw new Error(`Unknown EMAIL_PROVIDER ${provider}`);
}

/** True when sendEmail has what it needs (no secrets are returned). Used by /api/health. */
export function emailConfigured(env: Record<string, string | undefined> = process.env): boolean {
  const provider = env.EMAIL_PROVIDER ?? "console";
  if (provider === "console") return env.NODE_ENV !== "production";
  if (provider === "resend") return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
  if (provider === "smtp") return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  return false;
}

export { consentConfirmEmail, consentEmail } from "@/lib/emailTemplates";
