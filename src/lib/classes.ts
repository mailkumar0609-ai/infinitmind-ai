/**
 * Teacher classes: students join with a 6-letter code; the teacher sees CLASS-LEVEL figures only, never one student's
 * answers, and nothing at all below MIN_CLASS_SIZE members (so no single student can be picked out).
 * Pure functions; the server (src/app/class/actions.ts) does the reads with the service role.
 */
import { randomInt } from "node:crypto";

export const MIN_CLASS_SIZE = 5;
/** A concept or slip is shown only when this many students share it. */
export const MIN_SHARED = 3;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I

export function newJoinCode(): string {
  return Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
}

export const normaliseCode = (v: unknown) => String(v ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

export interface MemberData {
  missionsDone: number;
  /** concept name → mastery 0..1, only concepts the student has practised */
  mastery: Record<string, number>;
  /** the student's most repeated slip, if any (misconceptionAgent) */
  slip: string | null;
}

export interface ClassSummary {
  members: number;
  hidden: boolean;
  avgMissions: number | null;
  activeShare: number | null;
  weakest: { name: string; avg: number; students: number }[];
  slips: { slip: string; students: number }[];
}

export function classSummary(members: MemberData[]): ClassSummary {
  const n = members.length;
  if (n < MIN_CLASS_SIZE) return { members: n, hidden: true, avgMissions: null, activeShare: null, weakest: [], slips: [] };
  const by = new Map<string, number[]>();
  for (const m of members) for (const [c, v] of Object.entries(m.mastery)) by.set(c, [...(by.get(c) ?? []), v]);
  const weakest = [...by]
    .filter(([, xs]) => xs.length >= MIN_SHARED)
    .map(([name, xs]) => ({ name, avg: Math.round((100 * xs.reduce((a, b) => a + b, 0)) / xs.length), students: xs.length }))
    .sort((a, b) => a.avg - b.avg || b.students - a.students)
    .slice(0, 5);
  const slipN = new Map<string, number>();
  for (const m of members) if (m.slip) slipN.set(m.slip, (slipN.get(m.slip) ?? 0) + 1);
  const slips = [...slipN].filter(([, k]) => k >= MIN_SHARED).map(([slip, students]) => ({ slip, students })).sort((a, b) => b.students - a.students);
  return {
    members: n,
    hidden: false,
    avgMissions: Math.round((10 * members.reduce((a, m) => a + m.missionsDone, 0)) / n) / 10,
    activeShare: Math.round((100 * members.filter((m) => m.missionsDone > 0).length) / n),
    weakest,
    slips,
  };
}
