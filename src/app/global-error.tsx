"use client"; // replaces the root layout when it fails, so it must render <html> and <body>

import "./globals.css";

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  console.error(error);
  return (
    <html lang="en">
      <body className="min-h-full flex flex-col">
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-10">
          <h1 className="text-2xl font-semibold">Something went wrong · कुछ गड़बड़ हो गई</h1>
          <p className="text-sm">Please try again in a minute. · कृपया एक मिनट बाद फिर कोशिश करें।</p>
          <div>
            <button
              type="button"
              onClick={() => retry()}
              className="rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
            >
              Try again · फिर कोशिश करें
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
