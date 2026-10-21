/** Small shared UI pieces for the student pages (Tailwind). */
import Link from "next/link";
import { t, type Lang, type MsgKey } from "@/lib/i18n";

export const inputCls =
  "rounded-md border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";
export const buttonCls =
  "rounded-md bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-emerald-600 dark:hover:bg-emerald-500";
export const secondaryButtonCls =
  "rounded-md border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800";
export const dangerButtonCls =
  "rounded-md bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800 disabled:opacity-60";
export const linkCls = "text-sm text-emerald-700 underline underline-offset-2 dark:text-emerald-400";

export function ErrorText({ lang, error }: { lang: Lang; error: MsgKey | null | undefined }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {t(lang, error)}
    </p>
  );
}

export function Shell(props: { children: React.ReactNode; title: string; lang: Lang; langHref?: string; wide?: boolean }) {
  const { children, title, lang, langHref, wide } = props;
  return (
    <main className={`mx-auto flex w-full ${wide ? "max-w-3xl" : "max-w-md"} flex-1 flex-col gap-6 px-4 py-10`}>
      <header className="flex items-center justify-between gap-4">
        <Link href="/" className="text-sm font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
          {t(lang, "appName")}
        </Link>
        {langHref && (
          <Link href={langHref} className={linkCls}>
            {t(lang, "switchLang")}
          </Link>
        )}
      </header>
      <h1 className="text-2xl font-semibold leading-tight">{title}</h1>
      {children}
    </main>
  );
}

export function Loading() {
  return <p className="mx-auto px-4 py-10 text-sm text-zinc-500">…</p>;
}
