/**
 * Rule experiments (docs/AUTONOMY_PLAN.md). Each student is in one arm per experiment, fixed by a hash of their id,
 * so the app keeps behaving the same for them. scripts/ml/experiment_report.py names a winner only on clear evidence
 * (100+ students per arm, 95% interval above zero); from then on everyone gets the winner.
 * Only low-risk study settings go here: never marking, keys, consent or anything a student pays for.
 */
export interface Experiment {
  name: string;
  arms: Record<string, number>;
  /** Used when the experiment is switched off. */
  fallback: string;
  active: boolean;
}

export const EXPERIMENTS: Experiment[] = [
  // Daily mission size for a student who is behind their goal (Goal Agent).
  { name: "behind_mission_size", arms: { q22: 22, q25: 25 }, fallback: "q25", active: true },
  // Days between full mocks for a student who is behind (Goal Agent; the last 60 days always use 4).
  { name: "behind_mock_days", arms: { d5: 5, d6: 6 }, fallback: "d5", active: true },
];
