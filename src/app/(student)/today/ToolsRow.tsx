"use client";

import Link from "next/link";
import { t, tf, type Lang } from "@/lib/i18n";
import { startMistakeRevision, startWeakPractice } from "@/app/(student)/tests/actions";

const chip =
  "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-full border border-zinc-300 bg-white px-4 text-sm font-medium text-brand-950 hover:border-brand-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white";

/** Tools in reach at the top of Today (a sideways-scrolling row), so nothing useful hides at the bottom. */
export function ToolsRow({ lang, mistakesDue, hasWeak }: { lang: Lang; mistakesDue: number; hasWeak: boolean }) {
  const openMore = () => {
    const d = document.getElementById("more-tools") as HTMLDetailsElement | null;
    if (!d) return;
    d.open = true;
    d.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <nav aria-label={t(lang, "toolsTitle")} className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none]">
      <ul className="flex w-max gap-2 pb-1">
        {mistakesDue > 0 && (
          <li>
            <form action={startMistakeRevision}>
              <button type="submit" className={chip}>
                {tf(lang, "toolMistakes", { n: mistakesDue })}
              </button>
            </form>
          </li>
        )}
        {hasWeak && (
          <li>
            <form action={startWeakPractice}>
              <button type="submit" className={chip}>
                {t(lang, "toolWeak")}
              </button>
            </form>
          </li>
        )}
        <li>
          <button type="button" onClick={openMore} className={chip}>
            {t(lang, "toolCoach")}
          </button>
        </li>
        <li>
          <Link href="/notebook" className={chip}>
            {t(lang, "toolNotebook")}
          </Link>
        </li>
        <li>
          <button type="button" onClick={openMore} className={chip}>
            {t(lang, "toolAll")}
          </button>
        </li>
      </ul>
    </nav>
  );
}
