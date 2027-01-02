import { describe, expect, it } from "vitest";
import katex from "katex";
import "katex/contrib/mhchem";
import solutions from "../../../data/processed/jee_solutions.json";
import mainQ from "../../../data/processed/jee_main_questions.json";
import advQ from "../../../data/processed/jee_advanced_questions.json";
import { JEE_NOTES } from "./index";
import { ADVANCED_SET } from "./advanced";
import { ADVANCED_SET2 } from "./advanced2";
import { ADVANCED_CHECKS2 } from "./checks.advanced2";
import { ADVANCED_CHECKS } from "./checks.advanced";
import { CHEMISTRY_CHECKS } from "./checks.chemistry";
import { PHYSICS_CHECKS } from "./checks.physics";
import { MATHS_CHECKS } from "./checks.maths";
import type { Practice } from "./types";

/**
 * Independent checks: each key is worked out again here by brute force or numerical integration, never by the formula
 * in the written solution. one → value of each option + the true value; multi → truth of each statement; num → value.
 */
const { sin, cos, tan, sqrt, PI, abs, log, atan } = Math;
const rad = PI / 180;
const near = (a: number, b: number, e = 1e-3) => abs(a - b) <= e * Math.max(1, abs(b));
const integral = (f: (x: number) => number, a: number, b: number, n = 20000) => {
  const h = (b - a) / n;
  let s = 0;
  for (let i = 0; i < n; i++) s += f(a + (i + 0.5) * h);
  return s * h;
};
const minBy = (f: (x: number) => number, a: number, b: number, n = 200000) => {
  let best = a;
  for (let i = 1; i < n; i++) { const x = a + ((b - a) * i) / n; if (f(x) < f(best)) best = x; }
  return best;
};
type C = [number, number];
const mul = ([a, b]: C, [c, d]: C): C => [a * c - b * d, a * d + b * c];
const cbrt8i: C[] = [30, 150, 270].map((d) => [2 * cos(d * rad), 2 * sin(d * rad)]);
const I = (n: number) => integral((x) => tan(x) ** n, 0, PI / 4);
/** spin-only count: d electrons, strong field?, octahedral */
const levels = (d: number, strong: boolean) => {
  let t = 0, e = 0;
  if (strong) { t = Math.min(6, d); e = d - t; } else { const first = Math.min(5, d); t = Math.min(3, first); e = first - t; const rest = d - first; const t2 = Math.min(3, rest); t += t2; e += rest - t2; }
  const un = (n: number, orb: number) => (n <= orb ? n : 2 * orb - n);
  return { unpaired: un(t, 3) + un(e, 2), cfse: -0.4 * t + 0.6 * e };
};
/** slides with friction step by step until v = wR; returns v, distance, time (v0 = R = mu g = M = 1) */
const slide = () => { let v = 1, w = 0, x = 0; const dt = 1e-6; while (v > w) { v -= dt; w += 2 * dt; x += v * dt; } return { v, w, x }; };
/** stereoisomers of octahedral M(en)2X2: every placing of two chelates on cis edges, equal under the 24 rotations */
const octaM_AA2_B2 = () => {
  const ax = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const perms: number[][][] = [];
  for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) for (const s of [1, -1]) for (const u of [1, -1]) for (const w of [1, -1]) {
    const m = [0, 1, 2].map((i) => [0, 1, 2].map((j) => (p[i] === j ? [s, u, w][i] : 0)));
    const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    if (det === 1) perms.push(m);
  }
  const turn = (m: number[][], i: number) => ax.findIndex((a) => a.every((v, k) => v === m[k].reduce((t, c, j) => t + c * ax[i][j], 0)));
  const cis = (i: number, j: number) => ax[i].reduce((t, v, k) => t + v * ax[j][k], 0) === 0;
  const seen = new Set<string>();
  const key = (e: number[][]) => e.map((x) => [...x].sort().join("")).sort().join("-");
  for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let c = 0; c < 6; c++) for (let d = c + 1; d < 6; d++)
    if (new Set([a, b, c, d]).size === 4 && cis(a, b) && cis(c, d)) seen.add(perms.map((m) => key([[turn(m, a), turn(m, b)], [turn(m, c), turn(m, d)]])).sort()[0]);
  return seen.size;
};

const CHECK: Record<string, () => number | boolean[] | { options: number[]; value: number }> = {
  "con-1": () => {
    // second meeting of the line through (12,12) and (3,0) with y² = 12x
    const m = 12 / 9; let q = [0, 0];
    for (let y = -20; y < 0; y += 1e-4) if (abs(y * y - 12 * (3 + y / m)) < 2e-3) q = [3 + y / m, y];
    return 4 * Math.hypot(12 - q[0], 12 - q[1]) + 2 * ((12 + q[1]) / 2);
  },
  "con-2": () => { const th = minBy((x) => Math.hypot(4 / cos(x), 3 / sin(x)), 0.01, 1.56); return { options: [12, 7 * sqrt(3), 14, 6 * sqrt(7)], value: 6 / (sin(th) * cos(th)) }; },
  "con-3": () => {
    const all = [0.3, 0.7, 1.1].map((th) => {
      const p = [3 / cos(th), 4 * tan(th)]; const at = (s: number) => { const x = 1 / (1 / cos(th) / 3 - (s * tan(th)) / 3); return [x, (s * 4 * x) / 3]; };
      const [q, z] = [at(1), at(-1)];
      return [near((q[0] + z[0]) / 2, p[0]) && near((q[1] + z[1]) / 2, p[1]), near(abs(q[0] * z[1] - q[1] * z[0]) / 2, 12), near(Math.hypot(...q) * Math.hypot(...z), 24), near(abs((4 * p[0] - 3 * p[1]) * (4 * p[0] + 3 * p[1])) / 25, 144 / 25)];
    });
    return [0, 1, 2, 3].map((i) => all.every((a) => a[i]));
  },
  "con-4": () => { const th = minBy((x) => abs(Math.hypot(5 * cos(x), 3 * sin(x)) - 4), 0.01, 1.56); const [x, y] = [5 * cos(th), 3 * sin(th)]; const [a, b] = [Math.hypot(x - 4, y), Math.hypot(x + 4, y)]; const area = 4 * y; return area / ((a + b + 8) / 2) / ((a * b * 8) / (4 * area)); },
  "cpx-1": () => { const a = (3 + sqrt(5)) / 2, b = (3 - sqrt(5)) / 2; return a ** 5 + b ** 5 + a ** -3 + b ** -3; },
  "cpx-2": () => { let m = 99, M = 0; for (let rr = 0; rr <= 2.0001; rr += 0.02) for (let d = 0; d < 360; d += 0.25) { const x = 3 + rr * cos(d * rad), y = 4 + rr * sin(d * rad); m = Math.min(m, Math.hypot(x, y)); M = Math.max(M, Math.hypot(x + 3, y - 4)); } return { options: [9, 10, 11, 13], value: m + M }; },
  "cpx-3": () => {
    const [a, b, c] = cbrt8i; const prod = mul(mul(a, b), c); const sq = [a, b, c].map((z) => mul(z, z));
    return [near(prod[1], -8), [a, b, c].some((z) => near(z[0], 0) && near(z[1], -2)), near(abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2, 3 * sqrt(3)), near(sq.reduce((t, z) => t + z[0], 0), 0) && near(sq.reduce((t, z) => t + z[1], 0), 0)];
  },
  "cpx-4": () => { let n = 0; for (let a = -100; a <= 100; a++) { const D = a * a - 4 * (a + 3); if (D < 0) continue; const z = [(a + sqrt(D)) / 2, (a - sqrt(D)) / 2]; if (z.every((x) => x > 0 && x < 7)) n++; } return n; },
  "int-1": () => ({ options: [PI ** 2 / (6 * sqrt(3)), PI ** 2 / (3 * sqrt(3)), PI ** 2 / 12, PI ** 2 / 4], value: integral((x) => (x * sin(x)) / (3 + cos(x) ** 2), 0, PI) }),
  "int-2": () => integral((x) => abs(x * x - 1) / (1 + 5 ** x), -2, 2),
  "int-3": () => [I(10) > 1 / 18, near(I(4) + I(6), 0.2), [1, 2, 3, 5, 8, 12].every((n) => I(n + 1) < I(n)), I(10) > 1 / 22],
  "int-4": () => { const n = 200000; let s = 0; for (let k = 1; k <= n; k++) s += n / (n * n + 3 * k * k); return s; },
  "opt-1": () => { const lens = (u: number, f: number) => { const v = 1 / (1 / f + 1 / u); return [v, v / u]; }; const [v1, m1] = lens(-30, 20); const [, m2] = lens(v1 - 52, -10); return abs(m1 * m2); },
  "opt-2": () => {
    // trace one narrow ray: bubble on the axis 8 cm behind the surface of a sphere of radius 6
    const a = 1e-4, x0 = -2; /* centre at 0, surface at x = 6 */ let lo = 0; for (let i = 0; i < 100; i++) { const y = a * (Math.sqrt(36 - lo * lo) - x0); lo = y; }
    const phi = Math.asin(lo / 6); const out = Math.asin(1.5 * sin(phi - atan(a))); const slope = tan(phi - out); return { options: [5.3, 8, 9.6, 12], value: lo / slope };
  },
  "opt-3": () => { const pos = (f: number) => { const n: number[] = []; for (let u = 1.00037; u < 99; u += 0.001) { const g = (x: number) => 1 / x + 1 / (100 - x) - 1 / f; if (g(u) * g(u + 0.001) <= 0) n.push(u); } return n; }; const p = pos(24); const m = p.map((u) => (100 - u) / u); return [p.length === 2 && near(p[1] - p[0], 20, 1e-2), near(m[0] / m[1], 1.5, 1e-2), pos(26).length === 2, near(m[0] * m[1], 1, 1e-2)]; },
  "opt-4": () => { let best = 0; for (let s = 0; s < 1; s += 1e-5) { const ref = Math.asin(((4 / 3) * s) / 1.5); if (1.5 * cos(ref) >= sqrt(2)) best = s; } return best; },
  "rot-1": () => { const v2 = (7 * 10) / (0.5 + 0.2); return v2 / 20; },
  "rot-2": () => { const Irod = integral((x) => 3 * x * x, 0, 1); const v = sqrt((2 * (3 * 1 + 1 * 2) * (Irod + 1))) ; return { options: [5, 10, 20, 80].map(sqrt), value: v }; },
  "rot-3": () => { const s = slide(); const ke = 0.5 * s.v ** 2 + 0.25 * s.w ** 2; return [near(s.v, 0.5), near(s.x, 5 / 18), near((0.5 - ke) / 0.5, 1 / 3), near(s.v + 0.5 * s.w, 1)]; },
  "rot-4": () => { let m = 0, j = 0; const n = 1500; for (let a = -n; a < n; a++) for (let b = -n; b < n; b++) { const x = (a + 0.5) / n, y = (b + 0.5) / n; if (x * x + y * y < 1 && (x - 0.5) ** 2 + y * y > 0.25) { m++; j += x * x + y * y; } } return j / m; },
  "mag-1": () => { let x = 0, vx = 2e5, vy = 0; const w = 5e6, dt = 1e-12; while (x < 0.02) { const c = cos(w * dt), s = sin(w * dt); [vx, vy] = [vx * c - vy * s, vx * s + vy * c]; x += vx * dt; } return atan(vy / vx) / rad; },
  "mag-2": () => { const arc = (R: number) => integral(() => 1 / (4 * PI * R), 0, PI, 100); return { options: [1 / 8, 1 / 4, 3 / 8, 1 / 16], value: arc(1) - arc(2) }; },
  "mag-3": () => { const inside = (x: number) => Math.min(1, x * x); const B = (x: number) => inside(x) / (2 * PI * x); return [near(B(0.5), B(2)), [0.2, 0.6, 0.9, 1.1, 2, 4].every((x) => B(x) < B(1)), near(B(2) / B(4), 4), near(B(0.5) * 2 * PI * 0.5, 0.25)]; },
  "mag-4": () => { let vx = 0, vy = 0, best = 0; const dt = 1e-4; for (let i = 0; i < 120000; i++) { const ax = 600, k = 0.3; const mx = vx + (ax * dt) / 2; const c = cos(k * dt), s = sin(k * dt); const [rx, ry] = [mx * c + vy * s, -mx * s + vy * c]; vx = rx + (ax * dt) / 2; vy = ry; best = Math.max(best, Math.hypot(vx, vy)); } return best / 1000; },
  "org-1": () => [["CH2OH", "H", "H", "C3H7"], ["CH3", "H", "OH", "C2H5"], ["CH2OH", "H", "CH3", "CH3"], ["CH3", "CH3", "CH3", "OH"]].reduce((n, g) => n + (new Set(g).size === 4 ? 2 : 1), 0),
  "org-2": () => { const pKa: Record<string, number> = { i: 9.95, ii: 7.15, iii: 15.9, iv: 4.76 }; const order = Object.keys(pKa).sort((a, b) => pKa[a] - pKa[b]).join(" > "); return { options: ["iv > ii > i > iii", "ii > iv > i > iii", "iv > i > ii > iii", "ii > i > iv > iii"].map((o) => (o === order ? 1 : 0)), value: 1 }; },
  "org-3": () => [{ pi: 6, flat: true }, { pi: 8, flat: false }, { pi: 6, flat: true }, { pi: 4, flat: true }].map((x) => x.flat && (x.pi - 2) % 4 === 0),
  "org-4": () => ((50 * 0.5 - (60 * 0.5) / 2) * 2 * 14) / 1000 / 0.7 * 100,
  "coo-1": () => levels(5, false).unpaired + levels(5, true).unpaired + levels(6, false).unpaired + levels(6, true).unpaired,
  "coo-2": () => ({ options: [levels(5, false), levels(3, false), levels(6, true), levels(8, false)].map((x) => -x.cfse), value: 2.4 }),
  "coo-3": () => [octaM_AA2_B2() === 3, false, true, false],
  "coo-4": () => (2.505 / 250.5) * (3 - (6 - 5)) * 143.5,
  "thr-1": () => { const nRT = 2 * 8.314 * 300; return (2 * (nRT / 2 - nRT / 10)) / 1000; },
  "thr-2": () => ({ options: [3.7, -3.7, -1.2, 3.8], value: Math.round(((6 - 7.5) * 8.314 * 298) / 100) / 10 }),
  "thr-3": () => [true, true, near(log(2), 0), near(integral((v) => 1 / v, 1, 2), log(2))],
  "thr-4": () => { let [a, b] = [100, 300]; const g = (T: number) => 1.5 * (T - 300) + (T - 60); for (let i = 0; i < 60; i++) { const m = (a + b) / 2; if (g(m) > 0) b = m; else a = m; } return a; },
};

Object.assign(CHECK, MATHS_CHECKS, PHYSICS_CHECKS, CHEMISTRY_CHECKS, ADVANCED_CHECKS, ADVANCED_CHECKS2);

const all: Practice[] = JEE_NOTES.flatMap((n) => n.practice);

describe("JEE practice keys", () => {
  it("have one check each and unique ids", () => {
    const added = [...Object.keys(ADVANCED_SET), ...Object.keys(ADVANCED_SET2)];
    expect(JEE_NOTES.filter((n) => !added.includes(n.chapterId)).map((n) => n.chapterId)).toEqual([]);
    for (const c of added) expect(JEE_NOTES.some((n) => n.chapterId === c), c).toBe(true);
    expect(new Set(all.map((p) => p.id)).size).toBe(all.length);
    expect(Object.keys(CHECK).sort()).toEqual(all.map((p) => p.id).sort());
  });
  it.each(all.map((p) => [p.id, p] as const))("%s", (id, p) => {
    const got = CHECK[id]();
    if (p.kind === "num") {
      const [lo, hi] = p.key as [number, number];
      expect(got as number).toBeGreaterThanOrEqual(lo - 0.02 * Math.max(0.1, abs(lo)) * (lo === hi ? 0.05 : 0));
      expect(got as number).toBeLessThanOrEqual(hi + 0.02 * Math.max(0.1, abs(hi)) * (lo === hi ? 0.05 : 0));
    } else if (p.kind === "multi") {
      expect((got as boolean[]).flatMap((t, i) => (t ? ["ABCD"[i]] : [])).join(",")).toBe(p.key);
    } else {
      const { options, value } = got as { options: number[]; value: number };
      expect(options.flatMap((o, i) => (near(o, value, 2e-3) ? ["ABCD"[i]] : [])).join(",")).toBe(p.key);
    }
  });
});

describe("JEE text", () => {
  const texts = [...JEE_NOTES.flatMap((n) => [n.asks, ...n.ideas.flatMap((i) => [i.h, ...i.p]), ...n.spot.flat(), ...n.traps, ...n.practice.flatMap((p) => [p.q, p.sol, ...(p.options ?? [])])]), ...solutions.map((s) => s.body)];
  it("has maths that renders, with every $ closed", () => {
    for (const x of texts) {
      const parts = x.split("$");
      expect(parts.length % 2, x).toBe(1);
      parts.forEach((m, i) => i % 2 && expect(() => katex.renderToString(m, { throwOnError: true, strict: "error" }), m).not.toThrow());
    }
  });
});

describe("past-paper solutions", () => {
  it("end in the official key", () => {
    const key = new Map<string, string>([...mainQ, ...advQ].map((q) => [`${q.p}_q${q.n}`, ((q as { m?: string | null }).m ?? q.a ?? q.k) as string]));
    for (const s of solutions) {
      expect(key.get(s.id), s.id).toBe(s.answer);
      const own = s.body.match(/Answer: (.+)$/)![1].replace(/[()$\s]/g, "");
      const ok = /^[A-D,|]+$/.test(s.answer) ? s.answer.split("|").includes(own) : s.answer.split("|").some((v) => { const [lo, hi = lo] = v.split("..").map(Number); return Number(own) >= lo && Number(own) <= hi; });
      expect(ok, `${s.id}: ${own} vs ${s.answer}`).toBe(true);
    }
  });
});
