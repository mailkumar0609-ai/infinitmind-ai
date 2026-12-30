import "server-only";
import { getSupabaseServer } from "@/lib/supabaseServer";
import { coverageByTier, highYieldShare, type CoverageRow } from "@/lib/lines";
import { weekStart } from "@/lib/agents/studyAgent";
import { getPrediction } from "./weeklyMock";
import { dueCards } from "@/lib/lines/server";

/** Numbers for the dashboard tiles (Today and Progress pages). Reads AS the student, except dueCards (service role). */
export interface DashboardStats {
  prediction: { low: number; high: number; max: number } | null;
  questionsToPrediction: number;
  /** Answers still needed per subject group before the prediction appears (Physics 20, Chemistry 20, Biology 40). */
  neededBy: Partial<Record<"physics" | "chemistry" | "biology", number>>;
  highYieldShare: number;
  highYieldMastered: number;
  highYieldTotal: number;
  mock: { taken: boolean; rank: number | null; participants: number | null };
  cardsDue: number;
  /** Chapters where the most marks can be gained (from the predictor), biggest first. */
  gains: { chapterId: string; name: string; marks: number; accuracy: number }[];
}

export async function getDashboardStats(studentId: string, tracking: boolean): Promise<DashboardStats> {
  const supabase = await getSupabaseServer();
  const [prediction, coverage, mockRow, cards] = await Promise.all([
    getPrediction(),
    supabase.rpc("line_coverage"),
    supabase.from("weekly_mocks").select("id").eq("week_start", weekStart()).eq("exam", "neet").maybeSingle(),
    tracking ? dueCards(studentId, 0) : Promise.resolve({ dueTotal: 0 }),
  ]);
  const tiers = coverageByTier((coverage.data ?? []) as CoverageRow[]);
  const hy = tiers.filter((x) => x.tier === "gold" || x.tier === "high");
  let mock: DashboardStats["mock"] = { taken: false, rank: null, participants: null };
  if (mockRow.data) {
    const { data } = await supabase.rpc("my_mock_rank", { p_mock: mockRow.data.id });
    const r = (data ?? [])[0] as { rank: number; participants: number } | undefined;
    if (r) mock = { taken: true, rank: r.rank, participants: r.participants };
  }
  return {
    prediction: prediction.enoughData ? { low: prediction.low!, high: prediction.high!, max: prediction.maxScore } : null,
    questionsToPrediction: prediction.needed,
    neededBy: Object.fromEntries((prediction.parts ?? []).map((p) => [p.group, p.prediction.needed])),
    highYieldShare: highYieldShare(tiers),
    highYieldMastered: hy.reduce((a, x) => a + x.mastered, 0),
    highYieldTotal: hy.reduce((a, x) => a + x.total, 0),
    mock,
    cardsDue: cards.dueTotal,
    gains: prediction.gains.map((g) => ({ chapterId: g.chapterId, name: prediction.chapterNames.get(g.chapterId) ?? g.chapterId, marks: g.marks, accuracy: g.accuracy })),
  };
}
