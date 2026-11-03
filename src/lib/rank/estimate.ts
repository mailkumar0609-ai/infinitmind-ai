import { LOWEST_QUALIFYING, RANK_ANCHORS } from "@/config/neetRank";

/**
 * Approximate All-India Rank for a NEET score (out of 720), from the official score distribution in config.
 * Between two official points the count of candidates is interpolated on a log scale (counts grow roughly
 * exponentially as the score falls). Returns null below the lowest qualifying score.
 */
export function rankForScore(score: number): number | null {
  if (!Number.isFinite(score) || score < LOWEST_QUALIFYING) return null;
  const top = RANK_ANCHORS[0];
  if (score >= top[0]) return 1;
  for (let i = 0; i < RANK_ANCHORS.length - 1; i++) {
    const [hiScore, hiCount] = RANK_ANCHORS[i];
    const [loScore, loCount] = RANK_ANCHORS[i + 1];
    if (score <= hiScore && score >= loScore) {
      const f = (hiScore - score) / (hiScore - loScore);
      const count = Math.exp(Math.log(hiCount) + f * (Math.log(loCount) - Math.log(hiCount)));
      return Math.max(1, Math.round(count));
    }
  }
  return null;
}

/** Rounds a rank for display so it does not look more precise than it is (2 significant figures). */
export function roundRank(rank: number): number {
  if (rank < 100) return rank;
  const p = Math.pow(10, Math.floor(Math.log10(rank)) - 1);
  return Math.round(rank / p) * p;
}

export interface RankRange {
  best: number; // rank for the high score
  worst: number | null; // rank for the low score; null = below qualifying
}

/** Rank range for a score range (low–high). Null when even the high score is below qualifying. */
export function rankRange(low: number, high: number): RankRange | null {
  const best = rankForScore(Math.max(low, high));
  if (best === null) return null;
  const worst = rankForScore(Math.min(low, high));
  return { best: roundRank(best), worst: worst === null ? null : roundRank(worst) };
}
