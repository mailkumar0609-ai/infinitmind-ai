"use client";

import { useEffect, useState } from "react";
import { startGoogle } from "@/lib/auth/google";
import { t, type Lang } from "@/lib/i18n";

/** Google button + divider. Hidden inside the Android app: Google blocks sign-in in embedded web views. */
export function GoogleSignIn({ lang, next }: { lang: Lang; next: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
    setShow(!cap?.isNativePlatform?.());
  }, []);
  if (!show) return null;
  return (
    <div className="flex w-full flex-col gap-5">
      <form action={startGoogle}>
        <input type="hidden" name="next" value={next} />
        <button
          type="submit"
          className="flex min-h-11 w-full items-center justify-center rounded-full border border-zinc-300 bg-white px-5 font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          {t(lang, "continueGoogle")}
        </button>
      </form>
      <div className="flex items-center gap-3 text-sm text-zinc-500">
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        {t(lang, "orWord")}
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
