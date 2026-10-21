/** Small shared UI pieces for the student pages (Tailwind). */
import Link from "next/link";
import { t, type Lang, type MsgKey } from "@/lib/i18n";
import type { LineStatus } from "@/lib/lines";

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
 * Page frame. `nav` = a signed-in student page: the menu comes from the (student) layout, so here we only leave room
 * for it (bottom bar on phones, side bar on laptops). Pages without it (sign-in, consent, privacy, unsubscribe,
 * onboarding, the test player) stay a simple single column with the app name on top.
 */
export function Shell(props: { children: React.ReactNode; title: string; lang: Lang; langHref?: string; wide?: boolean; nav?: boolean }) {
  const { children, title, lang, langHref, wide, nav } = props;
  return (
    <main className={`page-in mx-auto flex w-full ${wide ? "max-w-3xl" : "max-w-xl"} flex-1 flex-col gap-6 px-4 ${nav ? "pb-28 pt-5 md:pb-12 md:pt-10" : "py-10"}`}>
      {!nav && (
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="text-base font-bold text-emerald-800 dark:text-emerald-400">
            {t(lang, "appName")}
          </Link>
          {langHref && (
            <Link href={langHref} className={linkCls}>
              {t(lang, "switchLang")}
            </Link>
          )}
        </header>
      )}
      <h1 className="text-2xl font-bold leading-tight">{title}</h1>
      {children}
    </main>
  );
}

/** Grey placeholder in the shape of a page (title, a card, tiles) shown while a student page loads. */
export function PageSkeleton() {
  const bar = "rounded-lg bg-zinc-200/80 dark:bg-zinc-800";
  return (
    <main aria-busy="true" className="mx-auto flex w-full max-w-xl flex-1 animate-pulse flex-col gap-6 px-4 pb-28 pt-5 md:pb-12 md:pt-10">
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
