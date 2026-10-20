import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null = null;

/** Public client (anon key). Row Level Security decides what each user can read or write. */
export function getSupabase(): SupabaseClient {
  if (browserClient) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase is not configured: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local");
  }
  browserClient = createClient(url, anonKey);
  return browserClient;
}

/**
 * Admin client (service-role key) — bypasses Row Level Security.
 * SERVER ONLY: use in API routes and scripts, never in a client component.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Supabase admin is not configured: set SUPABASE_SERVICE_ROLE_KEY in .env.local");
  }
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}
