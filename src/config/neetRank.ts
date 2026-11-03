/**
 * NEET UG 2026 (re-exam) score distribution: number of candidates who scored at least each mark.
 * Source: NTA result figures as reported by Careers360 and Medical Dialogues (July 2026), cross-checked:
 * top score 715; 19 at 700+; 138 at 690+; 1,492 at 650+; 10,160 at 600+; 90,780 at 500+;
 * qualifying table: 9,96,935 in 715–213 (UR/EWS 50th percentile); +81,111 OBC +29,947 SC +12,452 ST in 212–177.
 * Update this table each year from NTA's press note. Ranks between points are estimates, not official.
 */
export const RANK_YEAR = 2026;

/** [score, candidates scoring at least this score], highest score first. */
export const RANK_ANCHORS: readonly [number, number][] = [
  [715, 1],
  [700, 19],
  [690, 138],
  [650, 1_492],
  [600, 10_160],
  [500, 90_780],
  [213, 996_935],
  [177, 1_120_445],
];

/** Lowest qualifying score in any category (40th percentile, OBC/SC/ST). */
export const LOWEST_QUALIFYING = 177;
