/** Small shared UI pieces for the student pages (Tailwind). */
import Link from "next/link";
import { Logo } from "./Logo";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import type { LineStatus } from "@/lib/lines";

export const inputCls =
  "min-h-11 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-base text-zinc-900 shadow-sm transition-colors duration-200 placeholder:text-zinc-400 hover:border-zinc-400 focus:border-brand-600 focus:outline-none focus:ring-4 focus:ring-brand-600/15 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600";
export const buttonCls =
  "inline-flex min-h-11 items-center justify-center gap-2 transition-all duration-200 ease-out motion-reduce:transition-none active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100 rounded-full bg-brand-600 px-6 py-2.5 font-semibold text-white shadow-md shadow-brand-600/25 hover:-translate-y-px hover:bg-brand-700 hover:shadow-lg hover:shadow-brand-600/30 disabled:bg-brand-600 disabled:opacity-60 dark:bg-brand-500 dark:shadow-brand-500/20 dark:hover:bg-brand-400";
export const secondaryButtonCls =
  "inline-flex min-h-11 items-center justify-center gap-2 transition-all duration-200 ease-out motion-reduce:transition-none active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100 rounded-full border border-zinc-300 bg-white px-6 py-2.5 font-semibold text-zinc-800 shadow-sm hover:-translate-y-px hover:border-brand-300 hover:bg-brand-50 hover:shadow-md disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-brand-700 dark:hover:bg-zinc-800";
export const dangerButtonCls =
  "inline-flex min-h-11 items-center justify-center gap-2 transition-all duration-200 ease-out motion-reduce:transition-none active:scale-[0.98] motion-reduce:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:shadow-none disabled:active:scale-100 rounded-full bg-red-700 px-6 py-2.5 font-semibold text-white shadow-md shadow-red-700/20 hover:-translate-y-px hover:bg-red-800 hover:shadow-lg disabled:opacity-60";
export const linkCls = "text-sm text-brand-700 underline underline-offset-2 dark:text-brand-400";

export function ErrorText({ lang, error }: { lang: Lang; error: MsgKey | null | undefined }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {t(lang, error)}
    </p>
  );
}

/**
 * Page frame. `nav` = a signed-in student page: the menu comes from the (student) layout, so here we only leave room
 * for it (bottom bar on phones, side bar on laptops). Pages without it (sign-in, consent, privacy, unsubscribe,
 * onboarding, the test player) stay a simple single column with the app name on top.
 */
export function Shell(props: { children: React.ReactNode; title: string; lang: Lang; langHref?: string; wide?: boolean; nav?: boolean }) {
  const { children, title, lang, langHref, wide, nav } = props;
  return (
    <main className={`page-in mx-auto flex w-full ${wide ? "max-w-3xl" : "max-w-xl"} flex-1 flex-col gap-6 px-4 ${nav ? "pb-28 pt-5 md:mx-0 md:max-w-4xl md:px-10 md:pb-12 md:pt-10 lg:px-14" : "py-10"}`}>
      {!nav && (
        <header className="flex items-center justify-between gap-4">
          <Link href="/" aria-label={t(lang, "appName")} className="inline-flex min-h-11 items-center">
            <Logo size="sm" />
          </Link>
          {langHref && (
            <Link href={langHref} className={`${linkCls} inline-flex min-h-11 items-center`}>
              {t(lang, "switchLang")}
            </Link>
          )}
        </header>
      )}
      <h1 className="text-2xl font-bold leading-tight tracking-tight text-brand-950 md:text-3xl dark:text-white">{title}</h1>
      {children}
    </main>
  );
}

/** Grey placeholder in the shape of a page (title, a card, tiles) shown while a student page loads. */
export function PageSkeleton() {
  const bar = "rounded-lg bg-zinc-200/80 dark:bg-zinc-800";
  return (
    <main aria-busy="true" className="mx-auto flex w-full max-w-xl flex-1 animate-pulse flex-col gap-6 px-4 pb-28 pt-5 md:mx-0 md:max-w-4xl md:px-10 md:pb-12 md:pt-10 lg:px-14">
      <div className={`h-8 w-2/3 ${bar}`} />
      <div className={`h-36 ${bar}`} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`h-20 ${bar}`} />
        ))}
      </div>
    </main>
  );
}

/** A summary tile on the dashboard / progress pages: label, big value, one line of detail; the whole tile is a link. */
export function Tile(props: { href: string; label: string; value: string; detail?: string; tone?: "default" | "good" | "warn" }) {
  const tone =
    props.tone === "good"
      ? "border-brand-200 bg-brand-50/60 dark:border-brand-900 dark:bg-brand-950/30"
      : props.tone === "warn"
        ? "border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30"
        : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900";
  return (
    <Link href={props.href} className={`flex flex-col gap-1 rounded-2xl border p-4 shadow-[0_1px_2px_rgba(14,20,64,0.04)] transition-colors hover:border-brand-400 focus-visible:outline-2 focus-visible:outline-brand-600 ${tone}`}>
      <span className="text-xs text-zinc-600 dark:text-zinc-400">{props.label}</span>
      <span className="text-xl font-bold tabular-nums">{props.value}</span>
      {props.detail && <span className="text-xs text-zinc-500 dark:text-zinc-400">{props.detail}</span>}
    </Link>
  );
}

export function Loading() {
  return <PageSkeleton />;
}

/** Background for an NCERT line by the student's mastery status (reading pages). */
export const STATUS_CLS: Record<LineStatus, string> = {
  mastered: "bg-emerald-100 dark:bg-emerald-900/40",
  practised: "bg-amber-100 dark:bg-amber-900/40",
  fading: "bg-orange-200 dark:bg-orange-900/50",
  unseen: "",
};

const LEGEND: Record<LineStatus, MsgKey> = {
  mastered: "legendMastered",
  practised: "legendPractised",
  fading: "legendFading",
  unseen: "legendUnseen",
};

export function StatusLegend({ lang, children }: { lang: Lang; children?: React.ReactNode }) {
  return (
    <ul className="flex flex-wrap gap-3 text-xs">
      {(Object.keys(LEGEND) as LineStatus[]).map((s) => (
        <li key={s} className="flex items-center gap-1">
          <span className={`inline-block h-3 w-5 rounded border border-zinc-300 dark:border-zinc-700 ${STATUS_CLS[s]}`} />
          {t(lang, LEGEND[s])}
        </li>
      ))}
      {children}
    </ul>
  );
}
