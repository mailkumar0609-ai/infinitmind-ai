import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getProfile, getSessionUser } from "@/lib/auth/dal";
import { t } from "@/lib/i18n";
import { READ_FOR_NINETY } from "@/lib/lines";
import { SOCIAL_LINKS } from "@/config/legal";
import { Logo, LogoMark } from "./Logo";

/** What a visitor gets, in plain words (each line is a real feature of the app today). */
const FEATURES: { title: string; hi: string; text: string; icon: React.ReactNode }[] = [
  {
    title: "Real NEET papers, 1988–2026",
    hi: "असली NEET प्रश्नपत्र",
    text: "Physics, Chemistry, Botany and Zoology, marked the NTA way: +4 right, −1 wrong.",
    icon: <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />,
  },
  {
    title: "Every doubt answered from NCERT",
    hi: "हर डाउट का जवाब",
    text: "Ask in English or Hindi. The answer shows the NCERT lines it comes from.",
    icon: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Zm-11-2.2a2.2 2.2 0 1 1 3.1 2c-.7.3-1.1.9-1.1 1.6v.3m0 2.6v.1" />,
  },
  {
    title: "A plan to exam day",
    hi: "परीक्षा तक की योजना",
    text: "For Class 11, Class 12 or a drop year: what to study this week, and when to take a mock.",
    icon: <path d="M8 3v3m8-3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm4 9 2 2 4-4" />,
  },
  {
    title: "Weekly all-India mock with rank",
    hi: "हर हफ़्ते ऑल-इंडिया मॉक",
    text: "A full 180-question paper every week, and the high-probability topics to revise first.",
    icon: <path d="M4 20V10m6 10V4m6 16v-7m4 7H3" />,
  },
];

const ICON_IG = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" /></svg>
);
const ICON_X = (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor"><path d="M18.2 2.25h3.4l-7.4 8.5 8.7 11.5h-6.8l-5.3-7-6.1 7H1.4l7.9-9.1L1 2.25h7l4.8 6.4 5.4-6.4Zm-1.2 18h1.9L7.1 4.2H5.1l11.9 16.05Z" /></svg>
);

export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-white dark:bg-zinc-950">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-12 px-5 pb-16 pt-8 md:gap-16 md:px-8 md:pt-12">
        <header className="flex items-center justify-between">
          <Logo size="md" />
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-full px-4 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-950/60">
            {t("en", "signIn")}
          </Link>
        </header>

        <section className="flex flex-col items-center gap-6 text-center">
          <LogoMark className="h-28 w-56 md:h-36 md:w-72" />
          <p className="text-sm font-semibold text-brand-700 dark:text-brand-300">Learn without limits</p>
          <h1 className="max-w-3xl text-[2rem] font-bold leading-[1.15] tracking-tight text-brand-950 md:text-5xl dark:text-white">
            Your AI study partner for NEET
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-zinc-600 md:text-lg dark:text-zinc-400">
            Practise real past papers, get every doubt answered from NCERT, and follow a plan made for your class, all in
            English and Hindi.
          </p>
          <Suspense fallback={<div className="h-12" />}>
            <Account />
          </Suspense>
          <p className="text-sm text-zinc-500">Free to start · Sign in with your email, no password</p>
        </section>

        <nav aria-label="Follow us" className="flex flex-wrap items-center justify-center gap-4 text-sm font-semibold text-brand-800 dark:text-brand-200">
          <span>Follow us</span>
          {SOCIAL_LINKS.map((l) => (
            <a key={l.name} href={l.url} target="_blank" rel="noopener noreferrer" aria-label={`InfiniteMind AI on ${l.name}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-200 px-4 hover:bg-brand-50 dark:border-brand-800 dark:hover:bg-brand-950/60">
              {l.name === "X" ? ICON_X : ICON_IG}
              {l.name}
            </a>
          ))}
        </nav>

        <section aria-labelledby="ninety-title" className="flex flex-col gap-5 rounded-3xl bg-brand-950 px-6 py-8 text-white md:px-10 md:py-10">
          <div className="flex flex-col gap-2">
            <h2 id="ninety-title" className="max-w-2xl text-2xl font-bold leading-tight tracking-tight md:text-3xl">
              Read the AI way. Meet 9 in 10 NEET questions sooner.
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-brand-100 md:text-base">
              Most students read the syllabus front to back. Our AI works out a different order, line by line. Students who
              read three-quarters of the syllabus the AI way would have met about 9 in 10 recent NEET questions. In any other
              order, about 3 in 4.
            </p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3">
            {([["Physics", READ_FOR_NINETY.held.physics], ["Chemistry", READ_FOR_NINETY.held.chemistry], ["Biology", READ_FOR_NINETY.held.biology]] as const).map(([name, v]) => (
              <li key={name} className="rounded-2xl bg-white/10 px-5 py-4">
                <p className="text-sm text-brand-100">{name}</p>
                <p className="text-3xl font-bold tabular-nums">{v}%</p>
                <p className="text-xs text-brand-200">of recent questions met</p>
              </li>
            ))}
          </ul>
          <p className="text-sm font-semibold text-white">The order is inside the app, chapter by chapter.</p>
          <p className="max-w-2xl text-xs leading-relaxed text-brand-200">
            Past result, not a promise: measured on the NEET 2022–2026 papers, each year worked out only from earlier papers.
            These are high-probability topics, not questions that will come. Results depend on each student; no marks, rank or
            seat is guaranteed. Independent app, not affiliated with NTA.{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-white">
              How we measured
            </Link>
          </p>
        </section>

        <ul className="grid gap-4 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <li key={f.title} className="flex gap-4 rounded-2xl border border-zinc-200 p-5 dark:border-zinc-800">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {f.icon}
                </svg>
              </span>
              <span className="flex flex-col gap-1">
                <span className="font-semibold text-brand-950 dark:text-white">{f.title}</span>
                <span className="text-sm text-zinc-500">{f.hi}</span>
                <span className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{f.text}</span>
              </span>
            </li>
          ))}
        </ul>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-6 text-sm text-zinc-500 dark:border-zinc-800">
          <span>© InfiniteMind AI</span>
          <span className="flex flex-wrap gap-x-5">
            {[["/topics", "Chapters"], ["/terms", "Terms"], ["/privacy", "Privacy"], ["/refund", "Refunds"], ["/contact", "Contact"]].map(([href, label]) => (
              <Link key={href} href={href} className="inline-flex min-h-11 items-center hover:text-brand-700 dark:hover:text-brand-300">
                {label}
              </Link>
            ))}
          </span>
        </footer>
      </div>
    </main>
  );
}

async function Account() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const user = configured ? await getSessionUser() : null;
  if (!user) {
    return (
      <Link
        href="/login"
        className="inline-flex min-h-12 items-center rounded-full bg-brand-600 px-7 text-base font-semibold text-white shadow-sm hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-400"
      >
        {t("en", "signIn")} · {t("hi", "signIn")}
      </Link>
    );
  }
  const profile = await getProfile();
  // Signed-in students land on their dashboard; the welcome page is for visitors.
  redirect(profile?.onboarded ? "/today" : "/onboarding");
}
