import "server-only";
import { notFound } from "next/navigation";
import { getSessionUser, requireUser, type SessionUser } from "./dal";

/**
 * Admins (question reviewers) are listed by email in ADMIN_EMAILS (comma-separated, server-only env).
 * Everyone else gets a 404 for admin pages and actions, so the pages are not even discoverable.
 */
export function isAdminEmail(email: string | null | undefined, list = process.env.ADMIN_EMAILS ?? ""): boolean {
  if (!email) return false;
  const admins = list
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.trim().toLowerCase());
}

export async function requireAdmin(next = "/admin/review"): Promise<SessionUser> {
  const user = await requireUser(next);
  if (!isAdminEmail(user.email)) notFound();
  return user;
}

/** For server actions: the admin user, or null (the action then does nothing). */
export async function currentAdmin(): Promise<SessionUser | null> {
  const user = await getSessionUser();
  return user && isAdminEmail(user.email) ? user : null;
}
