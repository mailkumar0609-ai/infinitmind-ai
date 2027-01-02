/** The one main button of Today (pure). */
export type MainAction = "resume" | "journey" | "mission" | "mistakes" | "practice";

export function pickMain(s: { openMission: boolean; missionWaiting: boolean; answeredBefore: boolean; journey: boolean; mistakesDue: number }): MainAction {
  if (s.openMission) return "resume";
  // the very first step is five questions, not a long test
  if (!s.answeredBefore && s.journey) return "journey";
  if (s.missionWaiting) return "mission";
  if (s.mistakesDue > 0) return "mistakes";
  return s.journey ? "journey" : "practice";
}
