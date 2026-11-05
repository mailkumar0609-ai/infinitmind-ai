import { createHash } from "node:crypto";
import { EXPERIMENTS, type Experiment } from "@/config/experiments";

/** The arm a student is in: the decided winner, else a stable hash of (experiment, student). */
export function armFor(studentId: string, exp: Experiment, winners: Record<string, string | null> = {}): string {
  if (!exp.active) return exp.fallback;
  const w = winners[exp.name];
  if (w && w in exp.arms) return w;
  const keys = Object.keys(exp.arms).sort();
  const h = createHash("sha256").update(`${exp.name}:${studentId}`).digest();
  return keys[h.readUInt32BE(0) % keys.length];
}

/** Every experiment's arm and value for one student. */
export function armsFor(studentId: string, winners: Record<string, string | null> = {}, list = EXPERIMENTS) {
  const arms: Record<string, string> = {};
  const values: Record<string, number> = {};
  for (const e of list) {
    const a = armFor(studentId, e, winners);
    arms[e.name] = a;
    values[e.name] = e.arms[a];
  }
  return { arms, values };
}
