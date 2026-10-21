import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Runs before every page request:
 * 1. Refreshes the Supabase session cookie (Server Components cannot write cookies themselves).
 * 2. Optimistic redirect: signed-out visitors to student pages go to /login.
 * This is NOT the security boundary — pages and actions re-check the user (src/lib/auth/dal.ts) and the
 * database enforces Row Level Security.
 */
const STUDENT_PATHS = ["/onboarding", "/profile", "/tests", "/attempts"];

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // not configured (local build without .env.local)

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    // Never hold a page request for long on a slow auth server.
    global: { fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(5_000) }) },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (toSet, headers) => {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // getUser() validates the session with Supabase Auth and triggers a token refresh when needed.
  const { data } = await supabase.auth.getUser();
  const path = request.nextUrl.pathname;
  if (!data.user && STUDENT_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  // Skip static assets, images, the parent consent pages (no student session) and auth callbacks.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|diagrams/|consent/|auth/confirm|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
