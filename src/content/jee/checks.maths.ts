/** Second way to each answer in maths2.ts: counting every case, or numerical work. Used only by verify.test.ts. */
type Out = number | boolean[] | { options: number[]; value: number };
const { sin, cos, tan, sqrt, PI, abs, log, atan, asin, acos } = Math;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const sum = (x: number[]) => x.reduce((a, b) => a + b, 0);
const integral = (f: (x: number) => number, a: number, b: number, n = 40000) => { const h = (b - a) / n; let s = 0; for (let i = 0; i < n; i++) s += f(a + (i + 0.5) * h); return s * h; };
const ode = (f: (x: number, y: number) => number, x: number, y: number, X: number, n = 4000) => { const h = (X - x) / n; for (let i = 0; i < n; i++) { const a = f(x, y), b = f(x + h / 2, y + (h * a) / 2), c = f(x + h / 2, y + (h * b) / 2), d = f(x + h, y + h * c); y += (h * (a + 2 * b + 2 * c + d)) / 6; x += h; } return y; };
const words = (k: number, n: number) => { let out: number[][] = [[]]; for (let i = 0; i < n; i++) out = out.flatMap((w) => range(0, k - 1).map((x) => [...w, x])); return out; };
const mm = (a: number[][], b: number[][]) => a.map((r) => b[0].map((_, j) => sum(r.map((x, k) => x * b[k][j]))));
const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
const adj = (m: number[][]) => range(0, 2).map((i) => range(0, 2).map((j) => { const [a, b] = [0, 1, 2].filter((x) => x !== j), [c, d] = [0, 1, 2].filter((x) => x !== i); return (i + j) % 2 ? -(m[a][c] * m[b][d] - m[a][d] * m[b][c]) : m[a][c] * m[b][d] - m[a][d] * m[b][c]; }));
const least = (f: (x: number) => number, a: number, b: number, n = 400000) => { let m = Infinity; for (let i = 1; i < n; i++) m = Math.min(m, f(a + ((b - a) * i) / n)); return m; };

export const MATHS_CHECKS: Record<string, () => Out> = {
  "set-1": () => range(1, 255).filter((m) => range(1, 8).some((k) => m & (1 << (k - 1)) && k % 2 === 0)).length,
  "set-2": () => { let n = 0; for (let a = 0; a < 32; a++) for (let b = 0; b < 32; b++) if (!(a & b) && (a | b) !== 31) n++; return n; },
  "fun-1": () => range(-50, 50).filter((x) => x > -2 && 6 + x - x * x >= 0 && log(x + 2) !== 0).length,
  "fun-2": () => { const f = (x: number) => x / (x * x + x + 1); return -least((x) => -f(x), -20, 20) - least(f, -20, 20); },
  "tri-1": () => { const g = (x: number) => cos(2 * x) - sin(x); let n = 0; const h = 1e-4; for (let x = h / 3; x < 3 * PI - h; x += h) { if (g(x) * g(x + h) < 0) n++; else if (abs(g(x)) < 1e-7 && abs(g(x)) < abs(g(x - h)) && abs(g(x)) <= abs(g(x + h))) n++; } return n; },
  "tri-2": () => { const M = -least((x) => -(5 * sin(x) + 3 * cos(x - PI / 3)), 0, 2 * PI, 2000000); for (let b = 1; b < 60; b++) for (let a = 0; a < 60; a++) if (abs(a + b * sqrt(3) - M * M) < 1e-7) return a + b; return -1; },
  "pnc-1": () => range(1000, 5999).filter((n) => { const s = String(n); return n % 3 === 0 && new Set(s).size === 4 && [...s].every((c) => c <= "5"); }).length,
  "pnc-2": () => words(3, 5).filter((w) => { const c = [0, 1, 2].map((b) => w.filter((x) => x === b).length); return c.every(Boolean) && c[0] > c[1]; }).length,
  "bin-1": () => { let p = new Map([[0, 1]]); for (let i = 0; i < 12; i++) { const q = new Map<number, number>(); for (const [e, c] of p) { q.set(e + 2, (q.get(e + 2) ?? 0) + 2 * c); q.set(e - 1, (q.get(e - 1) ?? 0) - c); } p = q; } return p.get(0)!; },
  "bin-2": () => { let x = 1; for (let i = 0; i < 2027; i++) x = (x * 7) % 25; return x; },
  "seq-1": () => sum(range(1, 10).map((k) => k * 2 ** k)),
  "seq-2": () => sum(range(1, 9).map((k) => (2 * k + 1) / (k * k * (k + 1) ** 2))),
  "lin-1": () => { let b = [9, 99]; for (let p = 0; p <= 6; p += 1e-4) { const l = Math.hypot(p - 1, 3) + Math.hypot(5 - p, 1); if (l < b[1]) b = [p, l]; } return Math.round((b[0] + b[1] ** 2) * 1000) / 1000; },
  "lin-2": () => least((a) => a + 3 / (1 - 2 / a), 2.001, 50),
  "lim-1": () => { const x = 0.01; return Math.round(((1 - cos(1 - cos(2 * x))) / x ** 4) * 1000) / 1000; },
  "lim-2": () => { const x = 1e-5; return (Math.E - Math.exp(Math.log1p(x) / x)) / x; },
  "sta-1": () => { const d = [8, ...range(1, 9).map(() => 0)]; const rest = 92 / 9, s = sqrt((1040 - 64) / 9 - rest * rest); for (let i = 1; i <= 9; i++) d[i] = i === 9 ? rest : rest + (i % 2 ? 1 : -1) * s * sqrt(9 / 8); d[0] = 12; const m = sum(d) / 10; return sum(d.map((x) => (x - m) ** 2)) / 10; },
  "sta-2": () => { for (let a = 0; a <= 20; a += 0.5) { const d = [3, 5, 7, a, 20 - a]; if (abs(sum(d.map((x) => (x - 7) ** 2)) / 5 - 9.2) < 1e-9) return a * (20 - a); } return -1; },
  "rel-1": () => { let n = 0; for (let m = 0; m < 64; m++) { const p = [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]]; const R = (a: number, b: number) => a === b || !!(m & (1 << p.findIndex(([x, y]) => x === Math.min(a, b) && y === Math.max(a, b)))); if (R(0, 1) && words(4, 3).every(([a, b, c]) => !(R(a, b) && R(b, c)) || R(a, c))) n++; } return n; },
  "rel-2": () => words(4, 4).filter((f) => f.every((y, x) => f[y] === x)).length,
  "inv-1": () => ({ options: [7 * PI - 20, 0, PI, 20 - 6 * PI], value: asin(sin(10)) + acos(cos(10)) }),
  "inv-2": () => tan(sum(range(1, 9).map((n) => atan(1 / (n * n + n + 1))))),
  "mat-1": () => { let p = [[1, 0], [0, 1]], s = 0; for (let i = 0; i < 10; i++) { p = mm(p, [[1, 2], [0, 1]]); s += sum(p.flat()); } return s; },
  "mat-2": () => words(3, 6).filter((w) => { const [a, b, c, d, e, f] = w.map((x) => x - 1); const m = mm([[a, b, c], [b, d, e], [c, e, f]], [[a, b, c], [b, d, e], [c, e, f]]); return m[0][0] + m[1][1] + m[2][2] === 4; }).length,
  "det-1": () => sum(range(-50, 50).filter((k) => { const A = [[1, 1, k], [1, k, 1], [k, 1, 1]], b = [1, 1, -2]; if (det(A)) return false; return range(0, 2).some((j) => det(A.map((r, i) => r.map((x, c) => (c === j ? b[i] : x)))) !== 0) || k === 1; })),
  "det-2": () => { const A = [[1, 2, 0], [0, 1, 3], [1, 2, 2]]; if (det(A) !== 2) return -1; return det(adj(A.map((r) => r.map((x) => 2 * x))).map((r) => r.map((x) => 3 * x))); },
  "con2-1": () => { const f = (x: number) => Math.max(x * x, 2 - abs(x)); const h = 1e-6; return range(-300, 300).map((i) => i / 100).filter((x) => abs((f(x + h) - f(x)) / h - (f(x) - f(x - h)) / h) > 1e-2).length; },
  "con2-2": () => { const g = (y: number) => { let [a, b] = [-10, 10]; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (m ** 3 + 2 * m + 1 > y) b = m; else a = m; } return a; }; const h = 1e-3; return Math.round((-125 * (g(4 + h) - 2 * g(4) + g(4 - h))) / (h * h) * 100) / 100; },
  "aod-1": () => Math.round(-least((x) => -2 * x * (12 - x * x), 0, 3.46) * 1e6) / 1e6,
  "aod-2": () => range(-60, 60).filter((k) => { const f = (x: number) => x ** 3 - 12 * x + k; let n = 0; for (let x = -9.00013; x < 9; x += 0.001) if (f(x) * f(x + 0.001) < 0) n++; return n === 3; }).length,
  "are-1": () => integral((x) => 2 * sqrt(x), 0, 1) * 2 + integral((x) => 2 * sqrt(x) - (2 * x - 4), 1, 4),
  "are-2": () => integral((x) => Math.max(0, 2 - abs(x) - x * x), -2, 2),
  "deq-1": () => ode((x, y) => x - (2 * y) / x, 1, 1, 2),
  "deq-2": () => ode((x, y) => (x + y) ** 2, 0, 0, PI / 4),
  "vec-1": () => { const a = [1, 0], b = [cos(PI / 3), sin(PI / 3)]; if (abs(Math.hypot(a[0] + b[0], a[1] + b[1]) - sqrt(3)) > 1e-9) return -1; return (2 * a[0] - 3 * b[0]) ** 2 + (3 * b[1]) ** 2; },
  "vec-2": () => { for (let x = -6; x <= 6; x++) for (let y = -6; y <= 6; y++) for (let z = -6; z <= 6; z++) if (x + y === 0 && y + z === 3 && det([[1, 1, 0], [0, 1, 1], [x, y, z]]) === 0) return x * x + y * y + z * z; return -1; },
  "thd-1": () => { let m = Infinity; const D = (s: number, t: number) => (1 + s - 2 - 2 * t) ** 2 + (2 - s + 1 - t) ** 2 + (1 + s + 1 - 2 * t) ** 2; let [s, t, h] = [0, 0, 4]; while (h > 1e-8) { let best = [s, t]; for (const a of [-h, 0, h]) for (const b of [-h, 0, h]) if (D(s + a, t + b) < D(best[0], best[1])) best = [s + a, t + b]; if (best[0] === s && best[1] === t) h /= 2; else [s, t] = best; } m = D(s, t); return m; },
  "thd-2": () => { let [a, b] = [-50, 50]; const d = (t: number) => (t - 3) ** 2 + (2 * t - 3) ** 2 + (2 * t - 3) ** 2; for (let i = 0; i < 200; i++) { const x = a + (b - a) / 3, y = b - (b - a) / 3; if (d(x) < d(y)) b = y; else a = x; } const t = a; return Math.round(3 * (2 * (t + 1 + 2 * t + 2 + 2 * t) - 12) * 1e5) / 1e5; },
  "pro-1": () => { let [all, two] = [0, 0]; [[1, 1, 0, 0, 0], [1, 1, 1, 1, 0]].forEach((box, k) => { for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (box[i] && box[j]) { all++; if (k) two++; } }); return two / all; },
  "pro-2": () => { let p = 1, s = 0; for (let n = 1; n < 400; n++) { if (n % 2 === 0) s += p / 6; p *= 5 / 6; } return s; },
};
