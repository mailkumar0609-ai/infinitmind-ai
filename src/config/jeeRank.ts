/**
 * JEE Main Paper 1: numbers behind "percentile → rank" and "marks → rank". Update each year after the final result.
 *
 * Candidates: students who took Paper 1 in at least one session (NTA press releases, April of each year).
 * Cut-off: how many students were at or above the General cut-off percentile for JEE Advanced (NTA's category table,
 * row UR-ALL, which counts every category). Comparing the two shows how far the simple formula is from real ranks.
 */
export const JEE_MAIN_RESULTS = [
  { year: 2026, candidates: 1_538_468, cutoff: 93.4123549, atOrAbove: 96_873 },
  { year: 2025, candidates: 1_475_103, cutoff: 93.1023262, atOrAbove: 97_321 },
  { year: 2024, candidates: 1_415_110, cutoff: 93.2362181, atOrAbove: 97_351 },
] as const;

/**
 * Marks out of 300 that gave each percentile in 2026: [percentile, lowest marks in any shift, highest marks in any shift].
 * NTA publishes no such table. It only said that the 99th percentile needed 165 to 196 marks in the shifts of Session 2
 * (April 2026). The rest is the widest range over several public shift-by-shift estimates for both sessions (Competishun,
 * RankoTalk, JEEinfo, ScoreToRank, read on 31 December 2026); below 90 those are model values. Always show it as a range.
 */
export const JEE_MARKS_YEAR = 2026;
export const JEE_MARKS_ANCHORS: readonly [percentile: number, tough: number, easy: number][] = [
  [100, 286, 300],
  [99.9, 218, 252],
  [99.5, 180, 218],
  [99, 153, 200],
  [98, 130, 178],
  [97, 116, 164],
  [96, 105, 152],
  [95, 97, 142],
  [90, 70, 109],
  [85, 58, 84],
  [80, 47, 72],
];
