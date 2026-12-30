/**
 * JEE exam days. Session 1 of 2027: NTA's Examination Calendar 2026-27 (22–24 and 28–30 January 2027, 31 January as
 * buffer), read through news reports of that notice because nta.ac.in is not reachable from the build machine.
 * `confirmed: false` = the usual time of year, shown as such until NTA / IIT publish the dates.
 */
export interface JeeDate {
  key: "jcSession1" | "jcSession2" | "jcAdvanced";
  /** First exam day, YYYY-MM-DD (for an unconfirmed one: the start of the usual window). */
  from: string;
  to: string;
  confirmed: boolean;
}

const KNOWN: Record<number, JeeDate[]> = {
  2027: [{ key: "jcSession1", from: "2027-01-22", to: "2027-01-30", confirmed: true }],
};

export function jeeDates(year: number): JeeDate[] {
  const usual: JeeDate[] = [
    { key: "jcSession1", from: `${year}-01-21`, to: `${year}-01-31`, confirmed: false },
    { key: "jcSession2", from: `${year}-04-02`, to: `${year}-04-10`, confirmed: false },
    { key: "jcAdvanced", from: `${year}-05-17`, to: `${year}-05-31`, confirmed: false },
  ];
  return usual.map((d) => KNOWN[year]?.find((k) => k.key === d.key) ?? d);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The year a student sits JEE: the target year while Session 2 of it is still ahead, else the next one (Class 11: one later). */
export function jeeYearFor(today: string, targetYear: number | null, class11: boolean): number {
  const open = (y: number) => jeeDates(y)[1].to >= today;
  if (targetYear && open(targetYear)) return targetYear;
  const y = Number(today.slice(0, 4));
  const next = open(y) ? y : y + 1;
  return class11 ? next + 1 : next;
}

/** The next JEE Main session that has not started. */
export function nextJeeMain(year: number, today: string): JeeDate | null {
  return jeeDates(year).slice(0, 2).find((d) => d.from > today) ?? null;
}
