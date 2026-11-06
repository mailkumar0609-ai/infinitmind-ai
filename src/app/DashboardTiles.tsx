import type { DashboardStats } from "@/lib/agent/dashboard";
import { t, tf, type Lang } from "@/lib/i18n";
import { Tile } from "@/app/ui";

/** The numbers a student checks every day, each tile opening the page with the detail. */
export function DashboardTiles({ lang, streak, stats }: { lang: Lang; streak?: number; stats: DashboardStats | null }) {
  if (!stats) return null;
  const pct = Math.round(stats.highYieldShare * 100);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 sm:[&>*:last-child:nth-child(odd)]:col-span-1">
      {streak !== undefined && <Tile href="/today" label={t(lang, "tileStreak")} value={streak === 1 ? t(lang, "tileDay1") : tf(lang, "tileDays", { n: streak })} tone={streak > 0 ? "good" : "default"} />}
      <Tile
        href="/predict"
        label={t(lang, "tilePredicted")}
        value={stats.prediction ? `${stats.prediction.low}–${stats.prediction.high}` : "—"}
        detail={stats.prediction ? `/ ${stats.prediction.max}` : tf(lang, "tilePredictedNeed", { n: stats.questionsToPrediction })}
      />
      <Tile
        href="/coverage"
        label={t(lang, "tileCoverage")}
        value={`${pct}%`}
        detail={`${stats.highYieldMastered} / ${stats.highYieldTotal}`}
        tone={pct >= 80 ? "good" : "default"}
      />
      <Tile
        href="/mock"
        label={t(lang, "tileMock")}
        value={stats.mock.taken && stats.mock.rank ? tf(lang, "tileMockRank", { r: stats.mock.rank, n: stats.mock.participants ?? 0 }) : t(lang, "tileMockNotTaken")}
        tone={stats.mock.taken ? "good" : "warn"}
      />
      <Tile href="/cards" label={t(lang, "tileCards")} value={String(stats.cardsDue)} tone={stats.cardsDue > 0 ? "warn" : "good"} />
    </div>
  );
}
