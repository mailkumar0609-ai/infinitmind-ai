import { describe, expect, it } from "vitest";
import { LABS, startValues, type LabDef, type Values } from "./defs";
import * as m from "./models";

/** Every position the controls can take. */
function* positions(l: LabDef): Generator<Values> {
  const axes = l.controls.map((c) => Array.from({ length: Math.round((c.max - c.min) / c.step) + 1 }, (_, i) => Number((c.min + i * c.step).toFixed(6))));
  const total = axes.reduce((a, x) => a * x.length, 1);
  for (let i = 0; i < total; i++) {
    let k = i;
    yield Object.fromEntries(axes.map((x, j) => { const v = x[k % x.length]; k = Math.floor(k / x.length); return [l.controls[j].key, v]; }));
  }
}

describe("labs", () => {
  it.each(LABS.map((l) => [l.id, l] as const))("%s: every task can be done, none is done at the start, every reading is a number", (_, l) => {
    const done = l.tasks.map(() => 0);
    for (const v of positions(l)) l.tasks.forEach((t, i) => t.done(v) && done[i]++);
    expect(done.every((n) => n > 0)).toBe(true);
    expect(l.tasks.map((t) => t.done(startValues(l)))).toEqual(l.tasks.map(() => false));
    let n = 0;
    for (const v of positions(l)) if (n++ % 7 === 0) expect(l.read(v).map((r) => r[1]).join()).not.toMatch(/NaN|Infinity|undefined/);
  });
  it("matches values worked out by hand", () => {
    expect(m.projectile(20, 45).range).toBeCloseTo(40.816, 2);
    expect(m.projectile(20, 30).range).toBeCloseTo(m.projectile(20, 60).range, 9);
    expect(m.stringWave(1, 25)).toMatchObject({ speed: 50, frequency: 25, nodes: 2 });
    expect(m.circuit(3, 6, true)).toMatchObject({ total: 2, current: 6, i1: 4, i2: 2 });
    expect(m.lens(10, 20, false)).toEqual({ v: 20, m: -1 });
    expect(m.lens(10, 5, false).m).toBeCloseTo(2, 9);
    expect(m.lens(10, 10, true).m).toBeCloseTo(0.5, 9);
    expect(m.lens(10, 10, false).v).toBeNull();
    expect(m.photo(310, 3, 5)).toMatchObject({ energy: 4, kmax: 1, current: 5 });
    expect(m.photo(620, 3, 10).free).toBe(false);
    expect(m.firstOrder(80, 5, 15).amount).toBeCloseTo(10, 9);
    expect(m.cross(1, 1)).toEqual({ AA: 0.25, Aa: 0.5, aa: 0.25 });
    expect(m.logistic(100, 0.5, 100, 9).growth).toBe(0);
    expect(m.saturation(27, 27)).toBe(0.5);
    expect(m.strips(3, 1, 2)).toEqual({ sum: 27, exact: 9 });
  });
  it("keeps the equilibrium at K for every volume and temperature", () => {
    for (const V of [2, 10, 40]) for (const K of [280, 300, 360]) { const d = m.dimer(V, K); expect(d.q).toBeCloseTo(d.kc, 9); expect(d.split).toBeGreaterThan(0); expect(d.split).toBeLessThan(1); }
    expect(m.dimer(2, 300).split).toBeLessThan(m.dimer(40, 300).split);
    expect(m.dimer(20, 280).split).toBeLessThan(m.dimer(20, 360).split);
  });
});
