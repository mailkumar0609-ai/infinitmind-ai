"use client";

import { useEffect } from "react";
import { plugins } from "@/lib/auth/appOAuth";
import { confirmPathFor } from "@/lib/auth/appLink";

/**
 * Android app only: catches the Google sign-in return link on every page, whether the app was still open (appUrlOpen)
 * or Android restarted it on the way back (launch URL), and opens /auth/confirm to finish the sign-in.
 */
const USED_KEY = "im_used_app_link";
function alreadyUsed(link: string): boolean {
  try {
    return localStorage.getItem(USED_KEY) === link;
  } catch {
    return true; // no storage: never risk a redirect loop
  }
}
function markUsed(link: string): void {
  try {
    localStorage.setItem(USED_KEY, link);
  } catch {
    /* alreadyUsed() already returned true in this case */
  }
}

export function AppLinkHandler() {
  useEffect(() => {
    const p = plugins();
    if (!p?.App) return;
    let handled = false;
    const go = (link: string | undefined) => {
      const path = link ? confirmPathFor(link) : null;
      // Android keeps returning the link that launched the app, on every page: use each link only once.
      if (!path || handled || alreadyUsed(link!)) return;
      handled = true;
      markUsed(link!);
      Promise.resolve()
        .then(() => p.Browser?.close())
        .catch(() => {});
      window.location.replace(path);
    };
    let remove: (() => void) | undefined;
    // Never let this break the app: the native bridge may return a handle directly or a promise.
    try {
      Promise.resolve(p.App.addListener("appUrlOpen", ({ url }) => go(url)))
        .then((h) => (remove = () => void Promise.resolve(h?.remove?.()).catch(() => {})))
        .catch(() => {});
      Promise.resolve(p.App.getLaunchUrl())
        .then((r) => go(r?.url))
        .catch(() => {});
    } catch {
      /* no sign-in return handling on this device; the rest of the app still works */
    }
    return () => remove?.();
  }, []);
  return null;
}
