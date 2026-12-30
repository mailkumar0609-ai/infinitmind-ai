import "server-only";
import { groupOfChapter, type SubjectGroup } from "@/config/neetPattern";
import { pageAll } from "@/lib/db/pageAll";
import { cacheLife } from "next/cache";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminServer, getSupabaseServer } from "@/lib/supabaseServer";
import { GUESS_SECONDS } from "@/lib/agents/coach";
import { activeModels, kindFor, modelVersions, modelsFor } from "@/lib/models";
import {
  MASTERY_COLUMNS,
  answerMatches,
  applyLineEvent,
  dueAt,
  NEW_PER_DAY,
  recall,
  reviewQueue,
  stateFromRow,
  type MasteryRow,
  bookOrder,
  lineStatus,
  type LineState,
  type LineStatus,
  type ReadBudget,
  type Tier,
} from "@/lib/lines";
import { indiaDate } from "@/lib/agents/studyAgent";
import type { MarkingResult } from "@/lib/types";

/** Line-level mastery on the server. Writes use the service role, always scoped to one student. */


const toState = stateFromRow;
const toRow = (studentId: string, lineId: string, s: LineState) => ({
  student_id: studentId,
  line_id: lineId,
  correct_count: s.correctCount,
  wrong_count: s.wrongCount,
  first_correct_at: s.firstCorrectAt,
  last_correct_at: s.lastCorrectAt,
  last_wrong_at: s.lastWrongAt,
  mastered_at: s.masteredAt,
  stability_days: s.stabilityDays,
  last_review_at: s.lastReviewAt,
  reps: s.reps,
  lapses: s.lapses,
  due_at: dueAt(s)?.toISOString() ?? null,
  updated_at: new Date().toISOString(),
});

async function loadStates(db: SupabaseClient, studentId: string, lineIds: string[]): Promise<Map<string, LineState>> {
  const out = new Map<string, LineState>();
  for (let i = 0; i < lineIds.length; i += 150) {
    const { data } = await db
      .from("line_mastery")
      .select(MASTERY_COLUMNS)
      .eq("student_id", studentId)
      .in("line_id", lineIds.slice(i, i + 150));
    for (const r of (data ?? []) as MasteryRow[]) out.set(r.line_id, toState(r));
  }
  return out;
}

/** One answer on a line, kept so the memory model can be checked against what students really remember. */
interface ReviewLog {
  student_id: string;
  line_id: string;
  at: string;
  correct: boolean;
  source: "card" | "question" | "class";
  elapsed_days: number | null;
  predicted_recall: number | null;
}
function reviewLog(studentId: string, lineId: string, prev: LineState | undefined, correct: boolean, at: Date, source: ReviewLog["source"]): ReviewLog {
  const seen = !!prev?.lastReviewAt && prev.stabilityDays !== null;
  return {
    student_id: studentId,
    line_id: lineId,
    at: at.toISOString(),
    correct,
    source,
    elapsed_days: seen ? Math.round(((at.getTime() - Date.parse(prev!.lastReviewAt!)) / 86_400_000) * 100) / 100 : null,
    predicted_recall: seen ? Math.round(recall(prev, at) * 1000) / 1000 : null,
  };
}
async function saveLogs(db: SupabaseClient, logs: ReviewLog[]) {
  if (logs.length === 0) return;
  const { error } = await db.from("line_reviews").insert(logs);
  if (error) console.error("[lines] review log failed", error.message); // the log is for checking only; never block
}

/** After marking: every real (not quick-guess) correct / wrong answer counts for the NCERT line(s) it tests. */
export async function applyLineMastery(db: SupabaseClient, studentId: string, result: MarkingResult, at: Date = new Date()) {
  const graded = result.questions.filter(
    (q) => (q.outcome === "correct" || q.outcome === "wrong") && !(q.timeTakenSec !== null && q.timeTakenSec < GUESS_SECONDS),
  );
  if (graded.length === 0) return 0;
  const links: { question_id: string; line_id: string }[] = [];
  const ids = graded.map((q) => q.questionId);
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await db.from("question_lines").select("question_id, line_id").in("question_id", ids.slice(i, i + 150));
    links.push(...(data ?? []));
  }
  if (links.length === 0) return 0;
  const states = await loadStates(db, studentId, [...new Set(links.map((l) => l.line_id))]);
  const outcome = new Map(graded.map((q) => [q.questionId, q.outcome === "correct"]));
  const logs: ReviewLog[] = [];
  for (const l of links) {
    const prev = states.get(l.line_id);
    const ok = outcome.get(l.question_id)!;
    logs.push(reviewLog(studentId, l.line_id, prev, ok, at, "question"));
    states.set(l.line_id, applyLineEvent(prev, ok, at));
  }
  const rows = [...states].map(([lineId, s]) => toRow(studentId, lineId, s));
  const { error } = await db.from("line_mastery").upsert(rows, { onConflict: "student_id,line_id" });
  if (error) throw new Error(`line mastery: ${error.message}`);
  await saveLogs(db, logs);
  return rows.length;
}

export interface DueCard {
  cardId: string;
  lineId: string;
  prompt: string;
  tier: Tier;
  chapterId: string;
  status: LineStatus;
}

type CardRow = {
  id: string;
  line_id: string;
  prompt: string;
  ncert_lines: { tier: Tier; chapter_id: string; asked: number; chunk_id: string } | null;
};

/** Approved review cards: shared by every student, so cached (a withdrawn card leaves within a minute or so). */
async function approvedCardRows(): Promise<CardRow[]> {
  "use cache";
  cacheLife("minutes");
  const db = getSupabaseAdminServer();
  return pageAll<CardRow>((f, t) =>
    db.from("line_cards").select("id, line_id, prompt, ncert_lines(tier, chapter_id, asked, chunk_id)").eq("status", "approved").order("id").range(f, t),
  );
}

async function approvedCardsAndMastery(studentId: string) {
  const db = getSupabaseAdminServer();
  const [cards, mastery] = await Promise.all([
    approvedCardRows(),
    pageAll<MasteryRow>((f, t) =>
      db
        .from("line_mastery")
        .select(MASTERY_COLUMNS)
        .eq("student_id", studentId)
        .order("line_id")
        .range(f, t),
    ),
  ]);
  return { db, cards: cards.filter((c) => c.ncert_lines), states: new Map(mastery.map((r) => [r.line_id, toState(r)])) };
}

function firstPerLine<T extends { c: CardRow }>(xs: T[]): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(x.c.line_id) ? false : (seen.add(x.c.line_id), true)));
}

const toDue = ({ c, status }: { c: CardRow; status: LineStatus }): DueCard => ({
  cardId: c.id,
  lineId: c.line_id,
  prompt: c.prompt,
  tier: c.ncert_lines!.tier,
  chapterId: c.ncert_lines!.chapter_id,
  status,
});

/** Lines the student met for the first time today (counts against NEW_PER_DAY). */
function newToday(states: Map<string, LineState>, today: string): number {
  let n = 0;
  for (const s of states.values()) if (s.reps === 1 && s.lastReviewAt && indiaDate(new Date(s.lastReviewAt)) === today) n++;
  return n;
}

function firstPerLineQ<T extends { item: CardRow }>(xs: T[]): T[] {
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(x.item.line_id) ? false : (seen.add(x.item.line_id), true)));
}

const toDueQ = (x: { item: CardRow; status: LineStatus }): DueCard => toDue({ c: x.item, status: x.status });

/**
 * Today's deck for gold/high lines: every line that is due for revision (about to be forgotten), most at risk first,
 * then up to NEW_PER_DAY new lines a day, in reading order. Lines not yet due are skipped (see reviewQueue).
 */
export async function dueCards(studentId: string, limit = 10, groups?: SubjectGroup[]): Promise<{ cards: DueCard[]; dueTotal: number }> {
  const { db, cards: every, states } = await approvedCardsAndMastery(studentId);
  const cards = groups ? every.filter((c) => groups.includes(groupOfChapter(c.ncert_lines!.chapter_id))) : every;
  const now = new Date();
  const rank = await readingRanks(db, cards.map((c) => c.line_id));
  const deck = firstPerLineQ(
    reviewQueue(
      firstPerLine(cards.filter((c) => c.ncert_lines!.tier === "gold" || c.ncert_lines!.tier === "high").map((c) => ({ c }))).map(({ c }) => ({
        item: c,
        tier: c.ncert_lines!.tier,
        state: states.get(c.line_id),
        rank: rank.get(c.line_id) ?? null,
      })),
      now,
      NEW_PER_DAY - newToday(states, indiaDate(now)),
    ),
  );
  return { dueTotal: deck.length, cards: deck.slice(0, limit).map(toDueQ) };
}

async function readingRanks(db: SupabaseClient, lineIds: string[]): Promise<Map<string, number>> {
  const rank = new Map<string, number>();
  const models = await activeModels(db);
  const versions = modelVersions(models, "line"); // line ids are unique across subjects
  const ids = [...new Set(lineIds)];
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += 150) chunks.push(ids.slice(i, i + 150));
  // in parallel: about 15 chunks for the full card deck, which one after another made the home page slow
  const results = await Promise.all(
    chunks.map((chunk) =>
      db.from("line_forecasts").select("line_id, rank").in("model_version", versions).eq("target_year", models.line.targetYear).in("line_id", chunk),
    ),
  );
  for (const { data } of results) for (const r of data ?? []) rank.set(r.line_id as string, r.rank as number);
  return rank;
}

/**
 * Repeat-lines pack: approved cards for NCERT lines that NEET has already asked at least once — the ones that are
 * due for revision first, then new ones in reading-order rank (no daily cap: this pack is chosen on purpose).
 */
export async function repeatCards(studentId: string, limit = 10): Promise<{ cards: DueCard[]; dueTotal: number }> {
  const { db, cards, states } = await approvedCardsAndMastery(studentId);
  const asked = firstPerLine(cards.filter((c) => c.ncert_lines!.asked > 0).map((c) => ({ c }))).map(({ c }) => c);
  const rank = await readingRanks(db, asked.map((c) => c.line_id));
  const now = new Date();
  const pack = reviewQueue(
    asked.map((c) => ({ item: c, tier: c.ncert_lines!.tier, state: states.get(c.line_id), rank: rank.get(c.line_id) ?? null })),
    now,
    Number.MAX_SAFE_INTEGER,
  );
  return { dueTotal: pack.length, cards: pack.slice(0, limit).map(toDueQ) };
}

/**
 * Paragraph pack: approved cards for every line of one NCERT paragraph (hot-paragraph study), due ones first, then in
 * book order. No daily cap: the student opened this paragraph on purpose.
 */
export async function paragraphCards(studentId: string, chunkId: string, limit = 20): Promise<{ cards: DueCard[]; dueTotal: number }> {
  const { cards, states } = await approvedCardsAndMastery(studentId);
  const mine = firstPerLine(cards.filter((c) => c.ncert_lines!.chunk_id === chunkId).map((c) => ({ c }))).map(({ c }) => c);
  const now = new Date();
  const pack = reviewQueue(
    mine.map((c, i) => ({ item: c, tier: c.ncert_lines!.tier, state: states.get(c.line_id), rank: i })),
    now,
    Number.MAX_SAFE_INTEGER,
  );
  return { dueTotal: pack.length, cards: pack.slice(0, limit).map(toDueQ) };
}

export interface CardCheck {
  correct: boolean;
  expected: string;
  lineText: string;
  status: LineStatus;
  /** When this line comes back (days), from the memory model. */
  nextInDays: number;
}

export async function checkCard(studentId: string, cardId: string, given: string): Promise<CardCheck | null> {
  const db = getSupabaseAdminServer();
  const { data: card } = await db
    .from("line_cards")
    .select("id, line_id, answer, status, ncert_lines(text)")
    .eq("id", cardId)
    .eq("status", "approved")
    .maybeSingle();
  if (!card) return null;
  const correct = answerMatches(given.slice(0, 80), card.answer as string);
  const states = await loadStates(db, studentId, [card.line_id as string]);
  const now = new Date();
  const prev = states.get(card.line_id as string);
  const next = applyLineEvent(prev, correct, now);
  const { error } = await db.from("line_mastery").upsert(toRow(studentId, card.line_id as string, next), { onConflict: "student_id,line_id" });
  if (error) throw new Error(`line mastery: ${error.message}`);
  await saveLogs(db, [reviewLog(studentId, card.line_id as string, prev, correct, now, "card")]);
  return {
    correct,
    expected: card.answer as string,
    lineText: (card.ncert_lines as unknown as { text: string } | null)?.text ?? "",
    status: lineStatus(next, now),
    nextInDays: Math.max(1, Math.round(next.stabilityDays ?? 1)),
  };
}

export interface ReadingLine {
  id: string;
  /** The NCERT paragraph the line belongs to (reader keeps paragraph breaks). */
  chunkId?: string;
  text: string;
  tier: Tier;
  asked: number;
  status: LineStatus;
}
export interface ReadingSection {
  sectionId: string;
  heading: string;
  lines: ReadingLine[];
}

/** A chapter's lines grouped by section, each with the signed-in student's status (reads AS the student). */
type LineText = { id: string; chunk_id: string; section_id: string; seq: number; text: string; tier: Tier; asked: number };

/** NCERT text of one chapter: the same for every student, so cached. Only the student's marks are read live. */
async function chapterText(chapterId: string): Promise<{ lines: LineText[]; chunks: { id: string; heading: string; section_id: string; seq: number }[] }> {
  "use cache";
  cacheLife("hours");
  const db = getSupabaseAdminServer();
  const [lines, chunks] = await Promise.all([
    pageAll<LineText>((f, t) =>
      db
        .from("ncert_lines")
        .select("id, chunk_id, section_id, seq, text, tier, asked")
        .eq("chapter_id", chapterId)
        .order("chunk_id")
        .order("seq")
        .range(f, t),
    ),
    db.from("ncert_chunks").select("id, heading, section_id, seq").eq("chapter_id", chapterId),
  ]);
  return { lines, chunks: (chunks.data ?? []) as { id: string; heading: string; section_id: string; seq: number }[] };
}

export async function chapterLines(chapterId: string): Promise<ReadingSection[]> {
  const supabase = await getSupabaseServer();
  const text = await chapterText(chapterId);
  const lines = text.lines;
  const chunks = { data: text.chunks };
  const mastery = await pageAll<MasteryRow & { ncert_lines: { chapter_id: string } | null }>((f, t) =>
    supabase
      .from("line_mastery")
      .select(`${MASTERY_COLUMNS}, ncert_lines!inner(chapter_id)`)
      .eq("ncert_lines.chapter_id", chapterId)
      .order("line_id")
      .range(f, t),
  );
  const now = new Date();
  const states = new Map(mastery.map((r) => [r.line_id, toState(r)]));
  const chunkOrder = new Map((chunks.data ?? []).map((c) => [c.id as string, c]));
  const sections = new Map<string, ReadingSection>();
  const sorted = [...lines].sort((a, b) => {
    const ca = chunkOrder.get(a.chunk_id);
    const cb = chunkOrder.get(b.chunk_id);
    return (
      a.section_id.localeCompare(b.section_id, undefined, { numeric: true }) ||
      ((ca?.seq as number) ?? 0) - ((cb?.seq as number) ?? 0) ||
      a.seq - b.seq
    );
  });
  for (const l of sorted) {
    const sec = sections.get(l.section_id) ?? {
      sectionId: l.section_id,
      heading: (chunkOrder.get(l.chunk_id)?.heading as string) ?? l.section_id,
      lines: [],
    };
    sec.lines.push({ id: l.id, chunkId: l.chunk_id, text: l.text, tier: l.tier, asked: l.asked, status: lineStatus(states.get(l.id), now) });
    sections.set(l.section_id, sec);
  }
  return [...sections.values()];
}

export interface FirstLine extends ReadingLine {
  rank: number;
  lastAsked: number | null;
}

/**
 * One chapter's read-first lines (top `budget`% of its subject's reading order) in book order, with the student's
 * status. Each subject has its own reading order (Physics, Chemistry, Biology), so `budget` is a share of that
 * subject's NCERT books.
 */
export async function readFirstLines(budget: ReadBudget, chapterId: string): Promise<FirstLine[]> {
  const supabase = await getSupabaseServer();
  const line = (await activeModels(supabase))[kindFor("line", groupOfChapter(chapterId))];
  const rows = await pageAll<{
    line_id: string;
    rank: number;
    ncert_lines: { text: string; chunk_id: string; seq: number; tier: Tier; asked: number; last_asked: number | null };
  }>((f, t) =>
    supabase
      .from("line_forecasts")
      .select("line_id, rank, ncert_lines!inner(text, chunk_id, seq, tier, asked, last_asked, chapter_id)")
      .eq("model_version", line.model)
      .eq("target_year", line.targetYear)
      .lte("read_pct", budget)
      .eq("ncert_lines.chapter_id", chapterId)
      .order("rank")
      .range(f, t),
  );
  const states = new Map<string, LineState>();
  const ids = rows.map((r) => r.line_id);
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await supabase
      .from("line_mastery")
      .select(MASTERY_COLUMNS)
      .in("line_id", ids.slice(i, i + 150));
    for (const r of (data ?? []) as MasteryRow[]) states.set(r.line_id, toState(r));
  }
  const now = new Date();
  return rows
    .map((r) => ({
      id: r.line_id,
      chunkId: r.ncert_lines.chunk_id,
      seq: r.ncert_lines.seq,
      text: r.ncert_lines.text,
      tier: r.ncert_lines.tier,
      asked: r.ncert_lines.asked,
      lastAsked: r.ncert_lines.last_asked,
      rank: r.rank,
      status: lineStatus(states.get(r.line_id), now),
    }))
    .sort(bookOrder)
    .map(({ chunkId: _c, seq: _s, ...l }) => l);
}

export interface FirstChapter {
  chapterId: string;
  total: number;
  practised: number;
  mastered: number;
  fading: number;
}

/**
 * Read-first lines per chapter of every subject (top `budget`% of each subject's reading order) and how many the
 * signed-in student has mastered (most read-first lines first).
 */
export async function readFirstSummary(budget: ReadBudget): Promise<FirstChapter[]> {
  const supabase = await getSupabaseServer();
  const models = modelsFor(await activeModels(supabase), "line");
  const parts = await Promise.all(
    models.map((m) => supabase.rpc("read_first_progress", { p_model: m.model, p_year: m.targetYear, p_budget: budget })),
  );
  if (parts.some((p) => p.error)) throw new Error("database read failed");
  return parts
    .flatMap((p) => (p.data ?? []) as { chapter_id: string; total: number; practised: number; mastered: number; fading: number }[])
    .map((r) => ({ chapterId: r.chapter_id, total: r.total, practised: r.practised, mastered: r.mastered, fading: r.fading }))
    .sort((a, b) => b.total - a.total || a.chapterId.localeCompare(b.chapterId));
}

export interface HotFigure {
  figure: string;
  caption: string;
  labels: string[];
}
export interface HotParagraph {
  chunkId: string;
  rank: number;
  asked: number;
  lastAsked: number | null;
  readPct: number;
  figures: HotFigure[];
  hasCards: boolean;
  lines: ReadingLine[];
}

/**
 * One chapter's hot paragraphs (asked before, paragraph_forecasts) in rank order, each with ALL its lines in book
 * order and the signed-in student's status per line, plus the NCERT figures it introduces.
 */
export async function hotParagraphs(chapterId: string): Promise<HotParagraph[]> {
  const supabase = await getSupabaseServer();
  const model = (await activeModels(supabase))[kindFor("paragraph", groupOfChapter(chapterId))];
  const { data: paras, error } = await supabase
    .from("paragraph_forecasts")
    .select("chunk_id, rank, asked, last_asked, read_pct, figures")
    .eq("model_version", model.model)
    .eq("target_year", model.targetYear)
    .eq("chapter_id", chapterId)
    .order("rank");
  if (error || !paras || paras.length === 0) return [];
  const chunkIds = paras.map((p) => p.chunk_id as string);
  const lines: { id: string; chunk_id: string; seq: number; text: string; tier: Tier; asked: number }[] = [];
  const carded = new Set<string>();
  for (let i = 0; i < chunkIds.length; i += 100) {
    const part = chunkIds.slice(i, i + 100);
    const [l, c] = await Promise.all([
      supabase.from("ncert_lines").select("id, chunk_id, seq, text, tier, asked").in("chunk_id", part),
      supabase.from("line_cards").select("line_id, ncert_lines!inner(chunk_id)").eq("status", "approved").in("ncert_lines.chunk_id", part),
    ]);
    lines.push(...((l.data ?? []) as typeof lines));
    for (const r of (c.data ?? []) as unknown as { ncert_lines: { chunk_id: string } }[]) carded.add(r.ncert_lines.chunk_id);
  }
  const states = new Map<string, LineState>();
  const ids = lines.map((l) => l.id);
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await supabase.from("line_mastery").select(MASTERY_COLUMNS).in("line_id", ids.slice(i, i + 150));
    for (const r of (data ?? []) as MasteryRow[]) states.set(r.line_id, toState(r));
  }
  const now = new Date();
  const byChunk = new Map<string, ReadingLine[]>();
  for (const l of [...lines].sort((a, b) => a.seq - b.seq)) {
    const list = byChunk.get(l.chunk_id) ?? [];
    list.push({ id: l.id, text: l.text, tier: l.tier, asked: l.asked, status: lineStatus(states.get(l.id), now) });
    byChunk.set(l.chunk_id, list);
  }
  return paras.map((p) => ({
    chunkId: p.chunk_id as string,
    rank: p.rank as number,
    asked: p.asked as number,
    lastAsked: (p.last_asked as number | null) ?? null,
    readPct: p.read_pct as number,
    figures: (p.figures as HotFigure[] | null) ?? [],
    hasCards: carded.has(p.chunk_id as string),
    lines: byChunk.get(p.chunk_id as string) ?? [],
  }));
}

export interface HotChapter {
  chapterId: string;
  paragraphs: number;
  total: number;
  practised: number;
  mastered: number;
  fading: number;
}

/** Hot paragraphs per chapter of every subject, with how many of their lines the signed-in student has mastered. */
export async function hotParagraphSummary(): Promise<HotChapter[]> {
  const supabase = await getSupabaseServer();
  const models = modelsFor(await activeModels(supabase), "paragraph");
  const parts = await Promise.all(models.map((m) => supabase.rpc("hot_paragraph_progress", { p_model: m.model, p_year: m.targetYear })));
  if (parts.some((p) => p.error)) throw new Error("database read failed");
  return parts
    .flatMap((p) => (p.data ?? []) as { chapter_id: string; paragraphs: number; total: number; practised: number; mastered: number; fading: number }[])
    .map((r) => ({ chapterId: r.chapter_id, paragraphs: r.paragraphs, total: r.total, practised: r.practised, mastered: r.mastered, fading: r.fading }))
    .sort((a, b) => b.paragraphs - a.paragraphs || a.chapterId.localeCompare(b.chapterId));
}

/** A finished AI-teacher class: each check answer counts for the NCERT lines it tests (memory model, like practice). */
export async function applyClassAnswers(db: SupabaseClient, studentId: string, events: { lineId: string; correct: boolean }[], at: Date = new Date()) {
  if (!events.length) return;
  const states = await loadStates(db, studentId, [...new Set(events.map((e) => e.lineId))]);
  const rows = [];
  const logs: ReviewLog[] = [];
  for (const e of events) {
    const prev = states.get(e.lineId);
    const next = applyLineEvent(prev, e.correct, at);
    states.set(e.lineId, next);
    logs.push(reviewLog(studentId, e.lineId, prev, e.correct, at, "class"));
    rows.push(toRow(studentId, e.lineId, next));
  }
  const last = new Map(rows.map((r) => [r.line_id, r]));
  const { error } = await db.from("line_mastery").upsert([...last.values()], { onConflict: "student_id,line_id" });
  if (error) throw new Error(`line mastery: ${error.message}`);
  await saveLogs(db, logs);
}
