/** Formulas behind the second set of hands-on concepts (pure, tested in labs.test.ts). */
const R = 8.314;
const rad = (d: number) => (d * Math.PI) / 180;

/** Block on a slope. Starts to slide when tan θ > μ; while it slides, friction is 0.8 of the greatest value. Per kg, g = 9.8. */
export function slope(deg: number, mu: number) {
  const pull = 9.8 * Math.sin(rad(deg));
  const grip = mu * 9.8 * Math.cos(rad(deg));
  const slides = pull > grip + 1e-9;
  return { pull, grip, slides, a: slides ? pull - 0.8 * grip : 0 };
}
export const PLACES = [1.6, 9.8, 24.8]; // Moon, Earth, Jupiter (m/s²)
export const pendulum = (length: number, g: number) => 2 * Math.PI * Math.sqrt(length / g);

/** Circular orbit at a height in km: speed in km/s, period in hours. */
export function orbit(height: number) {
  const r = 6371 + height;
  const speed = Math.sqrt(398600 / r);
  return { r, speed, hours: (2 * Math.PI * r) / speed / 3600 };
}
export const MATERIALS = [1, 3.5, 6]; // air, paper, glass
/** Area in cm², gap in mm, 100 V battery that stays connected. pF, nC, kV/m. */
export function capacitor(area: number, gap: number, k: number) {
  const pF = (k * 8.854 * (area * 1e-4)) / (gap * 1e-3);
  return { pF, nC: pF * 0.1, field: 100 / gap };
}
/** Proton; v in 10⁶ m/s, B in tesla. Radius in cm, time for one round in µs. */
export const proton = (v: number, b: number) => ({ radius: (1.0439e-8 * v * 1e6 * 100) / b, round: (2 * Math.PI * 1.0439e-8 * 1e6) / b });
/** 1 mol of ideal gas: bar, from litres and kelvin. */
export const gas = (volume: number, kelvin: number) => (0.08314 * kelvin) / volume;

/** pH of 25 mL 0.1 M acid after adding mL of 0.1 M NaOH, from the charge balance (bisection). Strong acid, or acetic acid (pKa 4.74). */
export function titration(ml: number, weak: boolean) {
  const ka = weak ? 10 ** -4.74 : 1e7;
  const acid = 2.5 / (25 + ml);
  const sodium = (0.1 * ml) / (25 + ml);
  let lo = 0;
  let hi = 14;
  for (let i = 0; i < 60; i++) {
    const ph = (lo + hi) / 2;
    const h = 10 ** -ph;
    // positive charge left over: the solution is more basic than this guess
    if (sodium + h - 1e-14 / h - (acid * ka) / (ka + h) > 0) lo = ph;
    else hi = ph;
  }
  return (lo + hi) / 2;
}
/** How many times faster than at 300 K with a barrier of 50 kJ/mol. */
export const arrhenius = (ea: number, kelvin: number) => Math.exp((-ea * 1000) / (R * kelvin) + 50000 / (R * 300));
/** Zn | Zn²⁺ || Cu²⁺ | Cu at 298 K; concentrations as powers of ten. */
export const daniell = (zn: number, cu: number) => 1.1 - (0.0592 / 2) * (zn - cu);
/** The scarcest thing sets the rate (Blackman). Both in % of what the leaf could use. */
export const leaf = (light: number, co2: number) => ({ rate: Math.min(light, co2), limit: light < co2 ? "light" : co2 < light ? "co2" : "both" });
export const hardy = (q: number) => ({ AA: (1 - q) ** 2, Aa: 2 * q * (1 - q), aa: q * q });
export function quadratic(a: number, b: number, c: number) {
  const d = b * b - 4 * a * c;
  const roots = d < 0 ? [] : [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)];
  return { d, roots };
}
export const cubic = (x: number) => x ** 3 / 3 - x;
export const chord = (x: number, h: number) => (cubic(x + h) - cubic(x)) / h;
/** Hydrogen: photon given out when the electron falls from n2 to n1. eV and nm; null when it does not fall. */
export function bohr(upper: number, lower: number) {
  if (upper <= lower) return null;
  const ev = 13.6 * (1 / lower ** 2 - 1 / upper ** 2);
  return { ev, nm: 1240 / ev };
}
/** Double-stranded DNA with A % adenine among all bases. */
export const dna = (a: number) => ({ t: a, g: 50 - a, c: 50 - a, bonds: 2 * (2 * a) + 3 * (100 - 2 * a) });
