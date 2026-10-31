"use client";

import { useState, useSyncExternalStore } from "react";
import { startGoogle } from "@/lib/auth/google";
import { isNativeApp, startNativeGoogle } from "@/lib/auth/appOAuth";
import { t, type Lang } from "@/lib/i18n";

const buttonCls =
  "flex min-h-11 w-full items-center justify-center rounded-full border border-zinc-300 bg-white px-5 font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800";

/** Continue with Google. On the web the server starts it; in the Android app it opens a Custom Tab. */
export function GoogleSignIn({ lang, next }: { lang: Lang; next: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  // Read the platform from the browser without an effect: null on the server and first paint, then the real value.
  const mode = useSyncExternalStore<"web" | "app" | null>(
    () => () => {},
    () => (isNativeApp() ? "app" : "web"),
    () => null,
  );

  if (!mode) return null;

  return (
    <div className="flex w-full flex-col gap-5">
      {mode === "web" ? (
        <form action={startGoogle}>
          <input type="hidden" name="next" value={next} />
          <button type="submit" className={buttonCls}>
            {t(lang, "continueGoogle")}
          </button>
        </form>
      ) : (
        <button
          type="button"
          disabled={busy}
          className={buttonCls}
          onClick={() => {
            setBusy(true);
            setFailed(false);
            startNativeGoogle().catch(() => setFailed(true)).finally(() => setBusy(false));
          }}
        >
          {t(lang, "continueGoogle")}
        </button>
      )}
      {failed && (
        <p role="alert" className="text-center text-sm text-red-700 dark:text-red-400">
          {t(lang, "errLink")}
        </p>
      )}
      <div className="flex items-center gap-3 text-sm text-zinc-500">
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
        {t(lang, "orWord")}
        <span className="h-px flex-1 bg-zinc-200 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
