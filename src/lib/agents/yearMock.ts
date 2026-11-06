/**
 * Year mocks: one real past paper, taken in today's NEET pattern (45 Physics, 45 Chemistry, 90 Biology, 180 minutes).
 * A real paper matches the real exam's difficulty and topic mix by definition, so the score means what a NEET score
 * means. Deterministic; the answer keys are the official ones already in the bank (never changed here).
 *
 *   slots   the paper's own questions per subject group, in its printed order (old 200-question papers: the first
 *           45 of each block of 50, see OLD_SECTION_B in config)
 *   fill    a slot whose question is not live (damaged text, missing figure, no key) is filled with a live past-paper
 *           question FROM THE SAME CHAPTER, from the nearest year; slots the paper never had in the bank (not
 *           extracted) are filled from the same subject group of the nearest year's paper. Every fill is counted and
 *           its years are named, so the student knows how much of the mock is the original paper.
 */
import { GROUPS, OLD_SECTION_B, SUBJECT_GROUPS, groupOf, type SubjectGroup, type SubjectId } from "@/config/neetPattern";

export interface PaperQ {
  id: string;
  paperId: string;
  qNo: number | null;
  subject: SubjectId;
  chapterId: string | null;
  /** approved, official key present, not disputed: can be shown to a student */
  live: boolean;
}

export interface PaperInfo {
  id: string;
  year: number;
  exam: string;
  paper: string;
}

/** A source = one sitting (year + exam + main/re-exam/phase), which may be split across several paper files. */
export const sourceKey = (p: PaperInfo) => `${p.year}_${p.exam}_${p.paper}`;

export interface YearSource {
  key: string;
  year: number;
  exam: string;
  paper: string;
  /** the paper's own live questions that will be in the mock */
  original: number;
  /** questions filled from other years */
  filled: number;
}

export interface YearMock {
  ids: string[];
  original: number;
  filled: number;
  /** years the filled questions came from, ascending */
  fillYears: number[];
}

type Sections = { subject: SubjectId; questions: number }[];

const wantedPerGroup = (sections: Sections) => {
  const w = new Map<SubjectGroup, number>(GROUPS.map((g) => [g, 0]));
  for (const s of sections) w.set(groupOf(s.subject), (w.get(groupOf(s.subject)) ?? 0) + s.questions);
  return w;
};

/** The paper's own questions per group, in printed order, cut to today's count (old Section B rule applied). */
function slotsOf(qs: PaperQ[], want: Map<SubjectGroup, number>): Map<SubjectGroup, PaperQ[]> {
  const byPaperMax = new Map<string, number>();
  for (const q of qs) byPaperMax.set(q.paperId, Math.max(byPaperMax.get(q.paperId) ?? 0, q.qNo ?? 0));
  const out = new Map<SubjectGroup, PaperQ[]>();
  for (const g of GROUPS) {
    const own = qs
      .filter((q) => SUBJECT_GROUPS[g].includes(q.subject) && q.qNo !== null)
      .filter((q) => byPaperMax.get(q.paperId)! <= 180 || ((q.qNo! - 1) % OLD_SECTION_B.blockSize) + 1 <= OLD_SECTION_B.answeredPerBlock)
      .sort((a, b) => a.qNo! - b.qNo! || a.paperId.localeCompare(b.paperId));
    out.set(g, own.slice(0, want.get(g) ?? 0));
  }
  return out;
}

/** Which past sittings can be taken as a year mock (newest first). */
export function yearSources(all: PaperQ[], papers: PaperInfo[], sections: Sections, from: number, minOriginal: number): YearSource[] {
  const want = wantedPerGroup(sections);
  const total = [...want.values()].reduce((a, b) => a + b, 0);
  const byKey = new Map<string, { info: PaperInfo; ids: Set<string> }>();
  for (const p of papers) {
    if (p.year < from) continue;
    const k = sourceKey(p);
    if (!byKey.has(k)) byKey.set(k, { info: p, ids: new Set() });
    byKey.get(k)!.ids.add(p.id);
  }
  const out: YearSource[] = [];
  for (const [key, { info, ids }] of byKey) {
    const slots = slotsOf(all.filter((q) => ids.has(q.paperId)), want);
    const original = [...slots.values()].flat().filter((q) => q.live).length;
    if (original < minOriginal) continue;
    out.push({ key, year: info.year, exam: info.exam, paper: info.paper, original, filled: total - original });
  }
  return out.sort((a, b) => b.year - a.year || a.paper.localeCompare(b.paper));
}

/** Build the mock for one sitting. Null when the sitting is unknown. */
export function yearMock(key: string, all: PaperQ[], papers: PaperInfo[], sections: Sections): YearMock | null {
  const yearOf = new Map(papers.map((p) => [p.id, p.year]));
  const mine = new Set(papers.filter((p) => sourceKey(p) === key).map((p) => p.id));
  if (mine.size === 0) return null;
  const year = papers.find((p) => mine.has(p.id))!.year;
  const want = wantedPerGroup(sections);
  const slots = slotsOf(all.filter((q) => mine.has(q.paperId)), want);
  const used = new Set([...slots.values()].flat().filter((q) => q.live).map((q) => q.id));
  // live questions from other sittings, nearest year first, then printed order
  const others = all
    .filter((q) => q.live && !mine.has(q.paperId) && q.chapterId)
    .sort((a, b) => Math.abs(yearOf.get(a.paperId)! - year) - Math.abs(yearOf.get(b.paperId)! - year) || yearOf.get(b.paperId)! - yearOf.get(a.paperId)! || a.paperId.localeCompare(b.paperId) || (a.qNo ?? 0) - (b.qNo ?? 0));
  const fillYears = new Set<number>();
  let filled = 0;
  const take = (ok: (q: PaperQ) => boolean): string | null => {
    const q = others.find((o) => !used.has(o.id) && ok(o));
    if (!q) return null;
    used.add(q.id);
    fillYears.add(yearOf.get(q.paperId)!);
    filled++;
    return q.id;
  };
  const ids: string[] = [];
  for (const g of GROUPS) {
    const n = want.get(g) ?? 0;
    if (!n) continue;
    const own = slots.get(g)!;
    const inGroup = (q: PaperQ) => SUBJECT_GROUPS[g].includes(q.subject);
    for (const s of own) {
      if (s.live) ids.push(s.id);
      else {
        const id = (s.chapterId && take((q) => q.chapterId === s.chapterId)) || take(inGroup);
        if (id) ids.push(id);
      }
    }
    for (let i = own.length; i < n; i++) {
      const id = take(inGroup);
      if (id) ids.push(id);
    }
  }
  return { ids, original: ids.length - filled, filled, fillYears: [...fillYears].sort((a, b) => a - b) };
}

/** "NEET 2023", "NEET 2026 re-exam", "NEET 2016 phase 1", "AIPMT 2015" */
export function sourceName(s: { exam: string; year: number; paper: string }): string {
  const part = s.paper === "main" ? "" : s.paper === "reexam" ? " re-exam" : ` ${s.paper.replace(/(\D+)(\d+)/, "$1 $2")}`;
  return `${s.exam} ${s.year}${part}`;
}
