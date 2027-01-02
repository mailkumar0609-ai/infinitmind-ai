/** Formulas behind the hands-on concepts (pure, tested in labs.test.ts). Units are in the names or comments. */
export const G = 9.8;
const rad = (d: number) => (d * Math.PI) / 180;

/** u in m/s, angle in degrees; no air resistance. */
export function projectile(u: number, deg: number) {
  const s = Math.sin(rad(deg));
  return { range: (u * u * Math.sin(rad(2 * deg))) / G, height: (u * s) ** 2 / (2 * G), time: (2 * u * s) / G };
}

/** String of 1 m fixed at both ends, 0.01 kg/m. Tension in N, n = loops. */
export function stringWave(n: number, tension: number) {
  const speed = Math.sqrt(tension / 0.01);
  return { speed, frequency: (n * speed) / 2, wavelength: 2 / n, nodes: n + 1 };
}

/** Two resistors (ohm) on a 12 V ideal battery. */
export function circuit(r1: number, r2: number, parallel: boolean) {
  const total = parallel ? (r1 * r2) / (r1 + r2) : r1 + r2;
  const current = 12 / total;
  return { total, current, i1: parallel ? 12 / r1 : current, i2: parallel ? 12 / r2 : current };
}

/** Thin lens, object at distance u (cm) in front. v > 0 = real image on the other side; null = at infinity. */
export function lens(f: number, u: number, concave: boolean) {
  const F = concave ? -f : f;
  const inv = 1 / F - 1 / u;
  if (Math.abs(inv) < 1e-9) return { v: null, m: null };
  const v = 1 / inv;
  return { v, m: -v / u };
}

/** Wavelength in nm, work function in eV. Current in relative units. */
export function photo(nm: number, work: number, intensity: number) {
  const energy = 1240 / nm;
  const free = energy > work;
  return { energy, free, kmax: free ? energy - work : 0, current: free ? intensity : 0 };
}

/** N2O4 ⇌ 2NO2 from 1 mol N2O4. Kp(298 K) = 0.148 bar, ΔH = +57.2 kJ/mol (taken as constant). Volume in L. */
export function dimer(volume: number, kelvin: number) {
  const kp = 0.148 * Math.exp((-57200 / 8.314) * (1 / kelvin - 1 / 298));
  const kc = kp / (0.08314 * kelvin);
  const b = kc * volume; // 4x² + b x − b = 0
  const split = (-b + Math.sqrt(b * b + 16 * b)) / 8;
  return { kc, split, n2o4: 1 - split, no2: 2 * split, q: (2 * split) ** 2 / (1 - split) / volume };
}

export const firstOrder = (start: number, halfLife: number, time: number) => {
  const left = 2 ** (-time / halfLife);
  return { left, amount: start * left, k: Math.LN2 / halfLife };
};

/** Parents as the number of recessive alleles (0 = AA, 1 = Aa, 2 = aa). Shares of AA, Aa, aa among the children. */
export function cross(p1: number, p2: number) {
  const a = p1 / 2;
  const b = p2 / 2;
  return { AA: (1 - a) * (1 - b), Aa: a * (1 - b) + b * (1 - a), aa: a * b };
}

export function logistic(n0: number, r: number, k: number, t: number) {
  const n = k / (1 + ((k - n0) / n0) * Math.exp(-r * t));
  return { n, growth: r * n * (1 - n / k) };
}

/** Share of haemoglobin carrying oxygen (Hill equation, n = 2.7). Pressures in mm Hg. */
export const saturation = (po2: number, p50: number) => (po2 <= 0 ? 0 : 1 / (1 + (p50 / po2) ** 2.7));

/** Strips under y = x² from 0 to b. Mode 0 = left edge, 1 = middle, 2 = right edge sets the height. */
export function strips(b: number, n: number, mode: number) {
  const w = b / n;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += ((i + mode / 2) * w) ** 2 * w;
  return { sum, exact: b ** 3 / 3 };
}
