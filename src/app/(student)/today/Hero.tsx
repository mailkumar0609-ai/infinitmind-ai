import Link from "next/link";
import { LogoMark } from "@/app/Logo";
import { buttonCls } from "@/app/ui";
import { startDiagnostic } from "@/app/(student)/tests/actions";
import { t, tf, type Lang, type MsgKey } from "@/lib/i18n";
import type { DashboardStats } from "@/lib/agent/dashboard";
import { RankLine } from "@/app/RankEstimate";

/** India hour → greeting key. */
function greetingKey(now: Date): MsgKey {
  const h = new Date(now.getTime() + 5.5 * 3_600_000).getUTCHours();
  return h < 12 ? "greetMorning" : h < 17 ? "greetAfternoon" : "greetEvening";
}

/** First thing a student sees after signing in: who they are, how long to NEET, and what the app knows about them. */
export function TodayHero(props: { lang: Lang; name: string; daysToExam: number; examYear: number; stats: DashboardStats | null; now: Date; quiet?: boolean }) {
  const { lang, name, daysToExam, examYear, stats, now, quiet } = props;
  const first = name.trim().split(/\s+/)[0] ?? "";
  return (
    <section className="relative overflow-hidden rounded-3xl bg-[#0E1440] p-6 text-white shadow-[0_8px_30px_rgba(14,20,64,0.18)] md:p-8">
      <LogoMark className="pointer-events-none absolute -right-10 -top-6 h-40 w-80 opacity-15" simple />
      <p className="relative text-sm font-medium text-[#B9C1E6]">{tf(lang, greetingKey(now), { name: first })}</p>
      <div className="relative mt-3 flex items-end gap-3">
        <span className="text-6xl font-bold leading-none tracking-tight md:text-7xl">{daysToExam}</span>
        <span className="pb-1.5 text-base font-semibold leading-tight text-[#B9C1E6]">{tf(lang, "daysToNeet", { year: examYear })}</span>
      </div>
      <p className="relative mt-1 text-xs text-[#B9C1E6]">{t(lang, "examDateTentative")}</p>
      {stats?.prediction ? (
        <div className="relative mt-5">
          <p className="text-sm text-[#B9C1E6]">{t(lang, "heroScoreLabel")}</p>
          <p className="whitespace-nowrap text-3xl font-bold tracking-tight">
            {stats.prediction.low}–{stats.prediction.high}
            <span className="ml-1.5 text-base font-semibold text-[#B9C1E6]">/ {stats.prediction.max}</span>
          </p>
          {stats.prediction.max === 720 && <RankLine lang={lang} low={stats.prediction.low} high={stats.prediction.high} tone="dark" />}
        </div>
      ) : quiet ? null : (
        <p className="relative mt-4 max-w-md text-base leading-relaxed">{tf(lang, "heroPredictSoon", { n: stats?.questionsToPrediction ?? 0 })}</p>
      )}
      {/* While the plan card shows, it explains the next step; the banner stays short. */}
      {!quiet && <p className="relative mt-1 text-sm text-[#B9C1E6]">{t(lang, "heroTagline")}</p>}
    </section>
  );
}

const QUICK: { href: string; title: MsgKey; help: MsgKey; icon: React.ReactNode }[] = [
  {
    href: "/ask",
    title: "quickAsk",
    help: "quickAskHelp",
    icon: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Zm-11-2.2a2.2 2.2 0 1 1 3.1 2c-.7.3-1.1.9-1.1 1.6v.3m0 2.6v.1" />,
  },
  {
    href: "/tests",
    title: "quickPractice",
    help: "quickPracticeHelp",
    icon: <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />,
  },
  {
    href: "/ncert/first",
    title: "quickRead",
    help: "quickReadHelp",
    icon: <path d="M12 6.5C10.5 5.3 8.4 4.5 6 4.5c-1.1 0-2.1.2-3 .5v14c.9-.3 1.9-.5 3-.5 2.4 0 4.5.8 6 2m0-14c1.5-1.2 3.6-2 6-2 1.1 0 2.1.2 3 .5v14c-.9-.3-1.9-.5-3-.5-2.4 0-4.5.8-6 2m0-14v14" />,
  },
];

/** Three things the AI partner does, one tap each. */
export function QuickActions({ lang }: { lang: Lang }) {
  return (
    <section className="flex flex-col gap-3" aria-label={t(lang, "quickTitle")}>
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "quickTitle")}</h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {QUICK.map((q) => (
          <li key={q.href}>
            <Link
              href={q.href}
              className="flex h-full items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-[0_1px_3px_rgba(14,20,64,0.06)] transition-colors hover:border-brand-300 sm:flex-col dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-brand-700"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-300">
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {q.icon}
                </svg>
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="font-semibold text-brand-950 dark:text-white">{t(lang, q.title)}</span>
                <span className="text-sm leading-snug text-zinc-600 dark:text-zinc-400">{t(lang, q.help)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where the most marks can still be gained (from the score predictor), top three chapters. */
export function MarksToGain({ lang, gains }: { lang: Lang; gains: DashboardStats["gains"] }) {
  const top = gains.filter((g) => g.marks >= 1).slice(0, 3);
  if (top.length === 0) return null;
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white p-5 shadow-[0_1px_3px_rgba(14,20,64,0.06)] dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold text-brand-950 dark:text-white">{t(lang, "gainsTitle")}</h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{t(lang, "gainsHelp")}</p>
      </div>
      <ul className="flex flex-col divide-y divide-zinc-100 dark:divide-zinc-800">
        {top.map((g) => (
          <li key={g.chapterId} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 truncate">{g.name}</span>
            <span className="shrink-0 rounded-full bg-[#14B89A]/10 px-2.5 py-1 text-sm font-semibold text-[#0E8C75] dark:text-[#3FE0C0]">
              {tf(lang, "gainLine", { m: Math.round(g.marks) })}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** First-day card: a 40-minute diagnostic that shows where to start. Shown until the score prediction is ready. */
export function DiagnosticCard({ lang }: { lang: Lang }) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "diagTitle")}</h2>
      <p className="text-sm text-zinc-700 dark:text-zinc-300">{t(lang, "diagHelp")}</p>
      <form action={startDiagnostic}>
        <button type="submit" className={buttonCls}>
          {t(lang, "diagStart")}
        </button>
      </form>
    </section>
  );
}
