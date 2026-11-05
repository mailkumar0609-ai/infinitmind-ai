import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

/**
 * Runs before every page request:
 * 1. Refreshes the Supabase session cookie when it has expired (Server Components cannot write cookies themselves).
 * 2. Optimistic redirect: signed-out visitors to student pages go to /login.
 * This is NOT the security boundary — pages and actions re-check the user (src/lib/auth/dal.ts) and the
 * database enforces Row Level Security.
 */
const STUDENT_PATHS = ["/class", "/onboarding", "/setup-login", "/plans", "/profile", "/ask", "/tests", "/attempts", "/ncert", "/admin", "/plan", "/today", "/coverage", "/cards", "/mock", "/predict", "/progress", "/notebook", "/calendar", "/colleges"];

export async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next(); // not configured (local build without .env.local)

  // If the sign-in link's redirect URL isn't on Supabase's allow-list, Supabase falls back to the Site URL
  // (usually "/") with ?code=…. Hand that code to the real callback so the student still gets signed in.
  const code = request.nextUrl.searchParams.get("code");
  if (request.nextUrl.pathname === "/" && code) {
    const confirm = new URL("/auth/confirm", request.url);
    confirm.searchParams.set("code", code);
    return NextResponse.redirect(confirm);
  }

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

  // getSession() reads the session from the cookie and refreshes it only when the token has expired, so most page
  // requests do not wait for the sign-in service. The pages themselves still verify the user with getUser()
  // (src/lib/auth/dal.ts) before showing anything private, so this check only decides where to redirect.
  const { data } = await supabase.auth.getSession();
  const path = request.nextUrl.pathname;
  if (!data.session && STUDENT_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  // Skip static assets, images, the parent consent pages (no student session) and auth callbacks.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|icons/|diagrams/|consent/|auth/confirm|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
