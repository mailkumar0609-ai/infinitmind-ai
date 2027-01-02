/**
 * Test builder agent — picks questions for a student-built test. Pure and deterministic for a given random
 * source (no DB, no LLM). The caller passes only APPROVED questions with a usable answer key.
 *
 *  - Mock: the sections of a mock pattern (full NEET 45 Physics + 45 Chemistry + 45 Botany + 45 Zoology, or one
 *    subject's part, MOCK_PATTERNS), chapters in proportion to how often they appear across past papers (the pool
 *    itself), so the mix looks like a real paper. Questions are ordered as in the paper (subject, then syllabus).
 *  - Chapter test: N questions from the chosen chapters, shared out in proportion to each chapter's pool size.
 *  - Questions the student has already answered are used only when there are not enough fresh ones.
 *
 * Later (S14 Coach): weight chapters by the forecast and the student's weak concepts.
 */
import { subjectOrder, type SubjectId, type SubjectSection } from "@/config/neetPattern";
import { withDiagrams } from "./diagrams";

export interface PoolQuestion {
  id: string;
  subject: SubjectId;
  chapterId: string;
  /** Position of the chapter in the syllabus, for ordering the test (class 11 before 12, NCERT order). */
  chapterOrder: number;
  qNo: number | null;
  seen: boolean;
  /** a Biology question built on a figure (has_diagram): every set carries these at the paper's rate (diagrams.ts) */
  diagram?: boolean;
  /** numerical-value question (typed answer, JEE Main Section B) */
  numeric?: boolean;
}

export type BuildRequest =
  | { kind: "mock"; sections: SubjectSection[] }
  | { kind: "chapter"; chapterIds: string[]; count: number };

export interface BuildResult {
  ids: string[];
  /** How many questions the request asked for but the pool could not supply. */
  shortBy: number;
  /** How many already-seen questions had to be used. */
  repeats: number;
}

export type Rng = () => number;

/** Small seeded PRNG (mulberry32) so tests are reproducible; production passes Math.random. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(xs: T[], rng: Rng): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Share `total` places among groups in proportion to their sizes (largest remainder), never giving a group
 * more than it has. Ties are broken by group key so the result is deterministic.
 */
export function apportion(sizes: Map<string, number>, total: number): Map<string, number> {
  const out = new Map([...sizes.keys()].map((k) => [k, 0]));
  const room = (k: string) => sizes.get(k)! - out.get(k)!;
  let remaining = Math.min(total, [...sizes.values()].reduce((s, n) => s + n, 0));
  while (remaining > 0) {
    const open = [...sizes.keys()].filter((k) => room(k) > 0);
    if (open.length === 0) break;
    const weight = open.reduce((s, k) => s + sizes.get(k)!, 0);
    const shares = open.map((k) => ({ k, exact: (remaining * sizes.get(k)!) / weight }));
    let placed = 0;
    for (const { k, exact } of shares) {
      const add = Math.min(Math.floor(exact), room(k));
      out.set(k, out.get(k)! + add);
      placed += add;
    }
    const byRemainder = shares
      .filter(({ k }) => room(k) > 0)
      .sort((a, b) => b.exact - Math.floor(b.exact) - (a.exact - Math.floor(a.exact)) || a.k.localeCompare(b.k));
    for (const { k } of byRemainder) {
      if (placed === remaining) break;
      out.set(k, out.get(k)! + 1);
      placed++;
    }
    if (placed === 0) break;
    remaining -= placed;
  }
  return out;
}

/** Pick `n` from a chapter's questions: fresh ones first (random order), then seen ones. */
function pickFromChapter(qs: PoolQuestion[], n: number, rng: Rng): PoolQuestion[] {
  const fresh = shuffle(qs.filter((q) => !q.seen), rng);
  const seen = shuffle(qs.filter((q) => q.seen), rng);
  return [...fresh, ...seen].slice(0, n);
}

function pickBalanced(pool: PoolQuestion[], count: number, rng: Rng): PoolQuestion[] {
  const byChapter = new Map<string, PoolQuestion[]>();
  for (const q of pool) byChapter.set(q.chapterId, [...(byChapter.get(q.chapterId) ?? []), q]);
  // Share places by the number of FRESH questions when there are enough, so repeats are avoided where possible.
  const fresh = new Map([...byChapter].map(([k, qs]) => [k, qs.filter((q) => !q.seen).length]));
  const freshTotal = [...fresh.values()].reduce((s, n) => s + n, 0);
  const sizes = freshTotal >= count ? fresh : new Map([...byChapter].map(([k, qs]) => [k, qs.length]));
  const quota = apportion(sizes, count);
  const picked: PoolQuestion[] = [];
  for (const [chapterId, n] of quota) picked.push(...pickFromChapter(byChapter.get(chapterId)!, n, rng));
  return picked;
}

const order = (a: PoolQuestion, b: PoolQuestion) =>
  subjectOrder(a.subject) - subjectOrder(b.subject) ||
  Number(a.numeric ?? false) - Number(b.numeric ?? false) ||
  a.chapterOrder - b.chapterOrder ||
  a.id.localeCompare(b.id);

/** Number of questions a request asks for. */
export function wantedBy(req: BuildRequest): number {
  return req.kind === "mock" ? req.sections.reduce((n, s) => n + s.questions, 0) : req.count;
}

export function pickQuestions(pool: PoolQuestion[], req: BuildRequest, rng: Rng = Math.random): BuildResult {
  let picked: PoolQuestion[];
  let wanted: number;
  if (req.kind === "mock") {
    wanted = wantedBy(req);
    picked = req.sections.flatMap((s) => {
      const mine = pool.filter((q) => q.subject === s.subject);
      // JEE Main: Section A options + Section B numerical-value questions, each at its own count
      const nums = s.numerical ?? 0;
      if (nums === 0) return pickBalanced(mine, s.questions, rng);
      return [
        ...pickBalanced(mine.filter((q) => !q.numeric), s.questions - nums, rng),
        ...pickBalanced(mine.filter((q) => q.numeric), nums, rng),
      ];
    });
  } else {
    wanted = req.count;
    const chosen = new Set(req.chapterIds);
    picked = pickBalanced(
      pool.filter((q) => chosen.has(q.chapterId)),
      req.count,
      rng,
    );
  }
  // Biology diagram questions at the real paper's rate: mocks from any chapter, chapter tests from the chosen ones
  const allowed = req.kind === "mock" ? pool : pool.filter((q) => new Set(req.chapterIds).has(q.chapterId));
  const byId = new Map(pool.map((q) => [q.id, q]));
  picked = withDiagrams(
    picked.map((q) => q.id),
    allowed.map((q) => ({ id: q.id, subject: q.subject, chapterId: q.chapterId, diagram: !!q.diagram, seen: q.seen })),
    { anyChapter: req.kind === "mock" },
  ).map((id) => byId.get(id)!);
  picked.sort(order);
  return { ids: picked.map((q) => q.id), shortBy: Math.max(0, wanted - picked.length), repeats: picked.filter((q) => q.seen).length };
}

/** JEE Advanced chapter test: takes one question per chapter in turn; questions the student has not answered come first, the given order decides the rest. */
export function pickAdvanced(pool: { id: string; chapter_id: string }[], seen: Set<string>, count: number): string[] {
  const by = new Map<string, string[]>();
  for (const q of [...pool.filter((x) => !seen.has(x.id)), ...pool.filter((x) => seen.has(x.id))]) by.set(q.chapter_id, [...(by.get(q.chapter_id) ?? []), q.id]);
  const out: string[] = [];
  for (let i = 0; out.length < count && [...by.values()].some((l) => i < l.length); i++) for (const l of by.values()) if (i < l.length && out.length < count) out.push(l[i]);
  return out;
}
