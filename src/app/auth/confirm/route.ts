import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { safeNextPath } from "@/lib/validation/profile";

/**
 * Sign-in link target. Supports both link styles Supabase can send:
 *   /auth/confirm?token_hash=…&type=email   (email template uses {{ .TokenHash }})
 *   /auth/confirm?code=…                    (PKCE redirect; must be opened in the same browser that asked for it)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const next = safeNextPath(searchParams.get("next"));
  const supabase = await getSupabaseServer();

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");

  let ok = false;
  if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ token_hash: tokenHash, type })).error;
  } else if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  }
  const dest = new URL(ok ? next : "/login?error=link", request.url);
  return NextResponse.redirect(dest);
}
