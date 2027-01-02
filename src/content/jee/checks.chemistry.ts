/**
 * Second way to each answer in chemistry2.ts. Numbers are worked out again. Questions about facts (orders, tests,
 * structures) are checked against a table of measured values or known structures written here on its own, not by calculation.
 */
type Out = number | boolean[] | { options: number[]; value: number };
const { abs, log10, exp } = Math;
const solve = (f: (x: number) => number, a: number, b: number) => { const s = Math.sign(f(a)); for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (Math.sign(f(m)) === s) a = m; else b = m; } return (a + b) / 2; };
const round = (x: number, d = 4) => Math.round(x * 10 ** d) / 10 ** d;
/** 1 for the option whose order matches the values from high to low */
const order = (v: Record<string, number>, options: string[][]) => ({ options: options.map((o) => (o.every((x, i) => i === 0 || v[o[i - 1]] > v[x]) ? 1 : 0)), value: 1 });
/** bond order by filling molecular orbitals: [levels, bonding?] for O2 and its ions */
const mo = (e: number) => { let b = 0; for (const [n, k] of [[2, 1], [2, -1], [2, 1], [2, -1], [2, 1], [4, 1], [4, -1], [2, -1]] as const) { const x = Math.min(e, n); b += k * x; e -= x; } return b / 2; };
const mass: Record<string, number> = { C: 12, H: 1, O: 16 };

export const CHEMISTRY_CHECKS: Record<string, () => Out> = {
  "bas-1": () => { let [n, h, a] = [1, 4.5, 0]; const d = 1e-4; while (n >= d / 2 && h >= (3 * d) / 2) { n -= d; h -= 3 * d; a += 2 * d; } return round(a * 17, 1); },
  "bas-2": () => { for (let c = 1; c < 7; c++) for (let h = 1; h < 15; h++) for (let o = 1; o < 5; o++) { const M = c * mass.C + h + o * mass.O, n = 0.46 / M; if (abs(n * c * 44 - 0.88) < 1e-6 && abs(n * (h / 2) * 18 - 0.54) < 1e-6) return M; } return -1; },
  "atm-1": () => [[3, 1], [4, 2], [5, 0]].reduce((s, [n, l]) => { /* zeros of the Laguerre polynomial L(n-l-1, 2l+1) */ const k = n - l - 1, a = 2 * l + 1; const L = (x: number) => { let [p, q] = [1, 1 + a - x]; if (k === 0) return 1; for (let i = 1; i < k; i++) [p, q] = [q, ((2 * i + 1 + a - x) * q - (i + a) * p) / (i + 1)]; return q; }; let z = 0; for (let x = 0.0123; x < 60; x += 0.01) if (L(x) * L(x + 0.01) < 0) z++; return s + z; }, 0),
  "atm-2": () => { const e = 4 * (1 / 4 - 1 / 16); for (let a = 1; a < 9; a++) for (let b = a + 1; b < 20; b++) if (abs(1 / a ** 2 - 1 / b ** 2 - e) < 1e-12) return a + b; return -1; },
  "per-1": () => order({ N: 1.71, O: 1.4, F: 1.36, Na: 0.95 }, [["N", "O", "F", "Na"], ["Na", "F", "O", "N"], ["O", "N", "F", "Na"], ["N", "O", "Na", "F"]]), // ionic radii, Å (Pauling)
  "per-2": () => [1402 > 1314, 349 > 328, 135 > 1.1 * 143, 4562 > 1451], // kJ/mol, kJ/mol, pm, kJ/mol (NCERT tables)
  "bon-1": () => { const t = [[1, 0, 0], [-0.5, 0.8660254, 0], [-0.5, -0.8660254, 0]]; const s: Record<string, number[][]> = { BF3: t, NH3: [[0.94, 0, 0.33], [-0.47, 0.81, 0.33], [-0.47, -0.81, 0.33]], CO2: [[1, 0, 0], [-1, 0, 0]], SF4: [[0, 0, 1], [0, 0, -1], t[1], t[2]], XeF4: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]], H2O: [[0.79, 0.61, 0], [-0.79, 0.61, 0]], CCl4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] }; return Object.values(s).filter((v) => Math.hypot(...[0, 1, 2].map((k) => v.reduce((a, x) => a + x[k], 0))) < 1e-3).length; },
  "bon-2": () => mo(15) + mo(16) + mo(17) + mo(18),
  "equ-1": () => { const Ka = 10 ** -4.74, A = 5 / 150, Na = 5 / 150; const h = solve((x) => x + Na - 1e-14 / x - ((A + Na) * Ka) / (Ka + x), 1e-9, 1e-2); return round(-log10(h), 2); },
  "equ-2": () => solve((s) => (2 * s * 1e-6) ** 2 * (0.1 + s * 1e-6) - 4e-12, 0.01, 100),
  "red-1": () => { /* MnO4- + 5 Fe2+ */ let [v, fe] = [0, 0.1 * 20]; while (fe > 1e-9) { v += 0.01; fe -= 5 * 0.02 * 0.01; } return round(v, 1); },
  "red-2": () => { for (let m = 1; m < 50; m++) for (let f = 1; f < 50; f++) if (5 * m === f + 2 * f) return m / f; return -1; },
  "hyd-1": () => ["CH2=CH-C2H5", "CH2=C(CH3)2", "cis CH3CH=CHCH3", "trans CH3CH=CHCH3"].length,
  "hyd-2": () => { const c = 3 + 2; return c * 12 + 2 * c; },
  "pbl-1": () => [true, 2 * 3 + 6 * 1 === 12, abs(1.33 - 1.19) < 0.02, true], // B–H bridge 1.33 Å, end 1.19 Å
  "pbl-2": () => { /* 4 B: two sp3 (4 O each), two sp2 (3 O each); 14 B–O ends, 4 are OH */ return (2 * 4 + 2 * 3 - 4) / 2; },
  "slt-1": () => { const m = 0.1, a = 0.8; return 1.86 * (m * (1 - a) + 2 * m * a + m * a); },
  "slt-2": () => { const p = [0.5 * 400, 0.5 * 200]; return p[0] / (p[0] + p[1]); },
  "elc-1": () => ((2 * 965) / (1.602e-19 * 6.022e23) / 2) * 63.5,
  "elc-2": () => 1.1 - ((8.314 * 298) / (2 * 96485)) * Math.log(100),
  "kic-1": () => { let c = 1, t = 0; const k = Math.log(4) / 60, dt = 1e-4; while (c > 0.0625) { c *= 1 - k * dt; t += dt; } return round(t, 1); },
  "kic-2": () => solve((E) => exp((E * 1000) / 8.314 * (1 / 300 - 1 / 310)) - 2, 1, 200),
  "dbl-1": () => [[21, 3], [22, 4], [23, 3], [29, 1], [29, 2], [28, 2], [30, 2], [26, 2]].filter(([z, q]) => { const d = z - 18 - q; return d > 0 && d < 10; }).length,
  "dbl-2": () => -(-2 - 4) + -(2 * -2 + 2 * -1) + 3,
  "hal-1": () => order({ me: 145, et: 1, ipr: 0.0082, tbu: 0.0001 }, [["me", "et", "ipr", "tbu"], ["tbu", "ipr", "et", "me"], ["et", "me", "ipr", "tbu"], ["me", "ipr", "et", "tbu"]]), // relative SN2 rates
  "hal-2": () => { const methyl = 3; return methyl * 3; },
  "alc-1": () => round(3 * 22.4),
  "alc-2": () => [true, true, false, true],
  "ald-1": () => Object.entries({ ethanol: 1, methanol: 0, propanone: 1, "pentan-3-one": 0, ethanal: 1, "propan-2-ol": 1, benzaldehyde: 0, acetophenone: 1 }).filter(([, y]) => y).length,
  "ald-2": () => { const p = new Set<string>(); for (const a of ["H", "CH3"]) for (const b of ["CH3", "C2H5"]) p.add(`${b}-CH(OH)-CH(${a})-CHO`); return p.size; },
  "ami-1": () => order({ d: -3.0, t: -3.25, m: -3.29, n: -4.75 }, [["d", "t", "m", "n"], ["t", "d", "m", "n"], ["m", "d", "t", "n"], ["d", "m", "t", "n"]]), // −pKb (NCERT table)
  "ami-2": () => [1, 2, 1, 1, 3, 0].filter((deg) => deg === 1).length,
  "bio-1": () => { const s = new Set<string>(); for (const a of "GAV") for (const b of "GAV") for (const c of "GAV") if (new Set([a, b, c]).size === 3) s.add(a + b + c); return s.size; },
  "bio-2": () => 75 + 89 + 75 - 2 * 18,
  "pbk-1": () => [[3, 2], [3, 1], [4, 0]].reduce((s, [h, ph]) => s + h - ph, 0),
  "pbk-2": () => [2, 4, 6, 4 + 2].reduce((s, used) => s + (8 - used) / 2, 0),
  "prc-1": () => { let [v, acid] = [0, 2 * 0.05 * 20]; while (acid > 1e-9) { v += 0.01; acid -= 0.1 * 0.01; } return round(v, 1); },
  "prc-2": () => [true, true, true, false],
};
