"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t, type Lang, type MsgKey } from "@/lib/i18n";

/**
 * Student navigation: a bottom tab bar on phones, a side bar on wider screens. Five places, each with one job:
 * Today (what to do now), Practice (tests), Mock (weekly all-India mock), Progress (how am I doing), NCERT (read,
 * search, revise lines).
 */
const ITEMS: { href: string; label: MsgKey; match: string[]; icon: React.ReactNode }[] = [
  {
    href: "/today",
    label: "navToday",
    match: ["/today"],
    icon: (
      <path d="M12 3v2m0 14v2M5 12H3m18 0h-2M6.3 6.3 4.9 4.9m14.2 14.2-1.4-1.4M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z" />
    ),
  },
  {
    href: "/tests",
    label: "navPractice",
    match: ["/tests", "/attempts"],
    icon: <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />,
  },
  {
    href: "/mock",
    label: "navMock",
    match: ["/mock"],
    icon: <path d="M8 21h8m-4-4v4m-5-17h10v5a5 5 0 0 1-10 0V4Zm10 1h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" />,
  },
  {
    href: "/progress",
    label: "navProgress",
    match: ["/progress", "/predict", "/coverage", "/plan"],
    icon: <path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />,
  },
  {
    href: "/ncert",
    label: "navNcert",
    match: ["/ncert", "/cards"],
    icon: <path d="M12 6.5C10.5 5 8 4.5 4 4.5v14c4 0 6.5.5 8 2m0-14c1.5-1.5 4-2 8-2v14c-4 0-6.5.5-8 2m0-14v14" />,
  },
];

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

export function AppNav({ lang }: { lang: Lang }) {
  const path = usePathname() ?? "";
  const active = (m: string[]) => m.some((p) => path === p || path.startsWith(`${p}/`));
  return (
    <>
      {/* phones: bottom tab bar */}
      <nav
        aria-label={t(lang, "navMenu")}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {ITEMS.map((it) => {
            const on = active(it.match);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={on ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                    on ? "text-emerald-700 dark:text-emerald-400" : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  <Icon>{it.icon}</Icon>
                  {t(lang, it.label)}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* wider screens: side bar */}
      <nav
        aria-label={t(lang, "navMenu")}
        className="fixed inset-y-0 left-0 z-30 hidden w-52 flex-col gap-1 border-r border-zinc-200 bg-white px-3 py-6 md:flex dark:border-zinc-800 dark:bg-zinc-950"
      >
        <Link href="/today" className="mb-6 px-3 text-base font-bold text-emerald-800 dark:text-emerald-400">
          {t(lang, "appName")}
        </Link>
        {ITEMS.map((it) => {
          const on = active(it.match);
          return (
            <Link
              key={it.href}
              href={it.href}
              aria-current={on ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                on
                  ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                  : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
              }`}
            >
              <Icon>{it.icon}</Icon>
              {t(lang, it.label)}
            </Link>
          );
        })}
        <Link
          href="/profile"
          aria-current={active(["/profile"]) ? "page" : undefined}
          className={`mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
            active(["/profile"]) ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
          }`}
        >
          <Icon>
            <path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0" />
          </Icon>
          {t(lang, "navProfile")}
        </Link>
      </nav>
    </>
  );
}
