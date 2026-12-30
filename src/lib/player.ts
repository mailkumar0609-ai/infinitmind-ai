/**
 * Test player logic — pure functions, no I/O, no React (unit-tested in player.test.ts).
 * Palette colours follow the NTA computer-based test screen.
 */
import type { OptionLabel } from "@/lib/types";
import type { SubjectId } from "@/config/neetPattern";

export type PaletteStatus = "not-visited" | "not-answered" | "answered" | "marked" | "answered-marked";

export interface PlayerResponse {
  chosen: OptionLabel | null;
  marked: boolean;
  /** Typed answer to a numerical-value question (JEE Main); absent or "" = not answered. */
  numeric?: string | null;
  /** Options ticked in a one-or-more-correct question (JEE Advanced). */
  multi?: OptionLabel[];
}

/** True when the response holds an answer that will be marked (an option, or a typed number). */
export const hasAnswer = (r: PlayerResponse | undefined): boolean => Boolean(r && (r.chosen || (r.multi?.length ?? 0) > 0 || (r.numeric && r.numeric.trim() !== "")));

/** A typed numerical answer as the player may send it: digits, one dot, an optional minus, at most 20 characters. */
export const NUMERIC_INPUT = /^-?\d{0,12}(\.\d{0,6})?$/;

/** No row = never opened; a row with no answer = opened and left blank (red in the NTA palette). */
export function paletteStatus(r: PlayerResponse | undefined): PaletteStatus {
  if (!r) return "not-visited";
  if (hasAnswer(r) && r.marked) return "answered-marked";
  if (hasAnswer(r)) return "answered";
  if (r.marked) return "marked";
  return "not-answered";
}

export type PaletteCounts = Record<PaletteStatus, number>;

export function paletteCounts(questionIds: string[], responses: Record<string, PlayerResponse>): PaletteCounts {
  const c: PaletteCounts = { "not-visited": 0, "not-answered": 0, answered: 0, marked: 0, "answered-marked": 0 };
  for (const id of questionIds) c[paletteStatus(responses[id])]++;
  return c;
}

/** Questions that will be marked: an answer is chosen (NTA also evaluates "answered and marked for review"). */
export function answeredCount(questionIds: string[], responses: Record<string, PlayerResponse>): number {
  return questionIds.filter((id) => hasAnswer(responses[id])).length;
}

export interface Section {
  subject: SubjectId;
  /** Indexes into the test's question list, in order. */
  indexes: number[];
}

/** Group question indexes by subject, keeping first-appearance order (Botany then Zoology for NEET). */
export function sectionsOf(subjects: SubjectId[]): Section[] {
  const out: Section[] = [];
  subjects.forEach((s, i) => {
    let sec = out.find((x) => x.subject === s);
    if (!sec) out.push((sec = { subject: s, indexes: [] }));
    sec.indexes.push(i);
  });
  return out;
}

/** Seconds left, never negative. `clockOffsetMs` = server time − client time when the page loaded. */
export function secondsLeft(deadlineIso: string, nowMs: number, clockOffsetMs: number): number {
  return Math.max(0, Math.floor((Date.parse(deadlineIso) - (nowMs + clockOffsetMs)) / 1000));
}

export function formatClock(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function deadlineOf(startedAtIso: string, durationMin: number): string {
  return new Date(Date.parse(startedAtIso) + durationMin * 60_000).toISOString();
}

/** Seconds spent on one question in one sitting are capped, so a forgotten open tab does not distort analysis. */
export const MAX_SECONDS_PER_VISIT = 600;

export function clampVisitSeconds(sec: number): number {
  if (!Number.isFinite(sec) || sec < 0) return 0;
  return Math.min(Math.round(sec), MAX_SECONDS_PER_VISIT);
}

/**
 * Pending saves, one per question, latest state wins. Seconds from several visits are added up until a save
 * succeeds, so a flaky network never loses time or answers.
 */
export interface PendingSave {
  questionId: string;
  chosen: OptionLabel | null;
  /** Typed answer to a numerical-value question; null when cleared. */
  numeric?: string | null;
  /** Options ticked in a one-or-more-correct question. */
  multi?: OptionLabel[];
  marked: boolean;
  addSeconds: number;
}

export function queueSave(queue: Map<string, PendingSave>, s: PendingSave): Map<string, PendingSave> {
  const next = new Map(queue);
  const prev = next.get(s.questionId);
  next.set(s.questionId, { ...s, addSeconds: clampVisitSeconds((prev?.addSeconds ?? 0) + s.addSeconds) });
  return next;
}

export const OPTION_LABELS: OptionLabel[] = ["A", "B", "C", "D"];

/** A list of 1–4 different option letters, as ticked in a one-or-more-correct question. */
export function isLabelList(v: unknown): v is OptionLabel[] {
  return Array.isArray(v) && v.length >= 1 && v.length <= 4 && v.every(isOptionLabel) && new Set(v).size === v.length;
}

export function isOptionLabel(v: unknown): v is OptionLabel {
  return v === "A" || v === "B" || v === "C" || v === "D";
}
