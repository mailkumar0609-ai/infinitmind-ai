/** Target score input: whole number from 100 to 720 (NEET maximum), or empty to clear. undefined = invalid. */
export const TARGET_MIN = 100;
export const TARGET_MAX = 720;
export function parseTargetScore(v: unknown): number | null | undefined {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  if (!/^\d{1,3}$/.test(s)) return undefined;
  const n = Number(s);
  return n >= TARGET_MIN && n <= TARGET_MAX ? n : undefined;
}
