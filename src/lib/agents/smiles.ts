/**
 * Organic structures from a photo. The vision model writes each drawn structure as SMILES; CODE parses it, rejects
 * impossible valences, and computes the facts NEET asks about (molecular formula, sigma and pi bonds, sp/sp2/sp3
 * carbons, rings, degrees of unsaturation). The student sees these facts on the "check what we read" screen next to the
 * question, so a misread structure is visible before solving. No dependency: a small parser for the common subset
 * (organic-subset atoms, brackets, branches, rings, double/triple/aromatic bonds; stereo marks are ignored).
 */

const MAX_VALENCE: Record<string, number[]> = {
  B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1],
};
const AROMATIC = new Set(["b", "c", "n", "o", "p", "s"]);
const BRACKET_OK = new Set([...Object.keys(MAX_VALENCE), "H", "Na", "K", "Li", "Mg", "Ca", "Al", "Zn", "Fe", "Cu", "Ag", "Si"]);

interface Atom {
  el: string;
  aromatic: boolean;
  bracket: boolean;
  hExplicit: number;
  charge: number;
  /** sum of bond orders to other heavy atoms (aromatic bond = 1; the shared pi electron is added in `valenceUsed`) */
  order: number;
  pi: number;
  neighbours: number;
  h: number;
}

export interface StructureFacts {
  smiles: string;
  formula: string;
  carbons: number;
  sigma: number;
  pi: number;
  sp: number;
  sp2: number;
  sp3: number;
  rings: number;
  unsaturation: number;
  /** sp3 carbons whose four substituents all differ (substituents compared 7 bonds deep) */
  chiral: number;
  /** C=C bonds outside rings whose two ends each carry two different groups (cis/trans possible) */
  ez: number;
}

/** null when the text is not a valid structure (bad syntax, impossible valence, too big). */
export function analyseSmiles(raw: string): StructureFacts | null {
  const smiles = raw.replace(/\s+/g, "");
  if (smiles.length === 0 || smiles.length > 200 || smiles.includes(".")) return null;
  const atoms: Atom[] = [];
  const edges: { a: number; b: number; order: number; aromatic: boolean }[] = [];
  const stack: number[] = [];
  const open = new Map<string, { atom: number; order: number | null }>();
  let prev = -1;
  let bond: number | null = null;
  let i = 0;
  const addAtom = (a: Omit<Atom, "order" | "pi" | "neighbours" | "h">): boolean => {
    const idx = atoms.length;
    atoms.push({ ...a, order: 0, pi: 0, neighbours: 0, h: 0 });
    if (prev >= 0) edges.push({ a: prev, b: idx, order: bond ?? 1, aromatic: bond === null && a.aromatic && atoms[prev].aromatic });
    prev = idx;
    bond = null;
    return atoms.length <= 60;
  };
  while (i < smiles.length) {
    const c = smiles[i];
    if (c === "-" || c === "/" || c === "\\") { bond = 1; i++; continue; }
    if (c === "=") { bond = 2; i++; continue; }
    if (c === "#") { bond = 3; i++; continue; }
    if (c === ":") { bond = 1; i++; continue; }
    if (c === "(") { if (prev < 0) return null; stack.push(prev); i++; continue; }
    if (c === ")") { const p = stack.pop(); if (p === undefined) return null; prev = p; i++; continue; }
    if (/[0-9%]/.test(c)) {
      let key = c;
      if (c === "%") { key = smiles.slice(i + 1, i + 3); i += 2; if (!/^\d\d$/.test(key)) return null; }
      i++;
      if (prev < 0) return null;
      const o = open.get(key);
      if (!o) open.set(key, { atom: prev, order: bond });
      else {
        if (o.atom === prev) return null;
        const order = bond ?? o.order ?? 1;
        edges.push({ a: o.atom, b: prev, order, aromatic: bond === null && o.order === null && atoms[o.atom].aromatic && atoms[prev].aromatic });
        open.delete(key);
      }
      bond = null;
      continue;
    }
    if (c === "[") {
      const end = smiles.indexOf("]", i);
      if (end < 0) return null;
      const m = smiles.slice(i + 1, end).match(/^(\d*)([A-Z][a-z]?|[bcnops])(@{0,2})(?:H(\d?))?([+-]{1,2}\d?)?$/);
      if (!m) return null;
      const aromatic = /^[a-z]/.test(m[2]);
      const el = aromatic ? m[2].toUpperCase() : m[2];
      if (!BRACKET_OK.has(el)) return null;
      const h = m[4] !== undefined ? (m[4] === "" ? 1 : Number(m[4])) : smiles.slice(i + 1, end).includes("H") ? 1 : 0;
      const ch = m[5] ? (m[5][0] === "+" ? 1 : -1) * (m[5].length > 1 && /\d/.test(m[5][1]) ? Number(m[5][1]) : m[5].length) : 0;
      if (!addAtom({ el, aromatic, bracket: true, hExplicit: h, charge: ch })) return null;
      i = end + 1;
      continue;
    }
    const two = smiles.slice(i, i + 2);
    let el = "";
    if (two === "Cl" || two === "Br") el = two;
    else if (/[BCNOPSFI]/.test(c)) el = c;
    else if (AROMATIC.has(c)) el = c;
    else return null;
    i += el.length;
    const aromatic = AROMATIC.has(el);
    if (!addAtom({ el: aromatic ? el.toUpperCase() : el, aromatic, bracket: false, hExplicit: 0, charge: 0 })) return null;
  }
  if (atoms.length === 0 || stack.length > 0 || open.size > 0 || bond !== null) return null;

  for (const e of edges) {
    const A = atoms[e.a], B = atoms[e.b];
    A.order += e.order; B.order += e.order;
    A.neighbours++; B.neighbours++;
    if (e.order > 1) { A.pi += e.order - 1; B.pi += e.order - 1; }
  }
  let aromaticPi = 0;
  for (const a of atoms) {
    // an aromatic C or ring N in the organic subset gives one pi electron; a bracket [nH] gives a lone pair instead
    const piElectron = a.aromatic && (a.el === "C" || a.el === "B" || (a.el === "N" && !a.bracket) || (a.el === "P" && !a.bracket)) ? 1 : 0;
    if (piElectron) { aromaticPi++; a.pi += 1; }
    const used = a.order + piElectron;
    if (a.bracket) a.h = a.hExplicit;
    else {
      const allowed = MAX_VALENCE[a.el];
      if (!allowed) return null;
      const v = allowed.find((x) => x >= used);
      if (v === undefined) return null;
      a.h = v - used;
    }
  }
  if (aromaticPi % 2 !== 0) return null;

  const count: Record<string, number> = {};
  let hTotal = 0;
  for (const a of atoms) { count[a.el] = (count[a.el] ?? 0) + 1; hTotal += a.h; }
  if (hTotal > 0) count.H = hTotal;
  const order = ["C", "H", ...Object.keys(count).filter((k) => k !== "C" && k !== "H").sort()];
  const formula = order.filter((k) => count[k]).map((k) => k + (count[k] > 1 ? count[k] : "")).join("");

  const sigma = edges.length + hTotal;
  const pi = edges.reduce((s, e) => s + (e.order > 1 ? e.order - 1 : 0), 0) + aromaticPi / 2;
  let sp = 0, sp2 = 0, sp3 = 0;
  for (const a of atoms) {
    if (a.el !== "C") continue;
    if (a.pi >= 2) sp++;
    else if (a.pi === 1) sp2++;
    else sp3++;
  }
  const rings = edges.length - atoms.length + 1;
  const halogens = (count.F ?? 0) + (count.Cl ?? 0) + (count.Br ?? 0) + (count.I ?? 0);
  const unsaturation = (2 * (count.C ?? 0) + 2 + (count.N ?? 0) + (count.P ?? 0) - hTotal - halogens) / 2;
  const adj: { to: number; tag: string }[][] = atoms.map(() => []);
  for (const e of edges) {
    const tag = e.aromatic ? "a" : String(e.order);
    adj[e.a].push({ to: e.b, tag });
    adj[e.b].push({ to: e.a, tag });
  }
  const sig = (at: number, from: number, depth: number): string => {
    const a = atoms[at];
    const head = `${a.el}${a.charge}${a.h ? `H${a.h}` : ""}`;
    if (depth === 0) return head;
    const kids = adj[at].filter((n) => n.to !== from).map((n) => n.tag + sig(n.to, at, depth - 1));
    return `${head}(${kids.sort().join(",")})`;
  };
  let chiral = 0;
  atoms.forEach((a, idx) => {
    if (a.el !== "C" || a.pi > 0 || a.bracket || a.neighbours + a.h !== 4) return;
    const subs = adj[idx].map((n) => n.tag + sig(n.to, idx, 7));
    if (a.h === 1) subs.push("H");
    else if (a.h > 1) return;
    if (new Set(subs).size === 4) chiral++;
  });
  const inRing = (x: number, y: number): boolean => {
    const reach = new Set([x]);
    const todo = [x];
    while (todo.length) {
      const a = todo.pop()!;
      for (const n of adj[a]) if (!(a === x && n.to === y) && !(a === y && n.to === x) && !reach.has(n.to)) {
        reach.add(n.to);
        todo.push(n.to);
      }
    }
    return reach.has(y);
  };
  let ez = 0;
  for (const e of edges) {
    if (e.order !== 2 || atoms[e.a].el !== "C" || atoms[e.b].el !== "C" || inRing(e.a, e.b)) continue;
    const ends = [e.a, e.b].map((end, k) => {
      const other = k === 0 ? e.b : e.a;
      const subs = adj[end].filter((n) => n.to !== other).map((n) => n.tag + sig(n.to, end, 7));
      for (let h = 0; h < atoms[end].h; h++) subs.push("H");
      return subs.length === 2 && subs[0] !== subs[1];
    });
    if (ends[0] && ends[1]) ez++;
  }
  return { smiles, formula, carbons: count.C ?? 0, sigma, pi, sp, sp2, sp3, rings, unsaturation, chiral, ez };
}

/** One line for the question text: the SMILES the model read and what code computed from it. */
export function structureLine(f: StructureFacts): string {
  return (
    `Structure read as SMILES ${f.smiles}: formula ${f.formula}; ${f.sigma} sigma and ${f.pi} pi bonds; ` +
    `${f.sp} sp, ${f.sp2} sp2, ${f.sp3} sp3 carbons; ${f.rings} ring${f.rings === 1 ? "" : "s"}; degree of unsaturation ${f.unsaturation}; ${f.chiral} chiral carbon${f.chiral === 1 ? "" : "s"}; ${f.ez} double bond${f.ez === 1 ? "" : "s"} with cis-trans isomerism; at most ${2 ** (f.chiral + f.ez)} stereoisomers (fewer if the molecule is meso or symmetric).`
  );
}
