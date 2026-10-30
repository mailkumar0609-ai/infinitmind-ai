"use client";

import { createClient } from "@supabase/supabase-js";

/**
 * Google sign-in inside the Android app. Google refuses sign-in in web views, so the login opens in Chrome Custom Tabs
 * (Capacitor Browser). Google returns to the app through the deep link below; the app swaps the code for a session
 * and hands the tokens to /auth/adopt, which sets the normal login cookies on the website.
 */
export const APP_CALLBACK = "com.infinitemindai.app://auth/callback";

type CapPlugins = {
  Browser?: { open(o: { url: string }): Promise<void>; close(): Promise<void> };
  App?: { addListener(e: "appUrlOpen", cb: (d: { url: string }) => void): Promise<{ remove(): Promise<void> }> };
};

function plugins(): CapPlugins | null {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: CapPlugins } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins ?? null;
}

export function isNativeApp(): boolean {
  return plugins() !== null;
}

/** Keeps only the PKCE code verifier in localStorage (it must survive the browser round trip); no session is kept here. */
const verifierOnly = {
  getItem: (k: string) => (k.endsWith("-code-verifier") ? localStorage.getItem(k) : null),
  setItem: (k: string, v: string) => {
    if (k.endsWith("-code-verifier")) localStorage.setItem(k, v);
  },
  removeItem: (k: string) => {
    if (k.endsWith("-code-verifier")) localStorage.removeItem(k);
  },
};

function pkceClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storage: verifierOnly },
  });
}

/** Opens Google in a Custom Tab. Throws if Supabase or the browser plugin fails. */
export async function startNativeGoogle(): Promise<void> {
  const p = plugins();
  if (!p?.Browser) throw new Error("browser plugin missing");
  const { data, error } = await pkceClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: APP_CALLBACK, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw error ?? new Error("no sign-in url");
  await p.Browser.open({ url: data.url });
}

/** Listens for the deep link coming back from Google. Returns a cleanup function. */
export async function listenForAppLink(onFail: () => void): Promise<() => void> {
  const p = plugins();
  if (!p?.App) return () => {};
  const handle = await p.App.addListener("appUrlOpen", async ({ url }) => {
    if (!url.startsWith(APP_CALLBACK)) return;
    await p.Browser?.close().catch(() => {});
    const code = new URL(url).searchParams.get("code");
    if (!code) return onFail();
    const { data, error } = await pkceClient().auth.exchangeCodeForSession(code);
    if (error || !data.session) return onFail();
    const res = await fetch("/auth/adopt", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ access_token: data.session.access_token, refresh_token: data.session.refresh_token }),
    });
    if (!res.ok) return onFail();
    window.location.replace("/today");
  });
  return () => {
    void handle.remove();
  };
}
