import { rankFromMarks } from "@/lib/admissions/jeeRank";
import { rankRange, roundRank } from "@/lib/rank/estimate";
import { t, tf, type Lang } from "@/lib/i18n";
import type { ExamId } from "@/config/neetPattern";

/** Below this many students a place in the mock says little about the whole country, so the official figures come first. */
export const PLACE_MIN = 100;
/** Exam-day luck in one mock: about this many marks either way on the full paper. */
const LUCK: Record<"neet" | "jee", number> = { neet: 40, jee: 20 };
const fmt = (n: number) => n.toLocaleString("en-IN");

interface Props {
  lang: Lang;
  exam: ExamId;
  rank: { score: number; maxScore: number; rank: number; participants: number; percentile: number };
}

/** All-India rank range for a mock score from last year's official results, or null when the score is too low for a figure. */
export function mockRankRange(exam: ExamId, score: number, maxScore: number): { best: number; worst: number | null } | null {
  if (exam === "neet") {
    const full = (score / maxScore) * 720;
    return rankRange(Math.max(0, full - LUCK.neet), Math.min(720, full + LUCK.neet));
  }
  const full = (score / maxScore) * 300;
  const r = rankFromMarks(full - LUCK.jee, Math.min(300, full + LUCK.jee));
  return r && { best: roundRank(r.best), worst: roundRank(r.worst) };
}

/** Result of the weekly mock: a place among the students once enough have taken it; until then the official figures. */
export function MockPlace({ lang, exam, rank }: Props) {
  const r = mockRankRange(exam, rank.score, rank.maxScore);
  const many = rank.participants >= PLACE_MIN;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-lg font-semibold tabular-nums">{tf(lang, "mockScore", { s: rank.score, m: rank.maxScore })}</p>
      {many && (
        <p className="flex flex-wrap gap-x-6 gap-y-1 text-lg font-semibold tabular-nums">
          <span>{tf(lang, "mockRank", { r: rank.rank, n: rank.participants })}</span>
          <span>{tf(lang, "mockPercentile", { p: rank.percentile.toFixed(1) })}</span>
        </p>
      )}
      <p className="text-sm">
        {!r ? t(lang, "mockOfficialLow") : r.worst === null ? tf(lang, "mockOfficialOpen", { a: fmt(r.best) }) : tf(lang, "mockOfficial", { a: fmt(r.best), b: fmt(r.worst) })}
      </p>
      <p className="text-xs text-zinc-600 dark:text-zinc-400">{many ? t(lang, "mockOfficialNote") : tf(lang, "mockFew", { r: rank.rank, n: rank.participants, min: PLACE_MIN })}</p>
    </div>
  );
}
