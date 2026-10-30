"use client";

import { googleUrlForApp } from "@/lib/auth/google";
export { APP_CALLBACK, confirmPathFor } from "@/lib/auth/appLink";

/**
 * Google sign-in inside the Android app. Google refuses sign-in in web views, so the login opens in Chrome Custom Tabs
 * (Capacitor Browser). Google returns to com.infinitemindai.app://auth/callback?code=…; AppLinkHandler (on every page)
 * then opens /auth/confirm?code=… in the app, where the server finishes the sign-in with the verifier cookie.
 */

type CapPlugins = {
  Browser?: { open(o: { url: string }): Promise<void>; close(): Promise<void> };
  App?: {
    addListener(e: "appUrlOpen", cb: (d: { url: string }) => void): Promise<{ remove(): Promise<void> }> | { remove(): Promise<void> | void };
    getLaunchUrl(): Promise<{ url?: string } | undefined> | { url?: string } | undefined;
  };
};

export function plugins(): CapPlugins | null {
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: CapPlugins } }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins ?? null;
}

export function isNativeApp(): boolean {
  return plugins() !== null;
}

/** Opens Google in a Custom Tab. Throws if the server or the browser plugin fails. */
export async function startNativeGoogle(): Promise<void> {
  const p = plugins();
  if (!p?.Browser) throw new Error("browser plugin missing");
  const url = await googleUrlForApp();
  if (!url) throw new Error("no sign-in url");
  await p.Browser.open({ url });
}

