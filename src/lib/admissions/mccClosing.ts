import "server-only";
import data from "../../../data/processed/mcc_closing_2026.json";
import { reachableColleges, type Category, type ClosingRow, type Course } from "./reachable";

/**
 * Official MCC closing ranks over all rounds published so far (scripts/extract/mcc_closing.py, mcc_later_rounds.py
 * and merge_mcc_rounds.py build the file from the MCC PDFs). Closing rank = highest rank allotted in any round.
 */
export const MCC_CLOSING = {
  source: data.source as string,
  round: data.round as number,
  /** For the page text, e.g. "1 to 3 and the stray vacancy round". */
  label: data.label as string,
  candidates: data.candidates as number,
  rows: data.rows as ClosingRow[],
};

export function collegesFor(rank: number, category: Category, course: Course, pwd = false) {
  const reached = reachableColleges(MCC_CLOSING.rows, { rank, category, course, pwd });
  return { total: reached.length, reached };
}
