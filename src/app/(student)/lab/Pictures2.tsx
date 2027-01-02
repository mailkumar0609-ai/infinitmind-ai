"use client";

import type { Values } from "@/lib/labs/defs";
import { arrhenius, bohr, chord, cubic, daniell, dna, hardy, leaf, MATERIALS, orbit, pendulum, PLACES, proton, quadratic, slope, titration } from "@/lib/labs/models2";

/** Pictures of the second set of labs: 320 × 200, drawn from the same formulas as the readings. `s` = seconds. */
type P = { v: Values; s: number };
const ink = "stroke-zinc-500 dark:stroke-zinc-400";
const main = "stroke-brand-600 dark:stroke-brand-400";
const text = "fill-zinc-700 text-[11px] dark:fill-zinc-300";
const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const steps = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

function Arrow({ x, y, dx, dy, cls }: { x: number; y: number; dx: number; dy: number; cls: string }) {
  const n = Math.hypot(dx, dy);
  if (n < 3) return null;
  const [ux, uy] = [dx / n, dy / n];
  const [ex, ey] = [x + dx, y + dy];
  return <path d={`M${x} ${y}L${ex} ${ey}M${ex - 7 * ux - 4 * uy} ${ey - 7 * uy + 4 * ux}L${ex} ${ey}L${ex - 7 * ux + 4 * uy} ${ey - 7 * uy - 4 * ux}`} fill="none" strokeWidth={3} className={cls} />;
}
/** Curve in a frame; `at` = the marked point. */
function Graph({ xs, ys, curve, at, xName, yName, more }: { xs: [number, number]; ys: [number, number]; curve: (x: number) => number; at: [number, number]; xName: string; yName: string; more?: React.ReactNode }) {
  const X = (x: number) => 34 + (276 * (x - xs[0])) / (xs[1] - xs[0]);
  const Y = (y: number) => 176 - (156 * (y - ys[0])) / (ys[1] - ys[0]);
  return (
    <>
      <path d="M34 12V176H314" fill="none" strokeWidth={1.5} className={ink} />
      <text x={314} y={194} textAnchor="end" className={text}>{xName}</text>
      <text x={38} y={16} className={text}>{yName}</text>
      {more}
      <path d={line(steps(200).map((t) => { const x = xs[0] + t * (xs[1] - xs[0]); return [X(x), Y(curve(x))]; }))} fill="none" strokeWidth={3} className={main} />
      <circle cx={X(at[0])} cy={Y(at[1])} r={6} className="fill-amber-500" />
    </>
  );
}

function Slope({ v }: P) {
  const t = (v.a * Math.PI) / 180;
  const L = Math.min(250, 165 / Math.max(0.01, Math.sin(t)));
  const [x0, y0] = [300, 185];
  const top: [number, number] = [x0 - L * Math.cos(t), y0 - L * Math.sin(t)];
  const mid: [number, number] = [(x0 + top[0]) / 2, (y0 + top[1]) / 2];
  const r = slope(v.a, v.m);
  const friction = r.slides ? 0.8 * r.grip : r.pull;
  const along = (f: number): { dx: number; dy: number } => ({ dx: 9 * f * Math.cos(t), dy: 9 * f * Math.sin(t) });
  return (
    <>
      <path d={`M${x0} ${y0}H${top[0]}V${top[1]}Z`} className="fill-zinc-200 stroke-zinc-500 dark:fill-zinc-700" />
      <g transform={`translate(${mid[0]} ${mid[1]}) rotate(${v.a})`}>
        <rect x={-20} y={-30} width={40} height={30} rx={3} className="fill-brand-500" />
      </g>
      <Arrow x={mid[0] + 15 * Math.sin(t)} y={mid[1] - 15 * Math.cos(t)} {...along(r.pull)} cls="stroke-red-500" />
      <Arrow x={mid[0] + 3 * Math.sin(t)} y={mid[1] - 3 * Math.cos(t)} dx={-along(friction).dx} dy={-along(friction).dy} cls="stroke-sky-500" />
      <text x={6} y={14} className="fill-red-700 text-xs font-semibold dark:fill-red-400">mg sin θ</text>
      <text x={6} y={30} className="fill-sky-700 text-xs font-semibold dark:fill-sky-400">f = {friction.toFixed(1)} N</text>
      <text x={314} y={16} textAnchor="end" className="fill-zinc-800 text-sm font-bold dark:fill-zinc-100">{r.slides ? "↘" : "="}</text>
    </>
  );
}

function Pendulum({ v, s }: P) {
  const T = pendulum(v.l, PLACES[v.g]);
  const a = 0.3 * Math.cos((2 * Math.PI * s) / T);
  const L = 20 + 75 * v.l;
  const r = 5 + 9 * Math.cbrt(v.k / 1000);
  const [x, y] = [160 + L * Math.sin(a), 8 + L * Math.cos(a)];
  return (
    <>
      <path d="M110 8H210" strokeWidth={4} className={ink} />
      <path d={`M160 8V${8 + L}`} strokeDasharray="3 5" className={ink} />
      <path d={`M160 8L${x} ${y}`} strokeWidth={2} className={main} />
      <circle cx={x} cy={y} r={r} className="fill-amber-500" />
      <text x={312} y={190} textAnchor="end" className={text}>T = {T.toFixed(2)} s</text>
    </>
  );
}

function Orbit({ v, s }: P) {
  const k = 92 / 46371;
  const o = orbit(v.h);
  const a = (2 * Math.PI * s) / (o.hours * 0.9) - 0.6;
  const [x, y] = [160 + k * o.r * Math.cos(a), 100 - k * o.r * Math.sin(a)];
  return (
    <>
      <circle cx={160} cy={100} r={k * o.r} fill="none" strokeDasharray="4 4" className={ink} />
      <circle cx={160} cy={100} r={k * 6371} className="fill-sky-500" />
      <Arrow x={x} y={y} dx={-6 * o.speed * Math.sin(a)} dy={-6 * o.speed * Math.cos(a)} cls="stroke-red-500" />
      <circle cx={x} cy={y} r={5} className="fill-amber-500" />
    </>
  );
}

function Capacitor({ v }: P) {
  const half = 20 + 1.0 * v.a;
  const gap = 10 + 22 * v.d;
  const [t, b] = [100 - gap / 2, 100 + gap / 2];
  const charges = Math.max(1, Math.round(Math.sqrt((MATERIALS[v.k] * v.a) / v.d) * 0.55));
  const at = (i: number) => 160 - half + ((i + 0.5) * 2 * half) / charges;
  return (
    <>
      {v.k > 0 && <rect x={160 - half} y={t} width={2 * half} height={gap} className={v.k === 1 ? "fill-amber-100 dark:fill-amber-950" : "fill-sky-100 dark:fill-sky-950"} />}
      {steps(6).map((q) => <path key={q} d={`M${160 - half + 8 + q * (2 * half - 16)} ${t + 2}V${b - 2}`} strokeDasharray="3 4" className={ink} />)}
      <path d={`M${160 - half} ${t}H${160 + half}`} strokeWidth={5} className="stroke-red-500" />
      <path d={`M${160 - half} ${b}H${160 + half}`} strokeWidth={5} className="stroke-sky-500" />
      {Array.from({ length: charges }, (_, i) => (
        <g key={i} textAnchor="middle" fontWeight={700} fontSize={12}>
          <text x={at(i)} y={t - 6} className="fill-red-700 dark:fill-red-400">+</text>
          <text x={at(i)} y={b + 16} className="fill-sky-700 dark:fill-sky-400">−</text>
        </g>
      ))}
    </>
  );
}

function Magnetic({ v, s }: P) {
  const p = proton(v.v, v.b);
  const r = Math.min(92, p.radius * 6.9);
  const a = (2 * Math.PI * s * v.b) / 2.4;
  const [x, y] = [160 + r * Math.cos(a), 100 - r * Math.sin(a)];
  const n = Math.round(v.b * 10);
  const side = Math.ceil(Math.sqrt(n * 2));
  return (
    <>
      {Array.from({ length: side * (side + 2) }, (_, i) => {
        const [cx, cy] = [((i % (side + 2)) + 0.5) * (320 / (side + 2)), (Math.floor(i / (side + 2)) + 0.5) * (200 / side)];
        return <path key={i} d={`M${cx - 4} ${cy - 4}l8 8m0 -8l-8 8`} strokeWidth={1} className="stroke-zinc-400 dark:stroke-zinc-600" />;
      })}
      <circle cx={160} cy={100} r={r} fill="none" strokeWidth={2} strokeDasharray="4 4" className={main} />
      <Arrow x={x} y={y} dx={-11 * v.v * Math.sin(a)} dy={-11 * v.v * Math.cos(a)} cls="stroke-red-500" />
      <circle cx={x} cy={y} r={7} className="fill-amber-500" />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#18181b">+</text>
    </>
  );
}

const bounce = (x: number, size: number) => { const m = ((x % (2 * size)) + 2 * size) % (2 * size); return m < size ? m : 2 * size - m; };
function Gas({ v, s }: P) {
  const h = 3.2 * v.V;
  const top = 185 - h;
  const speed = 62 * Math.sqrt(v.T / 300);
  return (
    <>
      <path d="M90 15V187H230V15" fill="none" strokeWidth={4} className={ink} />
      <rect x={93} y={top - 10} width={134} height={9} className="fill-zinc-400 dark:fill-zinc-600" />
      <path d={`M160 ${top - 10}V4`} strokeWidth={5} className="stroke-zinc-400 dark:stroke-zinc-600" />
      {Array.from({ length: 22 }, (_, i) => {
        const dir = i * 2.4;
        return <circle key={i} cx={97 + bounce(i * 37 + s * speed * Math.cos(dir), 126)} cy={top + 5 + bounce(i * 53 + s * speed * Math.sin(dir), h - 11)} r={4} className="fill-amber-500" />;
      })}
      <text x={244} y={100} className="fill-zinc-800 text-sm font-semibold dark:fill-zinc-100">{((0.08314 * v.T) / v.V).toFixed(2)} bar</text>
      <text x={20} y={100} className="fill-zinc-800 text-sm font-semibold dark:fill-zinc-100">{v.T} K</text>
    </>
  );
}

const colour = (nm: number) => (nm < 380 || nm > 750 ? null : nm < 440 ? "#7c3aed" : nm < 490 ? "#0284c7" : nm < 570 ? "#16a34a" : nm < 600 ? "#eab308" : "#dc2626");
function Bohr({ v }: P) {
  const shift = (n: number) => (n >= 4 ? (n - 4) * 9 : 0); // the top levels lie close together: spread a little so that they can be read
  const y = (n: number) => (n === 1 ? 184 : n === 2 ? 62 : n === 3 ? 42 : 30 - shift(n));
  const b = bohr(v.u, v.l);
  const c = b ? colour(b.nm) : null;
  return (
    <>
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <g key={n}>
          <path d={`M50 ${y(n)}H230`} strokeWidth={n === v.u || n === v.l ? 3 : 1.2} className={n === v.u || n === v.l ? main : ink} />
          <text x={44} y={y(n) + 4} textAnchor="end" fontSize={n > 3 ? 9 : 11} className="fill-zinc-700 dark:fill-zinc-300">n={n}</text>
          {n < 4 && <text x={236} y={y(n) + 4} className={text}>{(-13.6 / n ** 2).toFixed(1).replace("-", "−")} eV</text>}
        </g>
      ))}
      {b && <Arrow x={140} y={y(v.u)} dx={0} dy={y(v.l) - y(v.u)} cls="stroke-amber-500" />}
      {b && <circle cx={275} cy={130} r={16} fill={c ?? "none"} strokeDasharray={c ? undefined : "4 3"} className={ink} />}
      {b && <text x={275} y={164} textAnchor="middle" className={text}>{c ? `${b.nm.toFixed(0)} nm` : b.nm < 380 ? "UV" : "IR"}</text>}
    </>
  );
}

function Titration({ v }: P) {
  const weak = v.w === 1;
  const Y = (p: number) => 176 - (156 * p) / 14;
  return (
    <Graph xs={[0, 50]} ys={[0, 14]} curve={(x) => titration(x, weak)} at={[v.v, titration(v.v, weak)]} xName="mL NaOH" yName="pH"
      more={<><path d={`M34 ${Y(7)}H312`} strokeDasharray="3 5" className={ink} /><text x={31} y={Y(7) + 4} textAnchor="end" className={text}>7</text><path d="M172 20V176" strokeDasharray="3 5" className={ink} /><text x={172} y={190} textAnchor="middle" className={text}>25</text></>} />
  );
}

function Barrier({ v }: P) {
  const base = 130;
  const peak = base - 1.05 * v.e;
  const k = arrhenius(v.e, v.t);
  const over = Math.max(0, Math.min(12, Math.round(6 + 1.2 * Math.log10(k) * 1.5)));
  return (
    <>
      <path d={`M14 ${base}H90C130 ${base} 130 ${peak} 160 ${peak}S190 165 230 165H306`} fill="none" strokeWidth={3} className={main} />
      <path d={`M160 ${peak}V${base}M90 ${base}H170`} strokeDasharray="3 4" className={ink} />
      <text x={160} y={peak - 6} textAnchor="middle" className={text}>Ea {v.e}</text>
      {Array.from({ length: 12 }, (_, i) => {
        const done = i < over;
        return <circle key={i} cx={(done ? 222 : 24) + (i % 6) * 13} cy={(done ? 155 : base - 9) - Math.floor(i / 6) * 13} r={5} className={done ? "fill-emerald-500" : "fill-amber-500"} />;
      })}
      <text x={20} y={192} className={text}>{v.t} K</text>
    </>
  );
}

function Cell({ v }: P) {
  const E = daniell(v.z, v.c);
  const beaker = (x: number, fill: string, strength: number, name: string, metal: string) => (
    <g>
      <rect x={x + 2} y={100} width={96} height={84} fill={fill} opacity={0.15 + 0.16 * (strength + 4)} />
      <path d={`M${x} 80V186H${x + 100}V80`} fill="none" strokeWidth={3} className={ink} />
      <rect x={x + 42} y={62} width={16} height={100} rx={2} fill={metal} />
      <text x={x + 50} y={198} textAnchor="middle" className={text}>{name}</text>
    </g>
  );
  return (
    <>
      {beaker(25, "#94a3b8", v.z, "Zn²⁺", "#64748b")}
      {beaker(195, "#0ea5e9", v.c, "Cu²⁺", "#b45309")}
      <path d="M105 130V70H215V130" fill="none" strokeWidth={9} className="stroke-zinc-300 dark:stroke-zinc-700" />
      <path d="M75 62V28H125M245 62V28H195" fill="none" strokeWidth={2} className={main} />
      <rect x={125} y={10} width={70} height={34} rx={6} className={`fill-white dark:fill-zinc-900 ${main}`} strokeWidth={2} />
      <text x={160} y={32} textAnchor="middle" className="fill-zinc-800 text-sm font-semibold dark:fill-zinc-100">{E.toFixed(3)} V</text>
    </>
  );
}

const Leaf = ({ v }: P) => <Graph xs={[0, 100]} ys={[0, 105]} curve={(x) => leaf(x, v.c).rate} at={[v.l, leaf(v.l, v.c).rate]} xName="light %" yName="rate" more={<text x={308} y={176 - (156 * v.c) / 105 - 6} textAnchor="end" className={text}>CO₂ {v.c}%</text>} />;

function GenePool({ v }: P) {
  const h = hardy(v.q);
  const n = 200;
  const AA = Math.round(n * h.AA);
  const Aa = Math.round(n * h.Aa);
  return (
    <>
      {Array.from({ length: n }, (_, i) => <circle key={i} cx={13 + (i % 20) * 15.5} cy={14 + Math.floor(i / 20) * 17} r={6} fill={i < AA ? "#4f46e5" : i < AA + Aa ? "#a5b4fc" : "#f59e0b"} />)}
      {([["AA", "#4f46e5"], ["Aa", "#a5b4fc"], ["aa", "#f59e0b"]] as const).map(([name, c], i) => (
        <g key={name}>
          <circle cx={70 + 70 * i} cy={190} r={5} fill={c} />
          <text x={79 + 70 * i} y={194} className={text}>{name}</text>
        </g>
      ))}
    </>
  );
}

function Dna({ v }: P) {
  const d = dna(v.a);
  const pairs = 16;
  const at = Math.round((pairs * 2 * d.t) / 100);
  // mixed evenly, so that the ladder does not look sorted
  const isAT = (i: number) => Math.floor(((i + 1) * at) / pairs) > Math.floor((i * at) / pairs);
  const C = { A: "#dc2626", T: "#f59e0b", G: "#059669", C: "#0284c7" };
  return (
    <>
      <path d="M14 40H306M14 160H306" strokeWidth={6} className="stroke-zinc-400 dark:stroke-zinc-600" />
      {Array.from({ length: pairs }, (_, i) => {
        const x = 24 + i * 18;
        const [a, b] = isAT(i) ? (i % 2 ? (["A", "T"] as const) : (["T", "A"] as const)) : i % 2 ? (["G", "C"] as const) : (["C", "G"] as const);
        const bonds = isAT(i) ? [-3, 3] : [-5, 0, 5];
        return (
          <g key={i} textAnchor="middle" fontSize={11} fontWeight={700}>
            <rect x={x - 7} y={43} width={14} height={46} fill={C[a]} />
            <rect x={x - 7} y={111} width={14} height={46} fill={C[b]} />
            {bonds.map((o) => <path key={o} d={`M${x + o} 91V109`} strokeWidth={1.5} className={ink} />)}
            <text x={x} y={70} fill="#fff">{a}</text>
            <text x={x} y={138} fill="#fff">{b}</text>
          </g>
        );
      })}
    </>
  );
}

function Quadratic({ v }: P) {
  const X = (x: number) => 160 + 26 * x;
  const Y = (y: number) => 110 - 13 * y;
  const q = quadratic(v.a, v.b, v.c);
  const pts = steps(240).map((t) => -6 + 12 * t).map((x): [number, number] => [x, v.a * x * x + v.b * x + v.c]).filter(([, y]) => y < 8.4 && y > -7);
  return (
    <>
      <path d="M4 110H316M160 4V196" className={ink} />
      {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map((x) => <path key={x} d={`M${X(x)} 107V113`} className={ink} />)}
      <path d={line(pts.map(([x, y]) => [X(x), Y(y)]))} fill="none" strokeWidth={3} className={main} />
      {q.roots.filter((x) => Math.abs(x) < 6).map((x, i) => <circle key={i} cx={X(x)} cy={110} r={6} className="fill-amber-500" />)}
    </>
  );
}

function Tangent({ v }: P) {
  const X = (x: number) => 150 + 50 * x;
  const Y = (y: number) => 105 - 38 * y;
  const slopeT = v.x ** 2 - 1;
  const y = cubic(v.x);
  const through = (k: number, w: number) => `M${X(v.x - w)} ${Y(y - k * w)}L${X(v.x + w)} ${Y(y + k * w)}`;
  const reach = (k: number) => 1.7 / Math.hypot(1, k);
  const c = chord(v.x, v.h);
  return (
    <>
      <path d="M4 105H316M150 4V196" className={ink} />
      <path d={line(steps(120).map((t) => -2.9 + 6.1 * t).map((x) => [X(x), Y(cubic(x))] as [number, number]).filter(([, q]) => q > 2 && q < 198))} fill="none" strokeWidth={3} className={main} />
      <path d={through(slopeT, reach(slopeT))} strokeWidth={2.5} className="stroke-emerald-600" />
      <path d={through(c, reach(c))} strokeWidth={2.5} strokeDasharray="6 4" className="stroke-red-500" />
      <circle cx={X(v.x)} cy={Y(y)} r={5} className="fill-amber-500" />
      <circle cx={X(v.x + v.h)} cy={Y(cubic(v.x + v.h))} r={5} className="fill-red-500" />
    </>
  );
}

export const PICTURES2: Record<string, (p: P) => React.ReactNode> = {
  slope: Slope, pendulum: Pendulum, orbit: Orbit, capacitor: Capacitor, magnetic: Magnetic, gas: Gas, bohr: Bohr, titration: Titration,
  barrier: Barrier, cell: Cell, leaf: Leaf, genepool: GenePool, dna: Dna, quadratic: Quadratic, tangent: Tangent,
};
