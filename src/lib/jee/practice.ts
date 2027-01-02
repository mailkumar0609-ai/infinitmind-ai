/** Marks one practice answer by code (pure): letters "A,C" in any order, or a number inside the accepted range. */
export function checkPractice(kind: "one" | "multi" | "num", key: string | [number, number], given: string): boolean {
  if (kind !== "num") return given.split(",").sort().join(",") === key;
  if (!/^-?\d*\.?\d+$/.test(given.trim())) return false;
  const [lo, hi] = key as [number, number];
  const x = Number(given);
  return x >= lo - 1e-9 && x <= hi + 1e-9;
}
