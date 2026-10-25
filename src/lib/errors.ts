import "server-only";
import { getSupabaseAdminServer } from "@/lib/supabaseServer";

/**
 * Server error log (table app_errors, migration 0024). Only what is needed to find the bug — never query strings,
 * headers, cookies or user ids (minors' data, CLAUDE.md rule 8).
 */
export const ERROR_SPIKE = 50; // errors in 24 hours that email the admins
export const ERROR_KEEP_DAYS = 30;

export interface ErrorRow {
  path: string;
  method: string;
  route_kind: string | null;
  digest: string | null;
  message: string;
}

/** The row to store for one error: path without query string or fragment, message cut to 500 characters. */
export function errorRow(err: unknown, path: string, method: string, routeKind?: string): ErrorRow {
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : null;
  return {
    path: (path.split(/[?#]/)[0] || "/").slice(0, 300),
    method: method.slice(0, 10),
    route_kind: routeKind ?? null,
    digest: digest ? digest.slice(0, 100) : null,
    message: message.replace(/\s+/g, " ").slice(0, 500),
  };
}

/** Store one error; never throws (monitoring must not break a request). */
export async function logError(row: ErrorRow): Promise<void> {
  try {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
    await getSupabaseAdminServer().from("app_errors").insert(row);
  } catch {
    // ignore: the error page is already being shown to the user
  }
}

/** Errors in the last `hours` hours and the paths that failed most (for the daily alert and the weekly digest). */
export async function errorSummary(hours: number, now = new Date()): Promise<{ count: number; top: [string, number][] }> {
  const db = getSupabaseAdminServer();
  const since = new Date(now.getTime() - hours * 3600_000).toISOString();
  const { data, count } = await db.from("app_errors").select("path", { count: "exact" }).gte("at", since).limit(2000);
  return { count: count ?? 0, top: topPaths((data ?? []).map((r) => r.path as string)) };
}

export function topPaths(paths: string[], n = 3): [string, number][] {
  const c = new Map<string, number>();
  for (const p of paths) c.set(p, (c.get(p) ?? 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}

/** Delete errors older than ERROR_KEEP_DAYS. */
export async function pruneErrors(now = new Date()): Promise<number> {
  const before = new Date(now.getTime() - ERROR_KEEP_DAYS * 86400_000).toISOString();
  const { count } = await getSupabaseAdminServer().from("app_errors").delete({ count: "exact" }).lt("at", before);
  return count ?? 0;
}
