"use client";

import { PICTURES2 } from "./Pictures2";
import type { Values } from "@/lib/labs/defs";
import { circuit, cross, dimer, firstOrder, lens, logistic, photo, projectile, saturation } from "@/lib/labs/models";

/** The moving pictures of the labs. Every picture is 320 × 200 and is drawn from the same formulas as the readings. `s` = seconds. */
type P = { v: Values; s: number };
const ink = "stroke-zinc-500 dark:stroke-zinc-400";
const main = "stroke-brand-600 dark:stroke-brand-400";
const text = "fill-zinc-700 text-[11px] dark:fill-zinc-300";
const line = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
const range = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

function Projectile({ v }: P) {
  const k = 300 / 92; // the longest throw (30 m/s at 45°) fits the width
  const path = (a: number) => {
    const p = projectile(v.u, a);
    return line(range(60).map((t) => [10 + k * p.range * t, 180 - k * 4 * p.height * t * (1 - t)]));
  };
  const p = projectile(v.u, v.a);
  return (
    <>
      <path d="M0 180H320" className={ink} />
      <path d={path(90 - v.a)} fill="none" strokeDasharray="4 4" className={ink} />
      <path d={path(v.a)} fill="none" strokeWidth={3} className={main} />
      <circle cx={10 + k * p.range} cy={180} r={5} className="fill-amber-500" />
      <text x={Math.min(290, 10 + k * p.range)} y={195} textAnchor="middle" className={text}>{p.range.toFixed(0)} m</text>
    </>
  );
}

function StringWave({ v, s }: P) {
  const swing = 55 * Math.cos(2 * Math.PI * 0.35 * Math.sqrt(v.T / 40) * v.n * s);
  const at = (amp: number) => line(range(120).map((x) => [15 + 290 * x, 100 - amp * Math.sin(v.n * Math.PI * x)]));
  return (
    <>
      <path d={at(55)} fill="none" strokeDasharray="3 5" className={ink} />
      <path d={at(-55)} fill="none" strokeDasharray="3 5" className={ink} />
      <path d={at(swing)} fill="none" strokeWidth={3} className={main} />
      {range(v.n).map((x) => <circle key={x} cx={15 + 290 * x} cy={100} r={5} className="fill-amber-500" />)}
    </>
  );
}

const resistor = (x: number, y: number, name: string, value: number) => (
  <g key={name}>
    <rect x={x} y={y - 11} width={62} height={22} rx={4} strokeWidth={2} className={`fill-white dark:fill-zinc-900 ${main}`} />
    <text x={x + 31} y={y + 4} textAnchor="middle" className={text}>{name} {value} Ω</text>
  </g>
);
/** Dots that run round a closed path, faster with more current. */
function Dots({ pts, amps, s }: { pts: [number, number][]; amps: number; s: number }) {
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  return range(11).slice(0, 11).map((f) => {
    let d = (f * total * (11 / 11) + s * 14 * amps) % total;
    let i = 0;
    while (d > seg[i] && i < seg.length - 1) d -= seg[i++];
    const t = d / seg[i];
    return <circle key={f} cx={pts[i][0] + t * (pts[i + 1][0] - pts[i][0])} cy={pts[i][1] + t * (pts[i + 1][1] - pts[i][1])} r={3.5} className="fill-amber-500" />;
  });
}
function Circuit({ v, s }: P) {
  const c = circuit(v.a, v.b, v.p === 1);
  const battery = (
    <g>
      <path d="M154 160v20M166 150v40" strokeWidth={3} className={main} />
      <text x={160} y={142} textAnchor="middle" className={text}>12 V</text>
    </g>
  );
  if (v.p === 0) {
    const loop: [number, number][] = [[166, 170], [290, 170], [290, 50], [30, 50], [30, 170], [154, 170]];
    return (
      <>
        <path d={line(loop)} fill="none" strokeWidth={2} className={ink} />
        <Dots pts={loop} amps={c.current} s={s} />
        {resistor(70, 50, "R₁", v.a)}
        {resistor(190, 50, "R₂", v.b)}
        {battery}
      </>
    );
  }
  const one: [number, number][] = [[166, 170], [290, 170], [290, 30], [30, 30], [30, 170], [154, 170]];
  const two: [number, number][] = [[166, 170], [290, 170], [290, 95], [30, 95], [30, 170], [154, 170]];
  return (
    <>
      <path d={line(one)} fill="none" strokeWidth={2} className={ink} />
      <path d={line(two)} fill="none" strokeWidth={2} className={ink} />
      <Dots pts={one} amps={c.i1} s={s} />
      <Dots pts={two} amps={c.i2} s={s} />
      {resistor(129, 30, "R₁", v.a)}
      {resistor(129, 95, "R₂", v.b)}
      {battery}
    </>
  );
}

function Lens({ v }: P) {
  const concave = v.c === 1;
  const r = lens(v.f, v.u, concave);
  const k = 2.9; // px per cm
  const X = 160;
  const Y = 100;
  const h = 26;
  const ox = X - k * v.u;
  const clampX = (x: number) => Math.max(-400, Math.min(900, x));
  const ix = r.v === null ? null : X + k * r.v;
  const iy = r.m === null ? null : Y - h * r.m;
  // ray 1: parallel, then through (or from) the focus; ray 2: straight through the centre
  const s1 = (concave ? -1 : 1) * (h / (k * v.f));
  const s2 = h / (k * v.u);
  return (
    <>
      <path d="M0 100H320" className={ink} />
      <path d={concave ? "M152 30Q160 100 152 170H168Q160 100 168 30Z" : "M160 30Q176 100 160 170Q144 100 160 30Z"} className={`fill-sky-200/60 dark:fill-sky-900/60 ${ink}`} />
      {[-2, -1, 1, 2].map((n) => {
        const x = X + n * k * v.f;
        return x > 4 && x < 316 ? (
          <g key={n}>
            <circle cx={x} cy={Y} r={2.5} className="fill-zinc-500" />
            <text x={x} y={Y + 14} textAnchor="middle" className={text}>{Math.abs(n) === 2 ? "2F" : "F"}</text>
          </g>
        ) : null;
      })}
      <path d={`M${ox} ${Y - h}H${X}L320 ${Y - h + s1 * 160}`} fill="none" strokeWidth={1.5} className="stroke-amber-500" />
      <path d={`M${ox} ${Y - h}L320 ${Y - h + s2 * (320 - ox)}`} fill="none" strokeWidth={1.5} className="stroke-amber-500" />
      {r.v !== null && r.v < 0 && ix !== null && iy !== null && <path d={`M${X} ${Y - h}L${clampX(ix)} ${iy}M${ox} ${Y - h}L${clampX(ix)} ${iy}`} fill="none" strokeDasharray="3 4" className="stroke-amber-500" />}
      <path d={`M${ox} ${Y}V${Y - h}`} strokeWidth={4} className={main} />
      <circle cx={ox} cy={Y - h} r={4} className="fill-brand-600 dark:fill-brand-400" />
      {ix !== null && iy !== null && ix > -5 && ix < 325 && (
        <>
          <path d={`M${ix} ${Y}V${iy}`} strokeWidth={4} strokeDasharray={r.v! < 0 ? "4 3" : undefined} className="stroke-emerald-600 dark:stroke-emerald-400" />
          <circle cx={ix} cy={iy} r={4} className="fill-emerald-600 dark:fill-emerald-400" />
        </>
      )}
    </>
  );
}

/** Rough colour of light; ultraviolet is drawn violet-grey. */
const colour = (nm: number) => (nm < 380 ? "#8b7fb8" : nm < 450 ? "#6d4aff" : nm < 495 ? "#2f7bff" : nm < 570 ? "#1fa84a" : nm < 590 ? "#e0b400" : nm < 620 ? "#f08000" : "#e03030");
function Photo({ v, s }: P) {
  const p = photo(v.l, v.w, v.i);
  const c = colour(v.l);
  return (
    <>
      <rect x={30} y={20} width={14} height={160} rx={3} className="fill-zinc-400 dark:fill-zinc-600" />
      {range(v.i).slice(0, v.i).map((f, i) => {
        const t = (s * 0.5 + i * 0.37) % 1;
        const y = 28 + (i * 144) / Math.max(1, v.i - 1 || 1);
        const x = 300 - 250 * t;
        return <path key={f} d={line(range(12).map((q) => [x + 22 * q, Math.min(172, y) + 4 * Math.sin(q * 12)]))} fill="none" stroke={c} strokeWidth={2.5} />;
      })}
      {p.free && range(v.i).slice(0, v.i).map((f, i) => {
        const t = (s * (0.25 + 0.25 * Math.sqrt(p.kmax)) + i * 0.29) % 1;
        return <circle key={f} cx={48 + 260 * t} cy={Math.min(180, 40 + (i * 140) / Math.max(1, v.i - 1 || 1))} r={4.5} className="fill-amber-500 stroke-amber-800" />;
      })}
    </>
  );
}

function Equilibrium({ v }: P) {
  const d = dimer(v.V, v.K);
  const w = 110 + (v.V / 40) * 190;
  const pairs = Math.round(10 * d.n2o4);
  const singles = 2 * (10 - pairs);
  // 30 places in a 5 × 6 grid, filled in a scattered order, so molecules never touch
  const at = (i: number): [number, number] => {
    const k = (i * 7) % 30;
    return [14 + ((k % 5) * (w - 20)) / 5, 36 + Math.floor(k / 5) * 25 + (k % 2) * 6];
  };
  return (
    <>
      <rect x={4} y={20} width={w} height={160} rx={6} strokeWidth={2} className={`fill-none ${ink}`} />
      <rect x={w - 1} y={16} width={9} height={168} rx={3} className="fill-zinc-500" />
      {range(Math.max(1, pairs)).slice(0, pairs).map((f, i) => {
        const [x, y] = at(i);
        return <g key={f}><circle cx={x} cy={y} r={5} className="fill-sky-300 stroke-sky-700" /><circle cx={x + 9} cy={y} r={5} className="fill-sky-300 stroke-sky-700" /></g>;
      })}
      {range(Math.max(1, singles)).slice(0, singles).map((f, i) => {
        const [x, y] = at(pairs + i);
        return <circle key={f} cx={x + 4} cy={y} r={5} className="fill-amber-600 stroke-amber-900" />;
      })}
      <text x={6} y={12} className={text}>N₂O₄ (blue pairs) ⇌ 2NO₂ (brown)</text>
    </>
  );
}

function axes(x: string, y: string) {
  return (
    <>
      <path d="M30 10V175H312" fill="none" className={ink} />
      <text x={310} y={192} textAnchor="end" className={text}>{x}</text>
      <text x={34} y={12} className={text}>{y}</text>
    </>
  );
}

function HalfLife({ v }: P) {
  const X = (t: number) => 30 + 7 * t;
  const Y = (a: number) => 175 - 1.5 * a;
  const now = firstOrder(v.s, v.h, v.t);
  return (
    <>
      {axes("min", "g")}
      {range(4).slice(1).map((_, i) => {
        const t = (i + 1) * v.h;
        const a = firstOrder(v.s, v.h, t).amount;
        return t <= 40 ? <path key={i} d={`M30 ${Y(a)}H${X(t)}V175`} fill="none" strokeDasharray="3 4" className={ink} /> : null;
      })}
      <path d={line(range(80).map((q) => [X(40 * q), Y(firstOrder(v.s, v.h, 40 * q).amount)]))} fill="none" strokeWidth={3} className={main} />
      <circle cx={X(v.t)} cy={Y(now.amount)} r={6} className="fill-amber-500" />
    </>
  );
}

function Cross({ v }: P) {
  const gametes = (p: number) => (p === 0 ? ["R", "R"] : p === 1 ? ["R", "r"] : ["r", "r"]);
  const a = gametes(v.p);
  const b = gametes(v.q);
  const c = cross(v.p, v.q);
  return (
    <>
      {b.map((g, i) => <text key={i} x={125 + 80 * i} y={22} textAnchor="middle" className="fill-zinc-800 text-base font-bold dark:fill-zinc-100">{g}</text>)}
      {a.map((g, j) => <text key={j} x={68} y={75 + 78 * j} textAnchor="middle" className="fill-zinc-800 text-base font-bold dark:fill-zinc-100">{g}</text>)}
      {a.flatMap((g, j) => b.map((h, i) => {
        const n = [g, h].filter((x) => x === "r").length;
        const fill = n === 2 ? "#ffffff" : n === 1 && v.d === 1 ? "#f9a8c4" : "#d92d3a";
        return (
          <g key={`${i}${j}`}>
            <rect x={87 + 80 * i} y={32 + 78 * j} width={76} height={74} rx={8} fill={fill} className="stroke-zinc-500" />
            <text x={125 + 80 * i} y={75 + 78 * j} textAnchor="middle" fontWeight={700} fill={n === 2 || v.d === 1 ? "#18181b" : "#ffffff"}>{[g, h].sort().join("")}</text>
          </g>
        );
      }))}
      <text x={290} y={104} textAnchor="middle" className={text}>{Math.round(4 * c.AA)}:{Math.round(4 * c.Aa)}:{Math.round(4 * c.aa)}</text>
    </>
  );
}

function Population({ v }: P) {
  const X = (t: number) => 30 + 9.3 * t;
  const Y = (n: number) => 175 - 150 * (n / 1000);
  return (
    <>
      {axes("t", "N")}
      <path d={`M30 ${Y(v.k)}H312`} strokeDasharray="5 4" className="stroke-red-500" />
      <text x={308} y={Y(v.k) - 4} textAnchor="end" className={text}>K</text>
      <path d={`M30 ${Y(v.k / 2)}H312`} strokeDasharray="2 5" className={ink} />
      <text x={308} y={Y(v.k / 2) - 4} textAnchor="end" className={text}>K/2</text>
      <path d={line(range(90).map((q) => [X(30 * q), Y(logistic(v.n, v.r, v.k, 30 * q).n)]))} fill="none" strokeWidth={3} className={main} />
      <circle cx={X(v.t)} cy={Y(logistic(v.n, v.r, v.k, v.t).n)} r={6} className="fill-amber-500" />
    </>
  );
}

function Oxygen({ v }: P) {
  const X = (p: number) => 30 + 2.75 * p;
  const Y = (x: number) => 175 - 155 * x;
  const curve = (p50: number) => line(range(80).map((q) => [X(100 * q), Y(saturation(100 * q, p50))]));
  return (
    <>
      {axes("mm Hg", "% O₂")}
      <path d={curve(27)} fill="none" strokeDasharray="4 4" className={ink} />
      <path d={curve(v.p)} fill="none" strokeWidth={3} className={main} />
      <path d={`M${X(40)} 175V20`} strokeDasharray="2 5" className={ink} />
      <text x={X(40) + 3} y={170} className={text}>40</text>
      <circle cx={X(v.o)} cy={Y(saturation(v.o, v.p))} r={6} className="fill-amber-500" />
    </>
  );
}

function UnitCircle({ v }: P) {
  const a = (v.a * Math.PI) / 180;
  const x = 160 + 80 * Math.cos(a);
  const y = 100 - 80 * Math.sin(a);
  return (
    <>
      <path d="M60 100H260M160 5V195" className={ink} />
      <circle cx={160} cy={100} r={80} fill="none" className={ink} />
      <path d={`M160 100H${x}`} strokeWidth={5} className="stroke-sky-500" />
      <path d={`M${x} 100V${y}`} strokeWidth={5} className="stroke-red-500" />
      <path d={`M160 100L${x} ${y}`} strokeWidth={2.5} className={main} />
      <circle cx={x} cy={y} r={6} className="fill-amber-500" />
      <text x={8} y={18} className="fill-sky-700 text-xs font-semibold dark:fill-sky-400">cos</text>
      <text x={8} y={34} className="fill-red-700 text-xs font-semibold dark:fill-red-400">sin</text>
    </>
  );
}

function Area({ v }: P) {
  const X = (x: number) => 30 + 92 * x;
  const Y = (y: number) => 175 - 17 * y;
  const w = v.b / v.n;
  return (
    <>
      {axes("x", "x²")}
      {range(v.n).slice(0, v.n).map((_, i) => {
        const y = ((i + v.m / 2) * w) ** 2;
        return <rect key={i} x={X(i * w)} y={Y(y)} width={92 * w} height={17 * y} className="fill-amber-300/70 stroke-amber-700 dark:fill-amber-700/50" strokeWidth={v.n > 30 ? 0.4 : 1} />;
      })}
      <path d={line(range(60).map((q) => [X(3 * q), Y((3 * q) ** 2)]))} fill="none" strokeWidth={3} className={main} />
    </>
  );
}

export const PICTURES: Record<string, (p: P) => React.ReactNode> = {
  projectile: Projectile,
  string: StringWave,
  circuit: Circuit,
  lens: Lens,
  photoelectric: Photo,
  equilibrium: Equilibrium,
  halflife: HalfLife,
  cross: Cross,
  population: Population,
  oxygen: Oxygen,
  circle: UnitCircle,
  area: Area,
  ...PICTURES2,
};
