import { headers } from "next/headers";

/** Where the email link lands: /auth/confirm, then `next`. Uses APP_URL when set, else the request host. */
export async function confirmUrl(next: string): Promise<string> {
  const base = process.env.APP_URL?.replace(/\/$/, "");
  if (base) return `${base}/auth/confirm?next=${encodeURIComponent(next)}`;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}/auth/confirm?next=${encodeURIComponent(next)}`;
}
