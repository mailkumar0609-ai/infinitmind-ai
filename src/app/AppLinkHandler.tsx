"use client";

import { useEffect } from "react";
import { plugins } from "@/lib/auth/appOAuth";
import { confirmPathFor } from "@/lib/auth/appLink";

/**
 * Android app only: catches the Google sign-in return link on every page, whether the app was still open (appUrlOpen)
 * or Android restarted it on the way back (launch URL), and opens /auth/confirm to finish the sign-in.
 */
export function AppLinkHandler() {
  useEffect(() => {
    const p = plugins();
    if (!p?.App) return;
    let handled = false;
    const go = (link: string | undefined) => {
      const path = link ? confirmPathFor(link) : null;
      if (!path || handled) return;
      handled = true;
      void p.Browser?.close().catch(() => {});
      window.location.replace(path);
    };
    let remove: (() => void) | undefined;
    p.App.addListener("appUrlOpen", ({ url }) => go(url)).then((h) => (remove = () => void h.remove()));
    p.App.getLaunchUrl()
      .then((r) => go(r?.url))
      .catch(() => {});
    return () => remove?.();
  }, []);
  return null;
}
