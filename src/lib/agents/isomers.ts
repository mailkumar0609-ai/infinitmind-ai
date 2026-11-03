/**
 * "How many structural isomers does C4H8 / C4H10O / C5H12 … have?" Counted by CODE: every connected molecular graph with
 * the right valences (C4, N3, O2, S2, halogens 1, bond orders 1-3) is generated, and graphs that are the same molecule are
 * merged using a canonical string. Up to 7 non-hydrogen atoms. The count is by connectivity: it includes ring forms,
 * enols, and double bonds in rings, and does not separate E/Z or optical isomers. A textbook may count fewer, so the
 * line written into the question says exactly what was counted.
 */

const VALENCE: Record<string, number> = { C: 4, N: 3, O: 2, S: 2, F: 1, Cl: 1, Br: 1, I: 1 };
export const ISOMER_MAX_ATOMS = 7;
const NODE_LIMIT = 3_000_000;

export function parseFormula(text: string): Record<string, number> | null {
  if (!/^(?:[A-Z][a-z]?\d*)+$/.test(text)) return null;
  const out: Record<string, number> = {};
  for (const m of text.matchAll(/([A-Z][a-z]?)(\d*)/g)) out[m[1]] = (out[m[1]] ?? 0) + (m[2] ? Number(m[2]) : 1);
  return out;
}

export interface IsomerCount {
  formula: string;
  total: number;
  openChain: number;
  ring: number;
}

/** null when the formula is outside what is supported or has no molecule. */
export function countIsomers(formula: string): IsomerCount | null {
  const f = parseFormula(formula);
  if (!f || !f.C) return null;
  const h = f.H ?? 0;
  const els: string[] = [];
  for (const [el, n] of Object.entries(f)) {
    if (el === "H") continue;
    if (!VALENCE[el] || n > ISOMER_MAX_ATOMS) return null;
    for (let i = 0; i < n; i++) els.push(el);
  }
  const n = els.length;
  if (n > ISOMER_MAX_ATOMS) return null;
  if (n === 1) return h === 4 && els[0] === "C" ? { formula, total: 1, openChain: 1, ring: 0 } : null;
  const val = els.map((e) => VALENCE[e]);
  const twice = val.reduce((a, b) => a + b, 0) - h;
  if (twice < 0 || twice % 2 !== 0 || twice / 2 < n - 1) return null;
  const budget = twice / 2;
  const pairs: [number, number][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) pairs.push([i, j]);
  const order = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  const used = new Array<number>(n).fill(0);
  const seen = new Map<string, boolean>(); // canonical string → has a ring
  let nodes = 0;
  let aborted = false;

  const connected = (): boolean => {
    const reach = new Set([0]);
    const todo = [0];
    while (todo.length) {
      const a = todo.pop()!;
      for (let b = 0; b < n; b++) if (order[a][b] > 0 && !reach.has(b)) {
        reach.add(b);
        todo.push(b);
      }
    }
    return reach.size === n;
  };
  const canon = (): string => {
    const unfold = (at: number, from: number, depth: number): string => {
      const s = els[at] + (val[at] - used[at]);
      if (depth === 0) return s;
      const kids: string[] = [];
      for (let b = 0; b < n; b++) if (b !== from && order[at][b] > 0) kids.push(order[at][b] + unfold(b, at, depth - 1));
      return s + "(" + kids.sort().join(",") + ")";
    };
    let best = "";
    for (let r = 0; r < n; r++) {
      const s = unfold(r, -1, n - 1);
      if (best === "" || s < best) best = s;
    }
    return best;
  };
  const rec = (k: number, left: number): void => {
    if (aborted) return;
    if (++nodes > NODE_LIMIT) { aborted = true; return; }
    if (left === 0) {
      if (connected()) {
        const key = canon();
        if (!seen.has(key)) {
          let links = 0;
          for (const [a, b] of pairs) if (order[a][b] > 0) links++;
          seen.set(key, links - n + 1 > 0);
        }
      }
      return;
    }
    if (k === pairs.length) return;
    const [a, b] = pairs[k];
    for (let o = Math.min(3, left, val[a] - used[a], val[b] - used[b]); o >= 0; o--) {
      order[a][b] = order[b][a] = o;
      used[a] += o; used[b] += o;
      rec(k + 1, left - o);
      used[a] -= o; used[b] -= o;
    }
    order[a][b] = order[b][a] = 0;
  };
  rec(0, budget);
  if (aborted) return null;
  let ring = 0;
  for (const hasRing of seen.values()) if (hasRing) ring++;
  return seen.size === 0 ? null : { formula, total: seen.size, openChain: seen.size - ring, ring };
}

export function isomerLine(c: IsomerCount): string {
  return (
    `Structural isomers of ${c.formula}, counted by code (connectivity only: ring forms, enols and ethers included; E/Z and optical isomers not separated): ` +
    `${c.total}` + ` (${c.openChain} without a ring, ${c.ring} with a ring)` + "."
  );
}

/** Finds "isomers" + a molecular formula in a question and returns the line to add, or null. */
export function isomerFactFor(question: string): string | null {
  if (!/isomer/i.test(question)) return null;
  const m = question.match(/\bC\d*H\d*(?:[A-Z][a-z]?\d*)*/);
  if (!m) return null;
  const c = countIsomers(m[0]);
  return c ? isomerLine(c) : null;
}
