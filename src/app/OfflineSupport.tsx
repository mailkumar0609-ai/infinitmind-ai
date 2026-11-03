"use client";

import { useEffect, useSyncExternalStore } from "react";
import { forgetAttempts, pruneOldAttempts } from "@/lib/offlineAttempt";

const subscribe = (cb: () => void) => {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
};

/** Registers the service worker (production only) and shows a bar while the phone has no connection. */
export default function OfflineSupport() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  useEffect(() => {
    pruneOldAttempts();
    // Signing out sends the student to /?signedout=1: wipe the test copies kept on this device.
    if (new URLSearchParams(window.location.search).has("signedout")) forgetAttempts();
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
  }, []);

  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-50 bg-amber-500 px-4 pb-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] text-center text-xs font-medium text-black">
      You are offline. Answers are saved only when you are back online. · आप ऑफ़लाइन हैं।
    </div>
  );
}
