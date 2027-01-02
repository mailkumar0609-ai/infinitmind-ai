import { describe, expect, it } from "vitest";
import { LABS, startValues, type LabDef, type Values } from "./defs";
import * as m from "./models";
import * as n from "./models2";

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
  it("second set: values worked out by hand", () => {
    expect([n.slope(26, 0.5).slides, n.slope(27, 0.5).slides]).toEqual([false, true]); // tan⁻¹ 0.5 = 26.57°
    expect(n.pendulum(1, 9.8)).toBeCloseTo(2.007, 3);
    expect(n.orbit(35786).hours).toBeCloseTo(23.93, 1);
    expect(n.orbit(0).speed).toBeCloseTo(7.91, 2);
    expect(n.capacitor(50, 2, 1).pF).toBeCloseTo(22.135, 2);
    expect(n.proton(2, 0.5).radius).toBeCloseTo(4.18, 2);
    expect(n.gas(22.7, 273.15)).toBeCloseTo(1, 2);
    expect(n.titration(0, false)).toBeCloseTo(1, 2);
    expect(n.titration(25, false)).toBeCloseTo(7, 3);
    expect(n.titration(0, true)).toBeCloseTo(2.87, 1);
    expect(n.titration(12.5, true)).toBeCloseTo(4.74, 2);
    expect(n.titration(25, true)).toBeCloseTo(8.72, 1);
    expect(n.arrhenius(50, 310)).toBeCloseTo(1.91, 1);
    expect(n.daniell(-4, 0)).toBeCloseTo(1.218, 3);
    expect(n.hardy(0.1)).toMatchObject({ aa: expect.closeTo(0.01, 9), Aa: expect.closeTo(0.18, 9) });
    expect(n.quadratic(1, -3, 2).roots).toEqual([1, 2]);
    expect(n.bohr(3, 2)!.nm).toBeCloseTo(656.5, 0);
    expect(n.dna(20)).toEqual({ t: 20, g: 30, c: 30, bonds: 260 });
  });
  it("keeps the equilibrium at K for every volume and temperature", () => {
    for (const V of [2, 10, 40]) for (const K of [280, 300, 360]) { const d = m.dimer(V, K); expect(d.q).toBeCloseTo(d.kc, 9); expect(d.split).toBeGreaterThan(0); expect(d.split).toBeLessThan(1); }
    expect(m.dimer(2, 300).split).toBeLessThan(m.dimer(40, 300).split);
    expect(m.dimer(20, 280).split).toBeLessThan(m.dimer(20, 360).split);
  });
});
