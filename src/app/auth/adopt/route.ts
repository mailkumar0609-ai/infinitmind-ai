import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseServer } from "@/lib/supabaseServer";

/** Android app: the browser sign-in produced a session in the app; this sets the website's login cookies. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { access_token?: unknown; refresh_token?: unknown } | null;
  if (typeof body?.access_token !== "string" || typeof body?.refresh_token !== "string") {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const supabase = await getSupabaseServer();
  const { error } = await supabase.auth.setSession({ access_token: body.access_token, refresh_token: body.refresh_token });
  return NextResponse.json({ ok: !error }, { status: error ? 401 : 200 });
}
