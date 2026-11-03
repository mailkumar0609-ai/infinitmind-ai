import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/** Records one visit to an admin page that shows student data. Never blocks the page if logging fails. */
export async function logAdminVisit(adminEmail: string, path: string): Promise<void> {
  try {
    const { error } = await getSupabaseAdminServer().from("admin_access_log").insert({ admin_email: adminEmail, path });
    if (error) console.error("[admin] access log failed", error.message);
  } catch (e) {
    console.error("[admin] access log failed", e instanceof Error ? e.message : "unknown");
  }
}
