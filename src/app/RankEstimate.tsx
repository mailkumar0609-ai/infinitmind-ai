import Link from "next/link";
import { tf, t, type Lang } from "@/lib/i18n";
import { rankRange } from "@/lib/rank/estimate";
import { LOWEST_QUALIFYING, RANK_YEAR } from "@/config/neetRank";

const fmt = (n: number) => n.toLocaleString("en-IN");

/** Rank estimate for a score range out of 720. Always a range, always labelled an estimate. */
export function RankLine({ lang, low, high, tone = "light" }: { lang: Lang; low: number; high: number; tone?: "light" | "dark" }) {
  const r = rankRange(low, high);
  const muted = tone === "dark" ? "text-[#B9C1E6]" : "text-zinc-600 dark:text-zinc-400";
  if (!r) return <p className={`text-sm ${muted}`}>{tf(lang, "rankBelow", { min: LOWEST_QUALIFYING, year: RANK_YEAR })}</p>;
  return (
    <p className={`text-sm ${muted}`}>
      {r.worst === null
        ? tf(lang, "rankLineOpen", { best: fmt(r.best), year: RANK_YEAR })
        : tf(lang, "rankLine", { best: fmt(r.best), worst: fmt(r.worst), year: RANK_YEAR })}
    </p>
  );
}

/** Card on a full-paper report: the score ± 10 marks as an approximate rank, plus a link to colleges. */
export function RankCard({ lang, score }: { lang: Lang; score: number }) {
  const r = rankRange(score - 10, score + 10);
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-brand-200 bg-brand-50 p-5 dark:border-brand-800 dark:bg-brand-950/40">
      <h2 className="text-lg font-semibold text-brand-950 dark:text-white">{t(lang, "rankTitle")}</h2>
      <RankLine lang={lang} low={score - 10} high={score + 10} />
      <p className="text-xs text-zinc-500">{tf(lang, "rankNote", { year: RANK_YEAR })}</p>
      {r?.worst != null && (
        <Link href={`/colleges?rank=${r.worst}`} className="self-start text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300">
          {t(lang, "rankColleges")} →
        </Link>
      )}
    </section>
  );
}
