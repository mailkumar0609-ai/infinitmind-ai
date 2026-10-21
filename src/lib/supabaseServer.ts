import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Every Supabase request gives up after 10 s, so a network problem shows an error instead of a frozen page. */
export const SUPABASE_TIMEOUT_MS = 10_000;
const timedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(SUPABASE_TIMEOUT_MS) });

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Supabase is not configured: set ${name} in .env.local`);
  return v;
}

/**
 * Supabase client for Server Components, Server Actions and Route Handlers, acting AS the signed-in user
 * (anon key + the user's session cookie). Row Level Security applies. Create one per request.
 */
export async function getSupabaseServer(): Promise<SupabaseClient> {
  const cookieStore = await cookies();
  return createServerClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_ANON_KEY"), {
    global: { fetch: timedFetch },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there. proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

/**
 * Admin client (service-role key): bypasses Row Level Security. SERVER ONLY.
 * Use only for things a student must never do themselves: writing consent records, deleting an account.
 */
export function getSupabaseAdminServer(): SupabaseClient {
  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: timedFetch },
  });
}
