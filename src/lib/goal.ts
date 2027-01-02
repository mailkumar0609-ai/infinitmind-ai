/** Target score input: whole number from 100 to 720 (NEET maximum), or empty to clear. undefined = invalid. */
export const TARGET_MIN = 100;
export const TARGET_MAX = 720;
/** Target score range per exam: NEET 100–720, JEE Main 30–300, JEE Advanced 30–360 (both papers). */
export const TARGET_RANGE = { neet: [TARGET_MIN, TARGET_MAX], "jee-main": [30, 300], "jee-advanced": [30, 360] } as const;

export function parseTargetScore(v: unknown, range: readonly [number, number] = [TARGET_MIN, TARGET_MAX]): number | null | undefined {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  if (!/^\d{1,3}$/.test(s)) return undefined;
  const n = Number(s);
  return n >= range[0] && n <= range[1] ? n : undefined;
}
