/**
 * Memory agent (src/lib/agents/memory.ts): how many "memory check" questions go into a daily mission. They bring back
 * NCERT lines the student has already practised whose predicted recall has fallen below 90% (the memory model,
 * src/lib/lines.ts), just before they are forgotten. In the last EXAM_SEASON_DAYS before NEET there are more.
 */
export const MEMORY_CHECKS = {
  /** share of a normal mission */
  share: 0.2,
  min: 2,
  max: 5,
  /** light days (coordinator) and short missions */
  light: 1,
  examSeasonDays: 60,
  examSeasonShare: 0.3,
  examSeasonMax: 8,
  /** a line with no tier weight ("rest") still counts a little, so practised facts are never dropped */
  restWeight: 0.5,
} as const;
