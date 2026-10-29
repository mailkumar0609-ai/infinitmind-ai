"use client";

import Link from "next/link";
import { LogoMark } from "./Logo";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { t, type Lang, type MsgKey } from "@/lib/i18n";

/**
 * Student navigation (rendered once by the (student) layout): a bottom tab bar on phones, a side bar on wider screens. Five places, each with one job:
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
    match: ["/tests", "/attempts", "/mock"],
    icon: <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />,
  },
  {
    href: "/ask",
    label: "navAsk",
    match: ["/ask"],
    icon: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Zm-11-2.2a2.2 2.2 0 1 1 3.1 2c-.7.3-1.1.9-1.1 1.6v.3m0 2.6v.1" />,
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

function Icon({ children, className = "h-6 w-6" }: { children: React.ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
}

const PROFILE_ICON = <path d="M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 8 0 0 1 16 0" />;

/** Label, or a grey bar of the same height while the student's language is still loading (no English flash). */
function Label({ lang, k }: { lang: Lang | null; k: MsgKey }) {
  return lang ? <>{t(lang, k)}</> : <span className="inline-block h-3 w-10 rounded bg-zinc-200 dark:bg-zinc-800" />;
}

/**
 * `lang` null = first paint before the profile is read. A tapped item lights up at once and a thin bar runs along the
 * top until the new page arrives, so a tap never feels ignored on a slow phone connection.
 */
export function AppNav({ lang }: { lang: Lang }) {
  return <NavBody lang={lang} path={usePathname() ?? ""} />;
}

/** First paint, before the student's language is known: same layout, nothing highlighted (reads no request data). */
export function NavPlaceholder() {
  return <NavBody lang={null} path="" />;
}

function NavBody({ lang, path }: { lang: Lang | null; path: string }) {
  // Remember which item was tapped and on which page; once the path changes the tap is "done" — no effect needed.
  const [tap, setTap] = useState<{ href: string; from: string } | null>(null);
  const pendingHref = tap && tap.from === path ? tap.href : null;
  const current = (it: { href: string; match: string[] }) => (pendingHref ? pendingHref === it.href : it.match.some((p) => isAt(path, p)));
  const onTap = (href: string) => (e: React.MouseEvent) => {
    // a new-tab click (Ctrl/⌘/Shift/middle button) does not navigate this tab
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || path === href) return;
    setTap({ href, from: path });
  };
  const navLabel = lang ? t(lang, "navMenu") : undefined;
  const profileOn = pendingHref ? pendingHref === "/profile" : isAt(path, "/profile");

  return (
    <>
      {/* thin progress bar while a tapped page loads */}
      <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden ${pendingHref ? "opacity-100" : "opacity-0"} transition-opacity`}>
        <div className="nav-progress h-full w-1/3 bg-brand-600" />
      </div>

      {/* phones: top bar with the app name and profile */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-zinc-200/70 bg-[#f7f8f7]/90 px-4 py-2.5 backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/90">
        <Link href="/today" onClick={onTap("/today")} className="flex items-center gap-2 text-base font-bold text-[#0E1440] dark:text-white">
          <LogoMark className="h-5 w-10" />
          {lang ? t(lang, "appName") : "InfiniteMind AI"}
        </Link>
        <Link
          href="/profile"
          onClick={onTap("/profile")}
          aria-label={lang ? t(lang, "navProfile") : undefined}
          aria-current={profileOn ? "page" : undefined}
          className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
            profileOn ? "border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300" : "border-zinc-300 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
          }`}
        >
          <Icon className="h-5 w-5">{PROFILE_ICON}</Icon>
        </Link>
      </header>

      {/* phones: bottom tab bar */}
      <nav
        aria-label={navLabel}
        className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden dark:border-zinc-800 dark:bg-zinc-950/95"
      >
        <ul className="mx-auto grid max-w-md grid-cols-5">
          {ITEMS.map((it) => {
            const on = current(it);
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  onClick={onTap(it.href)}
                  aria-current={on ? "page" : undefined}
                  className={`flex select-none flex-col items-center gap-1 pb-2 pt-1.5 text-[11px] font-medium transition-colors active:scale-95 ${
                    on ? "text-brand-700 dark:text-brand-400" : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  <span className={`flex h-7 w-14 items-center justify-center rounded-full transition-colors ${on ? "bg-brand-100 dark:bg-brand-950/70" : ""}`}>
                    <Icon className="h-5 w-5">{it.icon}</Icon>
                  </span>
                  <Label lang={lang} k={it.label} />
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* laptops: side bar */}
      <nav
        aria-label={navLabel}
        className="fixed inset-y-0 left-0 z-30 hidden w-52 flex-col gap-1 border-r border-zinc-200 bg-white px-3 py-6 md:flex dark:border-zinc-800 dark:bg-zinc-950"
      >
        <Link href="/today" onClick={onTap("/today")} className="mb-6 flex items-center gap-2 px-3 text-base font-bold text-[#0E1440] dark:text-white">
          <LogoMark className="h-5 w-10" />
          {lang ? t(lang, "appName") : "InfiniteMind AI"}
        </Link>
        {ITEMS.map((it) => (
          <SideLink key={it.href} href={it.href} on={current(it)} onClick={onTap(it.href)} icon={it.icon}>
            <Label lang={lang} k={it.label} />
          </SideLink>
        ))}
        <div className="mt-auto">
          <SideLink href="/profile" on={profileOn} onClick={onTap("/profile")} icon={PROFILE_ICON}>
            <Label lang={lang} k="navProfile" />
          </SideLink>
        </div>
      </nav>
    </>
  );
}

function SideLink(props: { href: string; on: boolean; onClick: (e: React.MouseEvent) => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={props.href}
      onClick={props.onClick}
      aria-current={props.on ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        props.on ? "bg-brand-50 text-brand-800 dark:bg-brand-950/50 dark:text-brand-300" : "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-900"
      }`}
    >
      <Icon>{props.icon}</Icon>
      {props.children}
    </Link>
  );
}

function isAt(path: string, p: string) {
  return path === p || path.startsWith(`${p}/`);
}
