"use client"; // error boundaries must be Client Components

import { useEffect } from "react";
import { buttonCls } from "@/app/ui";

/** App-wide fallback for unexpected errors (e.g. the database is unreachable). Bilingual: we may not know the language. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-10">
      <h1 className="text-2xl font-semibold">Something went wrong · कुछ गड़बड़ हो गई</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Please try again in a minute. · कृपया एक मिनट बाद फिर कोशिश करें।
      </p>
      <div>
        <button type="button" onClick={() => retry()} className={buttonCls}>
          Try again · फिर कोशिश करें
        </button>
      </div>
    </main>
  );
}
