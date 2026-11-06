"use client";

import Link from "next/link";
import { t, tf, type Lang } from "@/lib/i18n";
import {
  startMistakeRevision,
  startWeakPractice,
} from "@/app/(student)/tests/actions";

const I = (d: string) => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden
    className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-300"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);
const ICON = {
  redo: I("M3 12a9 9 0 1 0 3-6.7M3 4v5h5"),
  target: I(
    "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 3.5a.5.5 0 1 0 0 1",
  ),
  coach: I(
    "M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z",
  ),
  book: I("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zm0 0v16"),
  grid: I("M4 4h7v7H4zm9 0h7v7h-7zM4 13h7v7H4zm9 0h7v7h-7z"),
};

// Phones: a 2-column grid of equal buttons (nothing cut off at the screen edge, long Hindi labels wrap).
// Wider screens: one wrapping row of pills sized to their labels.
const chip =
  "flex h-full w-full min-h-11 items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3 py-2 text-left text-sm font-medium leading-snug text-brand-950 transition-colors hover:border-brand-400 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:w-auto sm:rounded-full sm:px-4 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800";
const item = "flex";
const form = "flex w-full sm:w-auto";

/** Tools in reach at the top of Today, so nothing useful hides at the bottom. */
export function ToolsRow({
  lang,
  mistakesDue,
  hasWeak,
}: {
  lang: Lang;
  mistakesDue: number;
  hasWeak: boolean;
}) {
  const openMore = () => {
    const d = document.getElementById(
      "more-tools",
    ) as HTMLDetailsElement | null;
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <nav aria-label={t(lang, "toolsTitle")}>
      <ul className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>li:last-child:nth-child(odd)]:col-span-2">
        {mistakesDue > 0 && (
          <li className={item}>
            <form action={startMistakeRevision} className={form}>
              <button type="submit" className={chip}>
                {ICON.redo}
                {tf(lang, "toolMistakes", { n: mistakesDue })}
              </button>
            </form>
          </li>
        )}
        {hasWeak && (
          <li className={item}>
            <form action={startWeakPractice} className={form}>
              <button type="submit" className={chip}>
                {ICON.target}
                {t(lang, "toolWeak")}
              </button>
            </form>
          </li>
        )}
        <li className={item}>
          <button type="button" onClick={openMore} className={chip}>
            {ICON.coach}
            {t(lang, "toolCoach")}
          </button>
        </li>
        <li className={item}>
          <Link href="/notebook" className={chip}>
            {ICON.book}
            {t(lang, "toolNotebook")}
          </Link>
        </li>
        <li className={item}>
          <button type="button" onClick={openMore} className={chip}>
            {ICON.grid}
            {t(lang, "toolAll")}
          </button>
        </li>
      </ul>
    </nav>
  );
}
