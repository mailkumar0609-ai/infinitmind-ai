/**
 * DC circuit solver (no model): the model only lists the parts of the circuit in the photo, and this code computes the
 * answer by nodal analysis (modified nodal analysis, as in circuit simulators). Works for series/parallel networks,
 * bridges and several batteries. Parts: R (resistor, ohms), V (battery/cell, volts, `a` = + terminal, `b` = − terminal;
 * an internal resistance is listed as its own R), W (plain wire). Questions: the current through a part, the voltage
 * across a part, or the equivalent resistance between two points.
 */

export type PartType = "R" | "V" | "W";
export interface Part {
  id: string;
  type: PartType;
  a: string;
  b: string;
  value: number;
}
export type CircuitAsk = { kind: "current"; id: string } | { kind: "voltage"; id: string } | { kind: "resistance"; a: string; b: string };
export interface Circuit {
  parts: Part[];
  ask: CircuitAsk;
}

const NAME = /^[A-Za-z0-9_+-]{1,12}$/;
export const MAX_PARTS = 40;

/** Reads the model's circuit; null when anything is missing or out of range. */
export function parseCircuit(raw: unknown): Circuit | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (!Array.isArray(o.parts) || o.parts.length === 0 || o.parts.length > MAX_PARTS) return null;
  const parts: Part[] = [];
  const ids = new Set<string>();
  for (const p of o.parts) {
    if (!p || typeof p !== "object") return null;
    const q = p as Record<string, unknown>;
    const type = String(q.type ?? "").toUpperCase();
    const id = String(q.id ?? "").trim();
    const a = String(q.a ?? "").trim();
    const b = String(q.b ?? "").trim();
    const value = type === "W" ? 0 : Number(q.value);
    if (!["R", "V", "W"].includes(type) || !NAME.test(id) || ids.has(id) || !NAME.test(a) || !NAME.test(b) || a === b) return null;
    if (type !== "W" && !(Number.isFinite(value) && value > 0 && value < 1e9)) return null;
    ids.add(id);
    parts.push({ id, type: type as PartType, a, b, value });
  }
  const ask = o.ask as Record<string, unknown> | undefined;
  if (!ask) return null;
  const kind = String(ask.kind ?? "");
  if ((kind === "current" || kind === "voltage") && ids.has(String(ask.id ?? ""))) return { parts, ask: { kind, id: String(ask.id) } };
  if (kind === "resistance" && NAME.test(String(ask.a ?? "")) && NAME.test(String(ask.b ?? "")) && ask.a !== ask.b) {
    return { parts, ask: { kind, a: String(ask.a), b: String(ask.b) } };
  }
  return null;
}

/** Solves A x = b by Gaussian elimination with partial pivoting; throws when the circuit has no unique solution. */
function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) throw new Error("The circuit has no single solution (a battery is shorted or a loop has only batteries)");
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      if (f !== 0) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

/** Node voltages and battery currents for a set of parts, with `ground` at 0 V. */
function analyse(parts: Part[], ground: string): { v: (node: string) => number; sourceCurrent: (id: string) => number } {
  // plain wires join their two points into one node
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    const p = parent.get(x)!;
    if (p === x) return x;
    const r = find(p);
    parent.set(x, r);
    return r;
  };
  for (const p of parts) {
    find(p.a);
    find(p.b);
    if (p.type === "W") parent.set(find(p.a), find(p.b));
  }
  const g = find(ground);
  const nodes = [...new Set([...parent.keys()].map(find))].filter((n) => n !== g);
  const idx = new Map(nodes.map((n, i) => [n, i]));
  const sources = parts.filter((p) => p.type === "V");
  const n = nodes.length;
  const size = n + sources.length;
  const A = Array.from({ length: size }, () => new Array<number>(size).fill(0));
  const rhs = new Array<number>(size).fill(0);
  const at = (node: string) => idx.get(find(node));
  // a tiny leak to ground keeps parts that float free of the battery from making the system unsolvable
  for (let i = 0; i < n; i++) A[i][i] += 1e-12;
  for (const p of parts) {
    if (p.type !== "R") continue;
    const i = at(p.a);
    const j = at(p.b);
    const c = 1 / p.value;
    if (i !== undefined) A[i][i] += c;
    if (j !== undefined) A[j][j] += c;
    if (i !== undefined && j !== undefined) {
      A[i][j] -= c;
      A[j][i] -= c;
    }
  }
  sources.forEach((s, k) => {
    const i = at(s.a);
    const j = at(s.b);
    const row = n + k;
    if (i !== undefined) {
      A[i][row] += 1;
      A[row][i] += 1;
    }
    if (j !== undefined) {
      A[j][row] -= 1;
      A[row][j] -= 1;
    }
    rhs[row] = s.value;
  });
  const x = size ? solveLinear(A, rhs) : [];
  return {
    v: (node) => {
      const i = at(node);
      return i === undefined ? 0 : x[i];
    },
    sourceCurrent: (id) => x[n + sources.findIndex((s) => s.id === id)],
  };
}

/** The answer to the circuit's question: amperes, volts or ohms (always positive; direction is not asked). */
export function solveCircuit(c: Circuit): { value: number; unit: "A" | "V" | "Ω" } {
  const points = new Set(c.parts.flatMap((p) => [p.a, p.b]));
  if (c.ask.kind === "resistance") {
    const { a, b } = c.ask;
    if (!points.has(a) || !points.has(b)) throw new Error("The points asked about are not in the circuit");
    // batteries do not count for resistance between two points: they are shorted, and 1 V is put across a and b
    const passive: Part[] = c.parts.map((p) => (p.type === "V" ? { ...p, type: "W" as const, value: 0 } : p));
    const r = analyse([...passive, { id: "__test", type: "V", a, b, value: 1 }], b);
    const i = Math.abs(r.sourceCurrent("__test"));
    if (!(i > 1e-9)) throw new Error("No path between the two points");
    return { value: 1 / i, unit: "Ω" };
  }
  const part = c.parts.find((p) => p.id === (c.ask as { id: string }).id)!;
  const battery = c.parts.find((p) => p.type === "V");
  if (!battery) throw new Error("There is no battery in the circuit");
  const r = analyse(c.parts, battery.b);
  if (c.ask.kind === "voltage") return { value: Math.abs(r.v(part.a) - r.v(part.b)), unit: "V" };
  if (part.type === "V") return { value: Math.abs(r.sourceCurrent(part.id)), unit: "A" };
  if (part.type === "R") return { value: Math.abs(r.v(part.a) - r.v(part.b)) / part.value, unit: "A" };
  throw new Error("Current through a plain wire is not asked this way; ask for the current through a part next to it");
}

/** The numbers the circuit uses (for the check that every number comes from the question). */
export const circuitNumbers = (c: Circuit): number[] => c.parts.filter((p) => p.type !== "W").map((p) => p.value);
