/**
 * JEE exam days. JEE Main 2027: NTA's revised Examination Calendar (nta.ac.in/Download/Notice/ExamcalendarRevised.pdf, read
 * 30 Dec 2026; NTA says the dates may still change). It replaced the first calendar's 22–24 and 28–30 January, which many
 * news pages still show. JEE Advanced 2027: 23 May, IIT Delhi (jeeadv.ac.in, 13 Nov 2026, through news reports).
 * `confirmed: false` = the usual time of year, shown as such until NTA / IIT publish the dates.
 */
export interface JeeDate {
  key: "jcSession1" | "jcSession2" | "jcAdvanced";
  /** First exam day, YYYY-MM-DD (for an unconfirmed one: the start of the usual window). */
  from: string;
  to: string;
  confirmed: boolean;
  /** Exam days inside from–to when there is a gap. */
  days?: string[];
}

const KNOWN: Record<number, JeeDate[]> = {
  2027: [
    { key: "jcSession1", from: "2027-01-20", to: "2027-01-28", confirmed: true, days: ["2027-01-20", "2027-01-21", "2027-01-22", "2027-01-23", "2027-01-24", "2027-01-28"] },
    { key: "jcSession2", from: "2027-04-02", to: "2027-04-07", confirmed: true },
    { key: "jcAdvanced", from: "2027-05-23", to: "2027-05-23", confirmed: true },
  ],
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

/** The year a student sits JEE: the target year while its last exam of their goal (Session 2, or JEE Advanced) is still ahead, else the next one (Class 11: one later). */
export function jeeYearFor(today: string, targetYear: number | null, class11: boolean, goal: "main" | "advanced" = "main"): number {
  const open = (y: number) => jeeDates(y)[goal === "advanced" ? 2 : 1].to >= today;
  if (targetYear && open(targetYear)) return targetYear;
  const y = Number(today.slice(0, 4));
  const next = open(y) ? y : y + 1;
  return class11 ? next + 1 : next;
}

/** The next JEE Main session that has not started. */
export function nextJeeMain(year: number, today: string): JeeDate | null {
  return jeeDates(year).slice(0, 2).find((d) => d.from > today) ?? null;
}

/** Before a JEE Main session an Advanced student works on JEE Main for this many days: without a good Main rank there is no seat in the JEE Advanced exam. */
export const MAIN_FIRST_DAYS = 21;

export interface JeeStudent {
  goal: "main" | "advanced";
  targetYear: number | null;
  class11: boolean;
}

/** Which exam today's work is about, and the days to it. `mainSoon`: an Advanced student is on JEE Main for now. */
export function jeeFocus(today: string, s: JeeStudent): { level: "main" | "advanced"; exam: JeeDate | null; days: number | null; mainSoon: number | null } {
  const year = jeeYearFor(today, s.targetYear, s.class11, s.goal);
  const main = nextJeeMain(year, today);
  const toMain = main ? daysBetween(today, main.from) : null;
  if (s.goal === "main") return { level: "main", exam: main, days: toMain, mainSoon: null };
  const mainSoon = toMain !== null && toMain <= MAIN_FIRST_DAYS ? toMain : null;
  const adv = jeeDates(year)[2];
  const next = adv.from > today ? adv : null;
  return { level: mainSoon !== null ? "main" : "advanced", exam: next, days: next ? daysBetween(today, next.from) : null, mainSoon };
}
