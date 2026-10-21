/** Small shared UI pieces for the student pages (Tailwind). */
import Link from "next/link";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import { AppNav } from "./AppNav";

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

/**
 * Page frame. `nav` (signed-in student pages) adds the app menu: a bottom tab bar on phones, a side bar on wider
 * screens. Pages without it (sign-in, consent, privacy, unsubscribe, onboarding) stay a simple single column.
 */
export function Shell(props: { children: React.ReactNode; title: string; lang: Lang; langHref?: string; wide?: boolean; nav?: boolean }) {
  const { children, title, lang, langHref, wide, nav } = props;
  const main = (
    <main className={`mx-auto flex w-full ${wide ? "max-w-3xl" : "max-w-xl"} flex-1 flex-col gap-6 px-4 ${nav ? "pb-28 pt-4 md:pb-12 md:pt-10" : "py-10"}`}>
      <header className={`flex items-center justify-between gap-4 ${nav ? "md:hidden" : ""}`}>
        <Link href={nav ? "/today" : "/"} className="text-base font-bold text-emerald-800 dark:text-emerald-400">
          {t(lang, "appName")}
        </Link>
        {nav ? (
          <Link
            href="/profile"
            aria-label={t(lang, "navProfile")}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0" />
            </svg>
          </Link>
        ) : (
          langHref && (
            <Link href={langHref} className={linkCls}>
              {t(lang, "switchLang")}
            </Link>
          )
        )}
      </header>
      <h1 className="text-2xl font-bold leading-tight">{title}</h1>
      {children}
    </main>
  );
  if (!nav) return main;
  return (
    <div className="flex w-full flex-1 md:pl-52">
      <AppNav lang={lang} />
      {main}
    </div>
  );
}

/** A summary tile on the dashboard / progress pages: label, big value, one line of detail; the whole tile is a link. */
export function Tile(props: { href: string; label: string; value: string; detail?: string; tone?: "default" | "good" | "warn" }) {
  const tone =
    props.tone === "good"
      ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30"
      : props.tone === "warn"
        ? "border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30"
        : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900";
  return (
    <Link href={props.href} className={`flex flex-col gap-1 rounded-xl border p-3 hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-600 ${tone}`}>
      <span className="text-xs text-zinc-600 dark:text-zinc-400">{props.label}</span>
      <span className="text-xl font-bold tabular-nums">{props.value}</span>
      {props.detail && <span className="text-xs text-zinc-500 dark:text-zinc-400">{props.detail}</span>}
    </Link>
  );
}

export function Loading() {
  return <p className="mx-auto px-4 py-10 text-sm text-zinc-500">…</p>;
}
